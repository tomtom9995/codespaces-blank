import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Transport-level request, independent of URLSession so the mock needs no networking.
struct TransportRequest: Sendable {
    var method: String
    var path: String
    var query: [String: String] = [:]
    var headers: [String: String] = [:]
    var body: Data?
}

struct TransportResponse: Sendable {
    var statusCode: Int
    var body: Data
}

/// Sends requests to the personalization backend.
protocol Transport: Sendable {
    func send(_ request: TransportRequest) async throws -> TransportResponse
}

enum TransportError: Error, Equatable {
    case invalidURL
    case invalidResponse
}

/// Real HTTP transport via URLSession.
struct URLSessionTransport: Transport {
    let baseURL: URL
    let session: URLSession

    init(baseURL: URL, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.session = session
    }

    func send(_ request: TransportRequest) async throws -> TransportResponse {
        let relative = request.path.hasPrefix("/") ? String(request.path.dropFirst()) : request.path
        guard var components = URLComponents(url: baseURL.appendingPathComponent(relative), resolvingAgainstBaseURL: false) else {
            throw TransportError.invalidURL
        }
        if !request.query.isEmpty {
            components.queryItems = request.query.keys.sorted().map { URLQueryItem(name: $0, value: request.query[$0]) }
        }
        guard let url = components.url else { throw TransportError.invalidURL }
        var urlRequest = URLRequest(url: url)
        urlRequest.httpMethod = request.method
        urlRequest.httpBody = request.body
        for (name, value) in request.headers { urlRequest.setValue(value, forHTTPHeaderField: name) }
        let (data, response) = try await session.data(for: urlRequest)
        guard let http = response as? HTTPURLResponse else { throw TransportError.invalidResponse }
        return TransportResponse(statusCode: http.statusCode, body: data)
    }
}
