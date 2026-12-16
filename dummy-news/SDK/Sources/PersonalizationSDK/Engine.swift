import Foundation

/// SDK state. Only touched through `CommandQueue` commands and short reads;
/// never awaits network itself.
actor Engine {
    static let maxSlots = 10
    static let maxBufferedSignals = 200
    static let logCapacity = 100

    private let storage: SDKStorage
    private let now: @Sendable () -> Date

    private(set) var config: PersonalizationConfig?
    private(set) var transport: Transport?
    private(set) var logger = Logger(level: .warning)
    private(set) var personalizationConsent = false
    private(set) var analyticsConsent = false
    private(set) var ssoId: String?
    private(set) var deviceId: String?
    private(set) var slots: [String: SlotDefinition] = [:]
    private var slotOrder: [String] = []
    private(set) var buffer: [WireSignal]
    private(set) var cachedConfig: CachedRemoteConfig?
    private(set) var isFlushing = false
    private(set) var networkLog: [NetworkLogEntry] = []
    private(set) var signalLog: [SignalLogEntry] = []

    init(storage: SDKStorage, now: @escaping @Sendable () -> Date) {
        self.storage = storage
        self.now = now
        deviceId = storage.value(String.self, forKey: StorageKey.deviceId)
        buffer = storage.value([WireSignal].self, forKey: StorageKey.bufferedSignals) ?? []
        cachedConfig = storage.value(CachedRemoteConfig.self, forKey: StorageKey.remoteConfig)
    }

    // MARK: Setup

    func configure(_ config: PersonalizationConfig, transport: Transport, logSink: (@Sendable (String) -> Void)?) {
        if let current = self.config, current.clientId != config.clientId || current.apiBaseURL != config.apiBaseURL {
            // Another backend: the cached config does not apply.
            setCachedConfig(nil)
        }
        self.config = config
        self.transport = transport
        logger = Logger(level: config.logLevel, sink: logSink ?? { print($0) })
        logger.info("configured clientId=\(config.clientId) environment=\(config.environment.rawValue) mock=\(config.usesMock)")
    }

    func setConsent(personalization: Bool, analytics: Bool) {
        let revoked = personalizationConsent && !personalization
        personalizationConsent = personalization
        analyticsConsent = analytics
        if personalization {
            ensureDeviceId()
        } else {
            // Without consent nothing may stay on the device.
            buffer.removeAll()
            storage.set(nil, forKey: StorageKey.bufferedSignals)
            deviceId = nil
            storage.set(nil, forKey: StorageKey.deviceId)
            if revoked { logger.info("personalization consent revoked: signals and device ID deleted") }
        }
    }

    func setUser(ssoId: String?) {
        self.ssoId = ssoId?.isEmpty == true ? nil : ssoId
    }

    func registerSlots(_ definitions: [SlotDefinition]) {
        for definition in definitions {
            if slots[definition.id] == nil {
                guard slotOrder.count < Self.maxSlots else {
                    logger.warning("slot \(definition.id) ignored: at most \(Self.maxSlots) slots")
                    continue
                }
                slotOrder.append(definition.id)
            }
            slots[definition.id] = definition
        }
    }

    // MARK: Signals

    /// Buffers a signal if allowed. Returns true when a batch should be sent now.
    func record(_ signal: Signal) -> Bool {
        let wire = WireSignal(signal, timestamp: now(), ssoId: ssoId)
        let status: SignalStatus
        if config == nil {
            status = .droppedNotConfigured
        } else if !personalizationConsent {
            status = .droppedConsentMissing
        } else if signal.requiresAnalyticsConsent && !analyticsConsent {
            status = .droppedAnalyticsConsentMissing
        } else {
            status = .buffered
            buffer.append(wire)
            trimBuffer()
            storage.setValue(buffer, forKey: StorageKey.bufferedSignals)
        }
        appendSignalLog(wire, status: status)
        if status != .buffered { logger.debug("signal \(signal.type) dropped: \(status.rawValue)") }
        return status == .buffered && buffer.count >= (config?.batchSize ?? Int.max)
    }

    struct PendingBatch: Sendable {
        let batch: EventsBatch
        let transport: Transport
        let headers: [String: String]
    }

    /// Takes up to 50 buffered signals for sending. nil when nothing may or needs to be sent.
    func takeBatch() -> PendingBatch? {
        guard !isFlushing, !buffer.isEmpty, personalizationConsent,
              let config, let transport, let deviceId else { return nil }
        let events = Array(buffer.prefix(50))
        buffer.removeFirst(events.count)
        storage.setValue(buffer, forKey: StorageKey.bufferedSignals)
        isFlushing = true
        let batch = EventsBatch(clientId: config.clientId, deviceId: deviceId, sdkVersion: SDKInfo.version,
                                sentAt: now(), events: events)
        return PendingBatch(batch: batch, transport: transport, headers: headers(for: config))
    }

    /// Ends a send attempt. Failed events go back to the front of the buffer,
    /// unless consent was revoked meanwhile.
    func finishBatch(_ batch: EventsBatch, success: Bool) {
        isFlushing = false
        guard !success else { return }
        guard personalizationConsent else { return }
        buffer.insert(contentsOf: batch.events, at: 0)
        trimBuffer()
        storage.setValue(buffer, forKey: StorageKey.bufferedSignals)
        logger.warning("sending \(batch.events.count) signals failed, kept for retry")
    }

    // MARK: Recommendations

    enum RecommendationPlan: Sendable {
        case done(RecommendationResult)
        case request(RequestPlan)
    }

    struct RequestPlan: Sendable {
        let slotIds: [String]
        let registered: [String: SlotDefinition]
        let cachedConfig: RemoteConfig?
        let transport: Transport
        let headers: [String: String]
        let clientId: String
        let timeout: TimeInterval
        let context: RecommendationsRequest.Context
        let user: RecommendationsRequest.User
    }

    func planRecommendations(slotIds: [String], context: RecommendationContext) -> RecommendationPlan {
        guard let config, let transport else { return .done(.allFallback(slotIds, .notConfigured)) }
        guard personalizationConsent, let deviceId else { return .done(.allFallback(slotIds, .consentMissing)) }
        var requestContext = RecommendationsRequest.Context(pageType: context.pageType)
        switch context {
        case .home: break
        case .ressort(let ressort): requestContext.ressort = ressort
        case .article(let articleId): requestContext.articleId = articleId
        }
        let validConfig = cachedConfig.flatMap { $0.isValid(at: now()) ? $0.config : nil }
        return .request(RequestPlan(
            slotIds: slotIds, registered: slots, cachedConfig: validConfig, transport: transport,
            headers: headers(for: config), clientId: config.clientId, timeout: config.timeout,
            context: requestContext, user: .init(ssoId: ssoId, deviceId: deviceId)
        ))
    }

    func storeRemoteConfig(_ config: RemoteConfig) {
        setCachedConfig(CachedRemoteConfig(config: config, fetchedAt: now()))
    }

    func invalidateRemoteConfig() { setCachedConfig(nil) }

    /// Config fetch inputs, or nil when a valid config is cached or the SDK is not configured.
    func configFetchPlan(force: Bool) -> (Transport, [String: String], String)? {
        guard let config, let transport else { return nil }
        if !force, let cachedConfig, cachedConfig.isValid(at: now()) { return nil }
        return (transport, headers(for: config), config.clientId)
    }

    // MARK: Logs and debug

    func appendNetworkLog(_ entry: NetworkLogEntry) {
        networkLog.insert(entry, at: 0)
        if networkLog.count > Self.logCapacity { networkLog.removeLast(networkLog.count - Self.logCapacity) }
        if let error = entry.error {
            logger.warning("\(entry.method) \(entry.path) failed: \(error)")
        } else {
            logger.debug("\(entry.method) \(entry.path) → \(entry.statusCode ?? 0) in \(entry.durationMs) ms")
        }
    }

    func debugState() -> SDKDebugState {
        SDKDebugState(
            isConfigured: config != nil,
            usesMock: config?.usesMock ?? true,
            personalizationConsent: personalizationConsent,
            analyticsConsent: analyticsConsent,
            deviceId: deviceId,
            ssoId: ssoId,
            registeredSlots: slotOrder.compactMap { slots[$0] },
            bufferedSignals: buffer.count,
            configFetchedAt: cachedConfig?.fetchedAt,
            configValidUntil: cachedConfig.map { $0.fetchedAt.addingTimeInterval($0.config.ttlSeconds) }
        )
    }

    /// New anonymous device ID (only with consent).
    func resetDeviceId() {
        deviceId = nil
        storage.set(nil, forKey: StorageKey.deviceId)
        if personalizationConsent { ensureDeviceId() }
    }

    /// Deletes everything the SDK stored. Configuration and consent stay in memory.
    func clearAllData() {
        storage.removeAll()
        buffer.removeAll()
        cachedConfig = nil
        deviceId = nil
        networkLog.removeAll()
        signalLog.removeAll()
        if personalizationConsent { ensureDeviceId() }
    }

    // MARK: Private

    private func ensureDeviceId() {
        guard deviceId == nil else { return }
        let id = UUID().uuidString.lowercased()
        deviceId = id
        storage.setValue(id, forKey: StorageKey.deviceId)
    }

    private func setCachedConfig(_ value: CachedRemoteConfig?) {
        cachedConfig = value
        storage.setValue(value, forKey: StorageKey.remoteConfig)
    }

    private func trimBuffer() {
        if buffer.count > Self.maxBufferedSignals { buffer.removeFirst(buffer.count - Self.maxBufferedSignals) }
    }

    private func headers(for config: PersonalizationConfig) -> [String: String] {
        [
            "X-SDK-Version": SDKInfo.version,
            "X-SDK-Platform": SDKInfo.platform,
            "X-Client-Id": config.clientId,
            "Content-Type": "application/json",
            "Accept": "application/json",
        ]
    }

    private func appendSignalLog(_ wire: WireSignal, status: SignalStatus) {
        let payload = (try? JSONEncoder.sdk.encode(wire)).map { String(decoding: $0, as: UTF8.self) } ?? "{}"
        signalLog.insert(SignalLogEntry(id: UUID().uuidString, date: wire.timestamp, type: wire.type,
                                        payload: payload, status: status), at: 0)
        if signalLog.count > Self.logCapacity { signalLog.removeLast(signalLog.count - Self.logCapacity) }
    }
}
