import Foundation

/// Photo credit from `credits.json` (Picsum / Unsplash).
public struct ImageCredit: Codable, Hashable, Sendable, Identifiable {
    public let imageName: String
    public let picsumId: String?
    public let author: String?
    public let source: String?

    public var id: String { imageName }

    /// Loads `credits.json` from a bundle; empty if missing or broken.
    public static func load(from bundle: Bundle = .main) -> [ImageCredit] {
        guard let url = bundle.url(forResource: "credits", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let credits = try? JSONDecoder().decode([ImageCredit].self, from: data) else { return [] }
        return credits
    }
}
