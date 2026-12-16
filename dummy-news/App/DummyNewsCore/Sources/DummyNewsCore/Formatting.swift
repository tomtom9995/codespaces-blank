import Foundation

/// German date formatting used across the app.
public enum Formatting {
    private static let locale = Locale(identifier: "de_DE")
    private static let timeZone = TimeZone(identifier: "Europe/Berlin") ?? .current

    /// "11:09"
    public static func time(_ date: Date) -> String {
        format(date, "HH:mm")
    }

    /// "16.12.2026, 11:09"
    public static func dateTime(_ date: Date) -> String {
        format(date, "dd.MM.yyyy, HH:mm")
    }

    private static func format(_ date: Date, _ pattern: String) -> String {
        let formatter = DateFormatter()
        formatter.locale = locale
        formatter.timeZone = timeZone
        formatter.dateFormat = pattern
        return formatter.string(from: date)
    }
}

extension Formatting {
    /// "21,99 €"
    public static func euro(_ amount: Decimal) -> String {
        let formatter = NumberFormatter()
        formatter.locale = Locale(identifier: "de_DE")
        formatter.numberStyle = .currency
        formatter.currencyCode = "EUR"
        return formatter.string(from: amount as NSDecimalNumber) ?? "\(amount) €"
    }
}
