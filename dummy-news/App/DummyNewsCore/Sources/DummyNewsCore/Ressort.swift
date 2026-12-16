import Foundation

/// Editorial sections of the app.
public enum Ressort: String, CaseIterable, Codable, Sendable, Identifiable {
    case politik, wirtschaft, finanzen, feuilleton, sport, gesellschaft, wissen, technik

    public var id: String { rawValue }

    /// Display name shown in the UI.
    public var title: String {
        switch self {
        case .politik: "Politik"
        case .wirtschaft: "Wirtschaft"
        case .finanzen: "Finanzen"
        case .feuilleton: "Feuilleton"
        case .sport: "Sport"
        case .gesellschaft: "Gesellschaft"
        case .wissen: "Wissen"
        case .technik: "Technik"
        }
    }
}

extension Ressort {
    /// SF Symbol used for drawn placeholder images.
    public var systemImage: String {
        switch self {
        case .politik: "building.columns"
        case .wirtschaft: "chart.bar"
        case .finanzen: "eurosign.circle"
        case .feuilleton: "theatermasks"
        case .sport: "figure.run"
        case .gesellschaft: "person.3"
        case .wissen: "atom"
        case .technik: "cpu"
        }
    }
}
