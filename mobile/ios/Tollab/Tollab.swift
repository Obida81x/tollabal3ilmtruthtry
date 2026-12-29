import SwiftUI
import WebKit

// بداية تطبيق آيفون. تُفتح الصفحات الخارجية في متصفح النظام.
@main struct Tollab: App {
    var body: some Scene {
        WindowGroup { CommunityView().ignoresSafeArea(.keyboard) }
    }
}
struct CommunityView: View {
    @State private var offline = false
    @State private var generation = 0
    var body: some View {
        Browser(offline: $offline).id(generation)
          .alert("تعذّر تحميل المجلس", isPresented: $offline) {
              Button("إعادة المحاولة") { generation += 1 }
          } message: { Text("تحقّق من اتصال الإنترنت ثم أعد المحاولة.") }
    }
}
struct Browser: UIViewRepresentable {
    @Binding var offline: Bool
    static let site = URL(string: "https://tollabal3ilmtruthtry-api-server.vercel.app/")!
    func makeCoordinator() -> Navigation { Navigation(offline: $offline) }
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.applicationNameForUserAgent = "TollabMobile/1"
        config.allowsInlineMediaPlayback = true
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        web.allowsBackForwardNavigationGestures = true
        web.load(URLRequest(url: Self.site))
        return web
    }
    func updateUIView(_ view: WKWebView, context: Context) {}
    final class Navigation: NSObject, WKNavigationDelegate, WKUIDelegate {
        @Binding var offline: Bool
        init(offline: Binding<Bool>) { _offline = offline; super.init() }
        func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if action.targetFrame?.isMainFrame == false { decisionHandler(.allow); return }
            guard let url = action.request.url, url.scheme == "https" else { decisionHandler(.cancel); return }
            if url.host == Browser.site.host && url.port == nil && action.targetFrame != nil {
                decisionHandler(.allow); return
            }
            if action.navigationType == .linkActivated { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
        }
        func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if (error as NSError).code != NSURLErrorCancelled { offline = true }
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
