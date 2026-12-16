import SwiftUI
import DummyNewsCore

/// Central colors and fonts. Serif for editorial text, sans for meta text.
enum Theme {
    static let ink = Color(red: 0.11, green: 0.11, blue: 0.12)
    static let navy = Color(red: 0.07, green: 0.05, blue: 0.20)
    static let gold = Color(red: 0.48, green: 0.42, blue: 0.16)
    static let paywallGray = Color(red: 0.91, green: 0.92, blue: 0.93)
    static let hairline = Color(red: 0.85, green: 0.85, blue: 0.86)
    static let secondaryText = Color(red: 0.42, green: 0.42, blue: 0.45)

    static func serif(_ size: CGFloat, weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight, design: .serif)
    }

    static func sans(_ size: CGFloat, weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight, design: .default)
    }

    /// Horizontal page margin used throughout the app.
    static let margin: CGFloat = 20
}

extension Ressort {
    /// Base color for drawn placeholder images.
    var color: Color {
        switch self {
        case .politik: Color(red: 0.12, green: 0.18, blue: 0.36)
        case .wirtschaft: Color(red: 0.10, green: 0.35, blue: 0.40)
        case .finanzen: Color(red: 0.20, green: 0.32, blue: 0.20)
        case .feuilleton: Color(red: 0.45, green: 0.18, blue: 0.25)
        case .sport: Color(red: 0.15, green: 0.45, blue: 0.25)
        case .gesellschaft: Color(red: 0.55, green: 0.35, blue: 0.15)
        case .wissen: Color(red: 0.25, green: 0.20, blue: 0.50)
        case .technik: Color(red: 0.20, green: 0.25, blue: 0.30)
        }
    }
}
