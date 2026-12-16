import Foundation

/// Static information about this SDK build.
public enum SDKInfo {
    /// Semantic version of the SDK, sent as `X-SDK-Version` with every request.
    public static let version = "0.1.0"
    /// Platform identifier, sent as `X-SDK-Platform`.
    public static let platform = "ios"
}
