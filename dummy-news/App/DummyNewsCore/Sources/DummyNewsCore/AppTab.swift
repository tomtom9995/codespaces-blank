import Foundation

/// Tabs of the floating bottom bar.
public enum AppTab: String, CaseIterable, Sendable, Identifiable {
    case start, ressorts, konto

    public var id: String { rawValue }

    public var title: String {
        switch self {
        case .start: "Start"
        case .ressorts: "Ressorts"
        case .konto: "Konto"
        }
    }

    /// SF Symbol name for the tab icon.
    public var systemImage: String {
        switch self {
        case .start: "house"
        case .ressorts: "square.grid.2x2"
        case .konto: "person"
        }
    }
}
