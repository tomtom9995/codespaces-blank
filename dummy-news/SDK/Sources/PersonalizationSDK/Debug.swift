import Foundation

extension PersonalizationSDK {
    /// Inspection and mock-backend control for test apps. Not for production use.
    public enum Debug {
        /// Current SDK state.
        public static func state() async -> SDKDebugState {
            await shared.settle()
            return await shared.engine.debugState()
        }

        /// Last requests and responses, newest first.
        public static func networkLog() async -> [NetworkLogEntry] {
            await shared.settle()
            return await shared.engine.networkLog
        }

        /// Last `track` calls with their outcome, newest first.
        public static func signalLog() async -> [SignalLogEntry] {
            await shared.settle()
            return await shared.engine.signalLog
        }

        /// Settings of the built-in mock backend.
        public static func mockSettings() async -> MockBackendSettings {
            await shared.mockBackend.settings
        }

        /// Changes the mock backend and drops the cached remote config, so the
        /// next `recommendations` call sees the change immediately.
        public static func updateMockSettings(_ settings: MockBackendSettings) async {
            await shared.mockBackend.update(settings)
            await shared.settle()
            await shared.engine.invalidateRemoteConfig()
        }

        /// Seeds the mock remote config on first start (keeps existing settings).
        public static func seedMockSlots(_ slots: [MockSlotSettings]) async {
            await shared.mockBackend.seedSlotsIfEmpty(slots)
        }

        /// Article catalog the mock backend recommends from.
        public static func setMockCatalog(_ items: [MockCatalogItem]) async {
            await shared.mockBackend.setCatalog(items)
        }

        /// Ressort scores of the current user as seen by the mock backend.
        public static func mockProfile() async -> [String: Double] {
            let state = await state()
            guard let key = state.ssoId ?? state.deviceId else { return [:] }
            return await shared.mockBackend.profile(for: key).ressortScores
        }

        /// Forgets the cached remote config.
        public static func invalidateRemoteConfig() async {
            await shared.settle()
            await shared.engine.invalidateRemoteConfig()
        }

        /// New anonymous device ID.
        public static func resetDeviceId() async {
            await shared.settle()
            await shared.engine.resetDeviceId()
        }

        /// Deletes all SDK data on the device, including the mock backend state.
        public static func clearAllData(mockDefaults: MockBackendSettings = MockBackendSettings()) async {
            await shared.settle()
            await shared.engine.clearAllData()
            await shared.mockBackend.reset(defaults: mockDefaults)
        }
    }
}
