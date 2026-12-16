import Foundation

/// Prefixed console logger with a level threshold.
struct Logger: Sendable {
    var level: LogLevel
    var sink: @Sendable (String) -> Void = { print($0) }

    func log(_ level: LogLevel, _ message: @autoclosure () -> String) {
        guard level != .none, level >= self.level else { return }
        sink("[PersonalizationSDK] [\(level)] \(message())")
    }

    func debug(_ message: @autoclosure () -> String) { log(.debug, message()) }
    func info(_ message: @autoclosure () -> String) { log(.info, message()) }
    func warning(_ message: @autoclosure () -> String) { log(.warning, message()) }
    func error(_ message: @autoclosure () -> String) { log(.error, message()) }
}
