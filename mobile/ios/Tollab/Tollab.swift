import SwiftUI
import WebKit

// بداية تطبيق آيفون. حساب المنصة والجلسة في مخزن WebKit الدائم.
@main struct Tollab: App {
    var body: some Scene {
        WindowGroup { CommunityView() }
    }
}

struct CommunityView: View {
    @State private var offline = false
    @State private var loading = true
    @State private var canGoBack = false
    @State private var shareURL: URL?
    @State private var web: WKWebView?
    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 16) {
                Button { web?.goBack() } label: {
                    Image(systemName: "chevron.backward").frame(width: 40, height: 44)
                }.disabled(!canGoBack).accessibilityLabel("رجوع")
                Text("مجتمع طلبة العلم").font(.headline).lineLimit(1)
                Spacer()
                if let link = shareURL {
                    ShareLink(item: link) {
                        Image(systemName: "square.and.arrow.up").frame(width: 40, height: 44)
                    }.accessibilityLabel("مشاركة الرابط")
                }
            }
            .padding(.horizontal, 12)
            .foregroundColor(.white).tint(.white)
            .background(Color(red: 0, green: 0.24, blue: 0.22))
            .environment(\.layoutDirection, .rightToLeft)
            Browser(offline: $offline, loading: $loading, canGoBack: $canGoBack,
                    shareURL: $shareURL, web: $web)
                .overlay(alignment: .top) {
                    if loading { ProgressView().padding(10).background(.regularMaterial, in: Capsule()) }
                }
        }
        .alert("تعذّر تحميل الصفحة", isPresented: $offline) {
            Button("إعادة المحاولة") {
                guard let view = web else { return }
                if view.url == nil { view.load(URLRequest(url: Browser.site)) }
                else { view.reload() }
            }
            Button("إلغاء", role: .cancel) {}
        } message: { Text("تحقّق من اتصال الإنترنت ثم أعد المحاولة.") }
    }
}
struct Browser: UIViewRepresentable {
    @Binding var offline: Bool
    @Binding var loading: Bool
    @Binding var canGoBack: Bool
    @Binding var shareURL: URL?
    @Binding var web: WKWebView?
    static let site = URL(string: "https://tollabal3ilmtruthtry-api-server.vercel.app/")!
    static func internalURL(_ url: URL) -> Bool {
        url.scheme == "https" && url.host == site.host && (url.port == nil || url.port == 443)
            && url.user == nil && url.password == nil
    }
    func makeCoordinator() -> Navigation { Navigation(self) }
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        // لا نستخدم رقم إصدار أندرويد كي يعمل مسجّل WebKit ولا يظهر تحديث APK.
        config.applicationNameForUserAgent = "TollabMobile/iOS-1.5.0"
        config.allowsInlineMediaPlayback = true
        config.websiteDataStore = .default()
        let view = WKWebView(frame: .zero, configuration: config)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.allowsBackForwardNavigationGestures = true
        context.coordinator.observe(view)
        DispatchQueue.main.async { self.web = view }
        view.load(URLRequest(url: Self.site))
        return view
    }
    func updateUIView(_ view: WKWebView, context: Context) {}
    static func dismantleUIView(_ view: WKWebView, coordinator: Navigation) {
        coordinator.observations.removeAll()
        view.stopLoading()
        view.navigationDelegate = nil
        view.uiDelegate = nil
    }
    final class Navigation: NSObject, WKNavigationDelegate, WKUIDelegate {
        var parent: Browser
        var observations: [NSKeyValueObservation] = []
        init(_ parent: Browser) { self.parent = parent; super.init() }
        func observe(_ view: WKWebView) {
            observations = [
                view.observe(\.canGoBack, options: [.initial, .new]) { [weak self] v, _ in
                    DispatchQueue.main.async { self?.parent.canGoBack = v.canGoBack }
                },
                view.observe(\.isLoading, options: [.new]) { [weak self] v, _ in
                    DispatchQueue.main.async { self?.parent.loading = v.isLoading }
                },
                view.observe(\.url, options: [.new]) { [weak self] v, _ in
                    DispatchQueue.main.async {
                        self?.parent.shareURL = nil
                        guard let url = v.url, Browser.internalURL(url),
                            url.path.range(of: #"^/(benefit|library|sessions)/[0-9]+$"#, options: .regularExpression) != nil
                            else { return }
                        // لا نشارك معاملات الرابط أو روابط الحساب والرسائل الخاصة.
                        self?.parent.shareURL = URL(string: url.path, relativeTo: Browser.site)?.absoluteURL
                    }
                }
            ]
        }
        func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if action.targetFrame?.isMainFrame == false { decisionHandler(.allow); return }
            guard let url = action.request.url, url.scheme == "https",
                  url.pathExtension.lowercased() != "apk" else { decisionHandler(.cancel); return }
            let signup = url.path == "/register" && URLComponents(url: url, resolvingAgainstBaseURL: false)?
                .queryItems?.contains(URLQueryItem(name:"browser",value:"1")) == true
            if Browser.internalURL(url) && !signup {
                if action.targetFrame == nil {
                    decisionHandler(.cancel)
                    if action.navigationType == .linkActivated { view.load(action.request) }
                } else { decisionHandler(.allow) }
                return
            }
            decisionHandler(.cancel)
            if action.navigationType == .linkActivated && action.sourceFrame.isMainFrame {
                UIApplication.shared.open(url)
            }
        }
        func webView(_ view: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                     initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                     decisionHandler: @escaping (WKPermissionDecision) -> Void) {
            guard frame.isMainFrame, origin.protocol == "https", origin.host == Browser.site.host,
                  origin.port == 0 || origin.port == 443, type == .microphone else {
                decisionHandler(.deny); return
            }
            decisionHandler(.prompt)
        }
        func report(_ error: Error) {
            if (error as NSError).code != NSURLErrorCancelled {
                parent.loading = false
                parent.offline = true
            }
        }
        func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { report(error) }
        func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { report(error) }
        func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
            parent.loading = false
            parent.offline = true
        }
        func webView(_ view: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            guard frame.isMainFrame, let root = view.window?.rootViewController, root.presentedViewController == nil else { completionHandler(false); return }
            let a = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            a.addAction(UIAlertAction(title: "إلغاء", style: .cancel) { _ in completionHandler(false) })
            a.addAction(UIAlertAction(title: "تأكيد", style: .default) { _ in completionHandler(true) })
            root.present(a, animated: true)
        }
    }
}
// نهاية تطبيق آيفون
