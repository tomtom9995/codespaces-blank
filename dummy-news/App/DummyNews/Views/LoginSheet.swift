import SwiftUI
import DummyNewsCore

/// "Willkommen" sheet with "Registrieren | Login" tabs. Any credentials work.
struct LoginSheet: View {
    enum Mode: String, CaseIterable, Identifiable {
        case register = "Registrieren"
        case login = "Login"
        var id: String { rawValue }
    }

    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State var mode: Mode = .login
    @State private var email = ""
    @State private var password = ""
    @State private var showPassword = false
    @State private var errorText: String?
    @State private var showForgotHint = false

    private var canSubmit: Bool { !email.isEmpty && !password.isEmpty }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    tabs
                    TextField("Benutzername / E-Mail", text: $email)
                        .textContentType(.username)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .inputField()
                    HStack {
                        Group {
                            if showPassword {
                                TextField("Passwort", text: $password)
                            } else {
                                SecureField("Passwort", text: $password)
                            }
                        }
                        .textContentType(mode == .login ? .password : .newPassword)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        Button {
                            showPassword.toggle()
                        } label: {
                            Image(systemName: showPassword ? "eye" : "eye.slash")
                                .foregroundStyle(Theme.ink)
                                .frame(width: 44, height: 44)
                        }
                        .accessibilityLabel(showPassword ? "Passwort verbergen" : "Passwort zeigen")
                    }
                    .inputField()
                    if let errorText {
                        Text(errorText)
                            .font(Theme.sans(15))
                            .foregroundStyle(.red)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    Button(action: submit) {
                        Text(mode.rawValue)
                            .font(Theme.sans(18, weight: .semibold))
                            .foregroundStyle(canSubmit ? .white : Theme.secondaryText)
                            .frame(maxWidth: .infinity, minHeight: 50)
                            .background(RoundedRectangle(cornerRadius: 3).fill(canSubmit ? Theme.navy : Theme.paywallGray))
                    }
                    .disabled(!canSubmit)
                    if mode == .login {
                        Button("Passwort vergessen?") { showForgotHint = true }
                            .font(Theme.sans(17, weight: .semibold))
                            .underline()
                            .foregroundStyle(Theme.ink)
                            .frame(minHeight: 44)
                    } else {
                        Text("Mindestens \(AccountManager.minimumPasswordLength) Zeichen.")
                            .font(Theme.sans(14))
                            .foregroundStyle(Theme.secondaryText)
                    }
                }
                .padding(Theme.margin)
            }
            .navigationTitle("Willkommen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { dismiss() } label: { Image(systemName: "xmark") }
                        .accessibilityLabel("Schließen")
                }
            }
            .alert("Testmodus", isPresented: $showForgotHint) {
                Button("OK", role: .cancel) {}
            } message: {
                Text("In dieser Test-App funktioniert jedes Passwort.")
            }
            .onChange(of: mode) { errorText = nil }
        }
        .presentationDragIndicator(.visible)
    }

    private var tabs: some View {
        HStack(spacing: 0) {
            ForEach(Mode.allCases) { tab in
                Button {
                    mode = tab
                } label: {
                    VStack(spacing: 10) {
                        Text(tab.rawValue)
                            .font(Theme.sans(18, weight: mode == tab ? .bold : .regular))
                            .foregroundStyle(Theme.ink)
                        Rectangle()
                            .fill(mode == tab ? Theme.ink : Theme.hairline)
                            .frame(height: mode == tab ? 3 : 1)
                    }
                    .frame(maxWidth: .infinity, minHeight: 44)
                }
                .accessibilityAddTraits(mode == tab ? .isSelected : [])
            }
        }
        .padding(.bottom, 8)
    }

    private func submit() {
        do {
            switch mode {
            case .login: try model.account.login(email: email, password: password)
            case .register: try model.account.register(email: email, password: password)
            }
            dismiss()
        } catch let error as AccountError {
            errorText = error.message
        } catch {
            errorText = "Das hat nicht geklappt. Versuche es noch einmal."
        }
    }
}

extension AccountError {
    var message: String {
        switch self {
        case .invalidEmail: "Gib eine gültige E-Mail-Adresse ein."
        case .emptyPassword: "Gib ein Passwort ein."
        case .passwordTooShort(let minimum): "Das Passwort braucht mindestens \(minimum) Zeichen."
        }
    }
}

private extension View {
    func inputField() -> some View {
        self.font(Theme.sans(18))
            .padding(.horizontal, 14)
            .frame(minHeight: 52)
            .overlay(RoundedRectangle(cornerRadius: 3).stroke(Theme.secondaryText.opacity(0.6), lineWidth: 1))
    }
}
