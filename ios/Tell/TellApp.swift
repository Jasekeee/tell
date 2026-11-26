import FirebaseAppCheck
import FirebaseCore
import SwiftUI
import UIKit

@main
struct TellMain: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate

    var body: some Scene {
        WindowGroup { RootView() }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        // App Check is enforced for AI Logic. The provider must be set BEFORE FirebaseApp.configure().
        #if DEBUG
        // Debug builds (Simulator, and the owner's iPhone on a free Apple ID): the debug provider.
        // The token comes from the gitignored ios/Secrets.xcconfig via Info.plist. If it's empty, the SDK
        // prints a new one in the Xcode console ("App Check debug token: '…'") to register in the console.
        if let token = Bundle.main.object(forInfoDictionaryKey: "TellAppCheckDebugToken") as? String, !token.isEmpty {
            setenv("FIRAAppCheckDebugToken", token, 1)
        }
        AppCheck.setAppCheckProviderFactory(AppCheckDebugProviderFactory())
        #else
        // Release builds: App Attest (needs a paid Apple Developer account and the App Attest capability).
        AppCheck.setAppCheckProviderFactory(TellAppAttestFactory())
        #endif
        if Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil {
            FirebaseApp.configure()
        }
        NetWatch.shared.start()
        return true
    }
}

#if !DEBUG
final class TellAppAttestFactory: NSObject, AppCheckProviderFactory {
    func createProvider(with app: FirebaseApp) -> AppCheckProvider? { AppAttestProvider(app: app) }
}
#endif
