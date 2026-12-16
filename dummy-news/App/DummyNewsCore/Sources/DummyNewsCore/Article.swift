import Foundation

/// A dummy news article as stored in `articles.json`.
public struct Article: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let title: String
    public let teaser: String
    public let kicker: String
    public let lead: String
    public let body: [String]
    public let ressort: Ressort
    public let author: String
    public let authorLocation: String
    public let publishedAt: Date
    public let imageName: String
    public let imageCaption: String
    public let imageCredit: String
    public let isPlus: Bool
    public let isLiveblog: Bool
    public let readingTimeMinutes: Int
    public let tags: [String]

    public init(
        id: String, title: String, teaser: String, kicker: String, lead: String, body: [String],
        ressort: Ressort, author: String, authorLocation: String, publishedAt: Date,
        imageName: String, imageCaption: String, imageCredit: String, isPlus: Bool,
        isLiveblog: Bool, readingTimeMinutes: Int, tags: [String]
    ) {
        self.id = id
        self.title = title
        self.teaser = teaser
        self.kicker = kicker
        self.lead = lead
        self.body = body
        self.ressort = ressort
        self.author = author
        self.authorLocation = authorLocation
        self.publishedAt = publishedAt
        self.imageName = imageName
        self.imageCaption = imageCaption
        self.imageCredit = imageCredit
        self.isPlus = isPlus
        self.isLiveblog = isLiveblog
        self.readingTimeMinutes = readingTimeMinutes
        self.tags = tags
    }
}
