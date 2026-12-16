import Foundation

/// One SDK instance. The public `PersonalizationSDK` facade uses a shared instance;
/// tests create their own with injected storage, clock and transport.
final class Client: @unchecked Sendable {
    let engine: Engine
    let mockBackend: MockBackend
    private let queue = CommandQueue()
    private let now: @Sendable () -> Date
    private let transportOverride: Transport?
    private let logSink: (@Sendable (String) -> Void)?
    private let lock = NSLock()
    private var flushLoop: Task<Void, Never>?
    /// In-flight `/v1/config` fetch shared by all callers.
    private var configFetch: Task<RemoteConfig?, Never>?

    init(
        storage: SDKStorage = UserDefaultsSDKStorage(),
        now: @escaping @Sendable () -> Date = { Date() },
        transport: Transport? = nil,
        mockDefaults: MockBackendSettings = MockBackendSettings(),
        logSink: (@Sendable (String) -> Void)? = nil
    ) {
        self.now = now
        self.transportOverride = transport
        self.logSink = logSink
        engine = Engine(storage: storage, now: now)
        mockBackend = MockBackend(storage: storage, defaults: mockDefaults)
    }

    deinit { flushLoop?.cancel() }

    // MARK: Commands (ordered)

    func configure(_ config: PersonalizationConfig) {
        let transport: Transport
        if let transportOverride {
            transport = transportOverride
        } else if config.usesMock {
            transport = MockTransport(backend: mockBackend)
        } else if let baseURL = config.apiBaseURL {
            transport = URLSessionTransport(baseURL: baseURL)
        } else {
            transport = MockTransport(backend: mockBackend)
        }
        let engine = self.engine
        let logSink = self.logSink
        queue.enqueue { await engine.configure(config, transport: transport, logSink: logSink) }
        // Warm the config cache so the first recommendations call is fast.
        queue.enqueue { [weak self] in
            Task { await self?.refreshRemoteConfig(force: false) }
        }
        startFlushLoop(interval: config.flushInterval)
    }

    func setConsent(personalization: Bool, analytics: Bool) {
        let engine = self.engine
        queue.enqueue { await engine.setConsent(personalization: personalization, analytics: analytics) }
    }

    func setUser(ssoId: String?) {
        let engine = self.engine
        queue.enqueue { await engine.setUser(ssoId: ssoId) }
    }

    func registerSlots(_ slots: [SlotDefinition]) {
        let engine = self.engine
        queue.enqueue { await engine.registerSlots(slots) }
    }

    func track(_ signal: Signal) {
        let engine = self.engine
        queue.enqueue { [weak self] in
            if await engine.record(signal) {
                Task { await self?.flush() }
            }
        }
    }

    /// Waits until all previously enqueued commands ran (tests, debug menu).
    func settle() async {
        await queue.perform {}
    }

    // MARK: Sending signals

    /// Sends buffered signals now. Safe to call any time (e.g. app goes to background).
    func flush() async {
        let engine = self.engine
        guard let pending = await queue.perform({ await engine.takeBatch() }) else { return }
        var success = false
        if let body = try? JSONEncoder.sdk.encode(pending.batch) {
            let request = TransportRequest(method: "POST", path: "/v1/events", headers: pending.headers, body: body)
            let response = await send(request, via: pending.transport)
            success = response.map { (200..<300).contains($0.statusCode) } ?? false
        }
        let batch = pending.batch
        let succeeded = success
        await queue.perform { await engine.finishBatch(batch, success: succeeded) }
    }

    private func startFlushLoop(interval: TimeInterval) {
        lock.lock()
        defer { lock.unlock() }
        flushLoop?.cancel()
        flushLoop = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: UInt64(interval * 1_000_000_000))
                guard !Task.isCancelled else { return }
                await self?.flush()
            }
        }
    }

    // MARK: Remote config

    /// Fetches `/v1/config` unless a valid cached config exists. Returns the config in effect.
    @discardableResult
    func refreshRemoteConfig(force: Bool) async -> RemoteConfig? {
        let engine = self.engine
        guard let fetchPlan = await queue.perform({ await engine.configFetchPlan(force: force) }) else {
            return await engine.cachedConfig?.config
        }
        let (transport, headers, clientId) = fetchPlan
        return await sharedConfigFetch(transport: transport, headers: headers, clientId: clientId)
    }

    /// Joins a running config fetch or starts one; stores the result in the cache.
    private func sharedConfigFetch(transport: Transport, headers: [String: String], clientId: String) async -> RemoteConfig? {
        let task: Task<RemoteConfig?, Never> = lock.withLock {
            if let running = configFetch { return running }
            let engine = self.engine
            let started = Task { [weak self] () -> RemoteConfig? in
                guard let self else { return nil }
                let config = await self.fetchConfig(transport: transport, headers: headers, clientId: clientId)
                if let config { await self.queue.perform { await engine.storeRemoteConfig(config) } }
                self.lock.withLock { self.configFetch = nil }
                return config
            }
            configFetch = started
            return started
        }
        return await task.value
    }

    private func fetchConfig(transport: Transport, headers: [String: String], clientId: String) async -> RemoteConfig? {
        let request = TransportRequest(method: "GET", path: "/v1/config", query: ["clientId": clientId], headers: headers)
        guard let response = await send(request, via: transport), (200..<300).contains(response.statusCode) else { return nil }
        return try? JSONDecoder.sdk.decode(RemoteConfig.self, from: response.body)
    }

    // MARK: Recommendations

    func recommendations(for slotIds: [String], context: RecommendationContext) async -> RecommendationResult {
        let engine = self.engine
        let plan = await queue.perform { await engine.planRecommendations(slotIds: slotIds, context: context) }
        guard case .request(let request) = plan else {
            if case .done(let result) = plan { return result }
            return .allFallback(slotIds, .networkError)
        }
        do {
            return try await withTimeout(request.timeout) { [weak self] in
                guard let self else { return RecommendationResult.allFallback(slotIds, .networkError) }
                return await self.performRecommendations(request)
            }
        } catch {
            // Timeout: unregistered slots stay "disabled", the rest timed out.
            let results = Dictionary(SlotRules.unique(slotIds).map { id -> (String, SlotResult) in
                (id, .fallback(reason: request.registered[id] == nil ? .disabled : .timeout))
            }, uniquingKeysWith: { a, _ in a })
            return RecommendationResult(slots: results)
        }
    }

    private func performRecommendations(_ plan: Engine.RequestPlan) async -> RecommendationResult {
        var config = plan.cachedConfig
        if config == nil {
            config = await sharedConfigFetch(transport: plan.transport, headers: plan.headers, clientId: plan.clientId)
        }
        if Task.isCancelled { return .allFallback(plan.slotIds, .timeout) }
        guard let config else { return .allFallback(plan.slotIds, .networkError) }

        var (results, active) = SlotRules.evaluate(slotIds: plan.slotIds, registered: plan.registered,
                                                   config: config, sdkVersion: SDKInfo.version)
        guard !active.isEmpty else { return RecommendationResult(slots: results) }

        let body = RecommendationsRequest(clientId: plan.clientId, sdkVersion: SDKInfo.version,
                                          context: plan.context, user: plan.user, slots: active)
        let failed = { (reason: FallbackReason) -> RecommendationResult in
            for slot in active { results[slot.slotId] = .fallback(reason: reason) }
            return RecommendationResult(slots: results)
        }
        guard let data = try? JSONEncoder.sdk.encode(body) else { return failed(.networkError) }
        let request = TransportRequest(method: "POST", path: "/v1/recommendations", headers: plan.headers, body: data)
        let response = await send(request, via: plan.transport)
        if Task.isCancelled { return failed(.timeout) }
        guard let response, (200..<300).contains(response.statusCode) else { return failed(.networkError) }
        guard let decoded = try? JSONDecoder.sdk.decode(RecommendationsResponse.self, from: response.body) else {
            return failed(.emptyResponse)
        }
        results.merge(SlotRules.map(response: decoded, active: active)) { _, new in new }
        return RecommendationResult(slots: results)
    }

    // MARK: Network

    /// Sends a request and logs it. Never throws: nil means transport failure.
    private func send(_ request: TransportRequest, via transport: Transport) async -> TransportResponse? {
        let started = now()
        var response: TransportResponse?
        var errorText: String?
        do {
            response = try await transport.send(request)
        } catch is CancellationError {
            errorText = "cancelled (timeout)"
        } catch {
            errorText = String(describing: error)
        }
        let path = request.query.isEmpty ? request.path
            : request.path + "?" + request.query.keys.sorted().map { "\($0)=\(request.query[$0] ?? "")" }.joined(separator: "&")
        let entry = NetworkLogEntry(
            id: UUID().uuidString, date: started, method: request.method, path: path,
            requestHeaders: request.headers,
            requestBody: request.body.map { String(decoding: $0, as: UTF8.self) },
            statusCode: response?.statusCode,
            responseBody: response.map { String(decoding: $0.body, as: UTF8.self) },
            durationMs: Int((now().timeIntervalSince(started) * 1000).rounded()),
            error: errorText
        )
        let engine = self.engine
        await queue.perform { await engine.appendNetworkLog(entry) }
        return response
    }
}
