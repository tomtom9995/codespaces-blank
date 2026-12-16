import Foundation
import PersonalizationSDK

/// Translates analytics events into SDK signals: the "one extra line next to
/// the existing tracking call", done once for all call sites.
public enum SignalMapper {
    public static func signal(for event: TrackingEvent) -> Signal? {
        let p = event.parameters
        func string(_ key: String) -> String? {
            if case .string(let value) = p[key] { return value }
            return nil
        }
        func int(_ key: String) -> Int? {
            if case .int(let value) = p[key] { return value }
            return nil
        }
        switch event.name {
        case .pageView:
            return .pageView(pageType: event.dataLayer.page.type.rawValue, ressort: event.dataLayer.page.ressort)
        case .articleOpen:
            guard let id = string("articleId"), let ressort = string("ressort") else { return nil }
            return .articleOpened(articleId: id, ressort: ressort, source: string("source"))
        case .articleRead:
            guard let id = string("articleId"), let percentage = int("readPercentage"),
                  let dwell = int("dwellTimeSeconds") else { return nil }
            return .articleRead(articleId: id, readPercentage: percentage, dwellTimeSeconds: dwell)
        case .paywallView:
            guard let id = string("articleId") else { return nil }
            return .paywallView(articleId: id)
        case .login:
            return string("ssoId").map { .login(ssoId: $0) }
        case .registration:
            return string("ssoId").map { .registration(ssoId: $0) }
        case .logout:
            return .logout
        }
    }
}
