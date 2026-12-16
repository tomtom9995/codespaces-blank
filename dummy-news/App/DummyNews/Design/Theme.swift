import SwiftUI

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
