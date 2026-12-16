import SwiftUI
import UIKit
import DummyNewsCore

/// Article photo from the app bundle; falls back to a drawn placeholder.
struct ArticleImage: View {
    let article: Article
    var aspectRatio: CGFloat = 16.0 / 9.0

    var body: some View {
        Color.clear
            .aspectRatio(aspectRatio, contentMode: .fit)
            .overlay {
                if let image = ImageCache.shared.image(named: article.imageName) {
                    Image(uiImage: image)
                        .resizable()
                        .scaledToFill()
                } else {
                    placeholder
                }
            }
            .clipped()
            .accessibilityHidden(true)
    }

    private var placeholder: some View {
        ZStack {
            LinearGradient(
                colors: [article.ressort.color, article.ressort.color.opacity(0.6)],
                startPoint: .topLeading, endPoint: .bottomTrailing
            )
            Image(systemName: article.ressort.systemImage)
                .font(.system(size: 44, weight: .light))
                .foregroundStyle(.white.opacity(0.85))
        }
    }
}

/// Small in-memory cache so list scrolling does not decode JPEGs repeatedly.
final class ImageCache {
    static let shared = ImageCache()
    private let cache = NSCache<NSString, UIImage>()

    func image(named name: String) -> UIImage? {
        if let cached = cache.object(forKey: name as NSString) { return cached }
        guard let url = Bundle.main.url(forResource: name, withExtension: "jpg"),
              let image = UIImage(contentsOfFile: url.path) else { return nil }
        cache.setObject(image, forKey: name as NSString)
        return image
    }
}
