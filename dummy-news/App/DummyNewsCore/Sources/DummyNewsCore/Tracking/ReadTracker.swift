import Foundation

/// When an article counts as read. Defaults: ≥ 75 % scrolled and ≥ 15 s on the page.
public struct ReadDefinition: Equatable, Sendable {
    public var minReadPercentage: Int
    public var minDwellTimeSeconds: Int

    public static let standard = ReadDefinition(minReadPercentage: 75, minDwellTimeSeconds: 15)

    public init(minReadPercentage: Int, minDwellTimeSeconds: Int) {
        self.minReadPercentage = minReadPercentage
        self.minDwellTimeSeconds = minDwellTimeSeconds
    }
}

/// Decides once per article view when `article_read` fires.
/// Feed it scroll progress and periodic ticks; it returns a result exactly once.
public final class ReadTracker {
    public struct Result: Equatable, Sendable {
        public let readPercentage: Int
        public let dwellTimeSeconds: Int
    }

    public let definition: ReadDefinition
    private let startedAt: Date
    private var maxPercentage = 0
    private var fired = false

    public init(definition: ReadDefinition = .standard, startedAt: Date) {
        self.definition = definition
        self.startedAt = startedAt
    }

    /// Highest scroll depth seen so far, 0–100.
    public var readPercentage: Int { maxPercentage }

    /// `fraction` = share of the article text that has been on screen (0…1).
    public func update(fraction: Double, now: Date) -> Result? {
        let clamped = min(max(fraction.isFinite ? fraction : 0, 0), 1)
        maxPercentage = max(maxPercentage, Int((clamped * 100).rounded(.down)))
        return check(now: now)
    }

    /// Call periodically (e.g. every second) so dwell time alone can complete the condition.
    public func tick(now: Date) -> Result? { check(now: now) }

    private func check(now: Date) -> Result? {
        guard !fired else { return nil }
        let dwell = Int(now.timeIntervalSince(startedAt).rounded(.down))
        guard maxPercentage >= definition.minReadPercentage, dwell >= definition.minDwellTimeSeconds else { return nil }
        fired = true
        return Result(readPercentage: maxPercentage, dwellTimeSeconds: dwell)
    }
}

/// Scroll depth from positions in the scroll view's coordinate space:
/// how far the bottom of the viewport has reached into the text block.
public enum ScrollDepth {
    public static func fraction(textTop: Double, textBottom: Double, viewportHeight: Double) -> Double {
        let length = textBottom - textTop
        guard length > 0 else { return 1 }
        return (viewportHeight - textTop) / length
    }
}
