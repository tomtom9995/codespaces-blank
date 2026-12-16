import Foundation

/// Persistent key-value storage of the SDK (device ID, buffered signals, config cache).
protocol SDKStorage: AnyObject, Sendable {
    func data(forKey key: String) -> Data?
    func set(_ data: Data?, forKey key: String)
    /// Removes every key written by the SDK.
    func removeAll()
}

extension SDKStorage {
    func value<T: Decodable>(_ type: T.Type, forKey key: String) -> T? {
        guard let data = data(forKey: key) else { return nil }
        return try? JSONDecoder.sdk.decode(type, from: data)
    }

    func setValue<T: Encodable>(_ value: T?, forKey key: String) {
        set(value.flatMap { try? JSONEncoder.sdk.encode($0) }, forKey: key)
    }
}

/// UserDefaults storage in its own suite, so the SDK never touches app keys.
final class UserDefaultsSDKStorage: SDKStorage, @unchecked Sendable {
    static let suiteName = "personalization-sdk"
    private let defaults: UserDefaults
    private let prefix = "psdk."

    init() {
        defaults = UserDefaults(suiteName: Self.suiteName) ?? .standard
    }

    func data(forKey key: String) -> Data? { defaults.data(forKey: prefix + key) }

    func set(_ data: Data?, forKey key: String) {
        if let data { defaults.set(data, forKey: prefix + key) } else { defaults.removeObject(forKey: prefix + key) }
    }

    func removeAll() {
        for key in defaults.dictionaryRepresentation().keys where key.hasPrefix(prefix) {
            defaults.removeObject(forKey: key)
        }
    }
}

/// In-memory storage for tests.
final class InMemorySDKStorage: SDKStorage, @unchecked Sendable {
    private var storage: [String: Data] = [:]
    private let lock = NSLock()

    func data(forKey key: String) -> Data? { lock.withLock { storage[key] } }
    func set(_ data: Data?, forKey key: String) { lock.withLock { storage[key] = data } }
    func removeAll() { lock.withLock { storage.removeAll() } }
}

enum StorageKey {
    static let deviceId = "deviceId"
    static let bufferedSignals = "bufferedSignals"
    static let remoteConfig = "remoteConfig"
    static let mockBackend = "mockBackend"
}

extension JSONEncoder {
    static let sdk: JSONEncoder = {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return encoder
    }()
}

extension JSONDecoder {
    static let sdk: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return decoder
    }()
}
