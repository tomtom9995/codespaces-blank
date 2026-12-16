import Foundation

/// Runs commands strictly in submission order, one at a time.
/// Synchronous public calls (setConsent, track, …) enqueue here, so a later call
/// always sees the effect of an earlier one.
final class CommandQueue: @unchecked Sendable {
    typealias Command = @Sendable () async -> Void
    private let continuation: AsyncStream<Command>.Continuation

    init() {
        let (stream, continuation) = AsyncStream<Command>.makeStream()
        self.continuation = continuation
        Task.detached {
            for await command in stream { await command() }
        }
    }

    deinit { continuation.finish() }

    func enqueue(_ command: @escaping Command) {
        continuation.yield(command)
    }

    /// Enqueues `work` and waits for its result. Keep `work` short (no network).
    func perform<T: Sendable>(_ work: @escaping @Sendable () async -> T) async -> T {
        await withCheckedContinuation { (result: CheckedContinuation<T, Never>) in
            enqueue { result.resume(returning: await work()) }
        }
    }
}

struct TimeoutError: Error {}

/// Resumes a continuation exactly once, from whichever side finishes first.
/// A result that arrives before the continuation is set (early cancel) is kept.
private final class Once<T: Sendable>: @unchecked Sendable {
    private let lock = NSLock()
    private var continuation: CheckedContinuation<T, Error>?
    private var pending: Result<T, Error>?
    private var done = false
    private var tasks: [Task<Void, Never>] = []

    func start(_ continuation: CheckedContinuation<T, Error>, tasks: [Task<Void, Never>]) {
        let early: Result<T, Error>? = lock.withLock {
            self.tasks = tasks
            if let pending { return pending }
            self.continuation = continuation
            return nil
        }
        if let early {
            tasks.forEach { $0.cancel() }
            continuation.resume(with: early)
        }
    }

    func finish(_ result: Result<T, Error>) {
        let (claimed, tasks) = lock.withLock { () -> (CheckedContinuation<T, Error>?, [Task<Void, Never>]) in
            guard !done else { return (nil, []) }
            done = true
            if continuation == nil { pending = result }
            defer { continuation = nil }
            return (continuation, self.tasks)
        }
        tasks.forEach { $0.cancel() }
        claimed?.resume(with: result)
    }
}

/// Runs `operation` and returns its result, or throws `TimeoutError` after `seconds`.
/// Returns on time even if `operation` ignores cancellation (it is cancelled, not awaited).
func withTimeout<T: Sendable>(_ seconds: TimeInterval, _ operation: @escaping @Sendable () async throws -> T) async throws -> T {
    let once = Once<T>()
    return try await withTaskCancellationHandler {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<T, Error>) in
            let work = Task {
                do { once.finish(.success(try await operation())) } catch { once.finish(.failure(error)) }
            }
            let timer = Task {
                try? await Task.sleep(nanoseconds: UInt64(max(0, seconds) * 1_000_000_000))
                if !Task.isCancelled { once.finish(.failure(TimeoutError())) }
            }
            once.start(continuation, tasks: [work, timer])
        }
    } onCancel: {
        once.finish(.failure(CancellationError()))
    }
}
