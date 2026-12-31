import SwiftUI
import WebKit
import UIKit

@main
struct HoldfastApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup {
            GameView()
                .ignoresSafeArea(.all)
                .persistentSystemOverlays(.hidden)
                .statusBarHidden(true)
                .preferredColorScheme(.dark)
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        application.isIdleTimerDisabled = true
        return true
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        .landscape
    }
}

/// Hosts the bundled offline HTML/CSS/JS game in a full-screen WebKit view.
struct GameView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let coordinator = context.coordinator

        let controller = WKUserContentController()
        controller.add(coordinator, name: "holdfast")

        // Restore the last safe-point save before the game scripts run.
        // The game treats window.__HOLDFAST_SAVE__ as a JSON string (or null).
        let raw = UserDefaults.standard.string(forKey: Coordinator.saveKey)
        let literal: String
        if let raw = raw,
           let data = try? JSONSerialization.data(withJSONObject: [raw]),
           let wrapped = String(data: data, encoding: .utf8) {
            literal = String(wrapped.dropFirst().dropLast())
        } else {
            literal = "null"
        }
        let bootScript = WKUserScript(
            source: "window.__HOLDFAST_SAVE__ = \(literal);",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        controller.addUserScript(bootScript)

        let config = WKWebViewConfiguration()
        config.userContentController = controller
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.allowsInlineMediaPlayback = true
        config.suppressesIncrementalRendering = false

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = coordinator
        webView.uiDelegate = coordinator
        webView.overrideUserInterfaceStyle = .dark
        webView.isOpaque = false
        let ink = UIColor(red: 7.0 / 255.0, green: 10.0 / 255.0, blue: 9.0 / 255.0, alpha: 1.0)
        webView.backgroundColor = ink
        webView.scrollView.backgroundColor = ink
        // Keep the outer scroll view enabled so inner panels (map prep, long lists) can scroll.
        webView.scrollView.bounces = false
        webView.scrollView.delaysContentTouches = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.showsVerticalScrollIndicator = false
        webView.scrollView.showsHorizontalScrollIndicator = false
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView.allowsBackForwardNavigationGestures = false
        webView.allowsLinkPreview = false
        #if DEBUG
        webView.configuration.preferences.setValue(true, forKey: "developerExtrasEnabled")
        #endif

        if let webDir = Bundle.main.url(forResource: "Web", withExtension: nil) {
            let index = webDir.appendingPathComponent("index.html")
            webView.loadFileURL(index, allowingReadAccessTo: webDir)
        } else {
            webView.loadHTMLString(
                "<body style=\"background:#070a09;color:#ece7d8;font-family:-apple-system,sans-serif;padding:40px\">Game files are missing from the app bundle.</body>",
                baseURL: nil
            )
        }
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "holdfast")
        uiView.stopLoading()
    }

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
        static let saveKey = "holdfast.web.save.v1"

        func userContentController(
            _ userContentController: WKUserContentController,
            didReceive message: WKScriptMessage
        ) {
            guard message.name == "holdfast",
                  let body = message.body as? [String: Any],
                  let type = body["type"] as? String else { return }

            switch type {
            case "save":
                if let raw = body["data"] as? String, !raw.isEmpty {
                    UserDefaults.standard.set(raw, forKey: Self.saveKey)
                }
            case "clear":
                UserDefaults.standard.removeObject(forKey: Self.saveKey)
            case "haptic":
                let style = (body["style"] as? String) ?? "light"
                if style == "heavy" {
                    UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
                } else if style == "medium" {
                    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                } else {
                    UIImpactFeedbackGenerator(style: .light).impactOccurred()
                }
            default:
                break
            }
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            if let url = navigationAction.request.url,
               url.isFileURL || url.scheme == "about" {
                decisionHandler(.allow)
                return
            }
            decisionHandler(.cancel)
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            // Keep pinch zoom off even if the system re-enables its recognizer.
            webView.scrollView.pinchGestureRecognizer?.isEnabled = false
            webView.scrollView.setContentOffset(.zero, animated: false)
        }

        func webView(
            _ webView: WKWebView,
            createWebViewWith configuration: WKWebViewConfiguration,
            for navigationAction: WKNavigationAction,
            windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            nil
        }
    }
}
