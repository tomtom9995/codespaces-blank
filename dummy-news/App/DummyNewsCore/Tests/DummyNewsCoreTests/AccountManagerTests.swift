import XCTest
@testable import DummyNewsCore

final class AccountManagerTests: XCTestCase {
    func testSsoIdIsDeterministicAndNormalized() {
        let a = AccountManager.ssoId(for: "Test@Example.com ")
        XCTAssertEqual(a, AccountManager.ssoId(for: "test@example.com"))
        XCTAssertNotEqual(a, AccountManager.ssoId(for: "other@example.com"))
        XCTAssertTrue(a.hasPrefix("sso-"))
        XCTAssertEqual(a.count, 20)
        // Known FNV-1a value guards against accidental algorithm changes.
        XCTAssertEqual(AccountManager.ssoId(for: "a@b.de"), "sso-3a143ddf548aed4f")
    }

    func testLoginSetsSsoIdAndNotifies() throws {
        let account = AccountManager(store: InMemoryStore())
        var events: [AccountEvent] = []
        account.addObserver { events.append($0) }
        try account.login(email: "leser@example.com", password: "x")
        XCTAssertTrue(account.state.isLoggedIn)
        XCTAssertEqual(account.state.ssoId, AccountManager.ssoId(for: "leser@example.com"))
        XCTAssertEqual(events, [.login(ssoId: AccountManager.ssoId(for: "leser@example.com"))])
    }

    func testValidation() {
        let account = AccountManager(store: InMemoryStore())
        XCTAssertThrowsError(try account.login(email: "kein-at", password: "x")) {
            XCTAssertEqual($0 as? AccountError, .invalidEmail)
        }
        XCTAssertThrowsError(try account.login(email: "a@b.de", password: "")) {
            XCTAssertEqual($0 as? AccountError, .emptyPassword)
        }
        XCTAssertThrowsError(try account.register(email: "a@b.de", password: "123")) {
            XCTAssertEqual($0 as? AccountError, .passwordTooShort(minimum: 6))
        }
        XCTAssertFalse(account.state.isLoggedIn)
    }

    func testRegistrationEvent() throws {
        let account = AccountManager(store: InMemoryStore())
        var events: [AccountEvent] = []
        account.addObserver { events.append($0) }
        try account.register(email: "neu@example.com", password: "geheim1")
        XCTAssertEqual(events, [.registration(ssoId: AccountManager.ssoId(for: "neu@example.com"))])
    }

    func testLogoutResetsSubscriptionAndPersists() throws {
        let store = InMemoryStore()
        let account = AccountManager(store: store)
        try account.login(email: "a@b.de", password: "x")
        account.setSubscribed(true)
        XCTAssertTrue(AccountManager(store: store).state.isSubscribed)
        account.logout()
        XCTAssertEqual(account.state, .loggedOut)
        XCTAssertEqual(AccountManager(store: store).state, .loggedOut)
    }

    func testSubscriptionWithoutLoginIsAllowedAndNotifiesOnce() {
        let account = AccountManager(store: InMemoryStore())
        var events: [AccountEvent] = []
        account.addObserver { events.append($0) }
        account.setSubscribed(true)
        account.setSubscribed(true)
        XCTAssertEqual(events, [.subscriptionChanged(isSubscribed: true)])
    }
}
