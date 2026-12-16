import Foundation
import Observation

/// In-app event log shown in the debug menu (dry run). Newest entries first.
@Observable
public final class TrackingLog {
    public enum Outcome: Equatable, Sendable {
        /// Passed to the destinations.
        case recorded
        /// Dropped before any destination saw it.
        case dropped(reason: String)
    }

    public struct Entry: Identifiable, Equatable, Sendable {
        public let event: TrackingEvent
        public let outcome: Outcome
        public var id: String { event.id }
    }

    public private(set) var entries: [Entry] = []
    public let capacity: Int

    public init(capacity: Int = 500) {
        self.capacity = capacity
    }

    public func append(_ event: TrackingEvent, outcome: Outcome) {
        entries.insert(Entry(event: event, outcome: outcome), at: 0)
        if entries.count > capacity { entries.removeLast(entries.count - capacity) }
    }

    public func clear() { entries.removeAll() }
}
