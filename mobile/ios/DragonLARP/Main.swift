import SwiftUI
import UIKit
import WebKit

/// Адрес онлайн-версии берётся из Info.plist (ключ DragonLARPDefaultURL).
/// Игра при этом целиком лежит в приложении: папка webapp/ в ресурсах,
/// схема dragonlarp:// — см. LocalSchemeHandler.
enum AppConfig {
    static let scheme = "dragonlarp"
    static let localURL = "dragonlarp://app/index.html"

    static var defaultURL: String {
        let value = Bundle.main.object(forInfoDictionaryKey: "DragonLARPDefaultURL") as? String ?? ""
        return value.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

@main
struct DragonLARPApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}

struct ContentView: View {
    private enum ActiveAlert: Identifiable {
        case error(String)
        case about

        var id: String {
            switch self {
            case .error(let text): return "error-\(text)"
            case .about: return "about"
            }
        }
    }

    @AppStorage("online_url") private var onlineURL = ""
    @StateObject private var model = WebViewModel()
    @State private var showSettings = false
    @State private var address = ""
    @State private var alert: ActiveAlert?

    private var serverURL: String {
        let value = normalized(onlineURL)
        return value.isEmpty ? AppConfig.localURL : value
    }

    private var isLocal: Bool { serverURL == AppConfig.localURL }

    var body: some View {
        NavigationView {
            ZStack(alignment: .top) {
                WebView(model: model, urlString: serverURL)
                    .ignoresSafeArea(edges: .bottom)
                if model.progress > 0 && model.progress < 1 {
                    ProgressView(value: model.progress)
                        .progressViewStyle(.linear)
                        .tint(Color(red: 1.0, green: 0.69, blue: 0.0))
                }
            }
            .navigationTitle("Dragon LARP")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarTrailing) {
                    Menu {
                        Button(isLocal ? "Встроенная игра ✓" : "Встроенная игра") {
                            openLocal()
                        }
                        Button("Онлайн-версия") {
                            address = AppConfig.defaultURL
                            showSettings = true
                        }
                        Button("Обновить") { model.reload() }
                        Button("О приложении") { alert = .about }
                    } label: {
                        Image(systemName: "ellipsis.circle")
                    }
                }
            }
            .sheet(isPresented: $showSettings) { settingsSheet }
            .onReceive(model.$errorText) { text in
                guard let text = text, !text.isEmpty else { return }
                alert = .error(text)
            }
            .alert(item: $alert) { item in
                switch item {
                case .error(let message):
                    return Alert(
                        title: Text("Нет связи с сервером"),
                        message: Text(message),
                        primaryButton: .default(Text("Повторить")) {
                            model.errorText = nil
                            model.reload()
                        },
                        secondaryButton: .default(Text("Встроенная игра")) {
                            model.errorText = nil
                            openLocal()
                        }
                    )
                case .about:
                    return Alert(
                        title: Text("Dragon LARP"),
                        message: Text(
                            "Демо-казино с виртуальной валютой. Реальных ставок и выплат нет.\n\n"
                            + "Игра уже встроена в приложение: она работает без интернета, "
                            + "баланс и инвентарь хранятся в этом телефоне.\n\n"
                            + "Меню → «Онлайн-версия» подключает общий сервер с Telegram-ботом."
                        ),
                        dismissButton: .default(Text("Понятно"))
                    )
                }
            }
        }
        .navigationViewStyle(.stack)
    }

    private var settingsSheet: some View {
        NavigationView {
            Form {
                Section(header: Text("Онлайн-версия")) {
                    TextField("https://example.com", text: $address)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .disableAutocorrection(true)
                }
                Section(footer: Text(
                    "Игра уже встроена и работает без интернета. Онлайн-версия нужна "
                    + "для входа через Telegram-бота, общего Crash и синхронизации между устройствами. "
                    + "Адрес по умолчанию: "
                    + (AppConfig.defaultURL.isEmpty ? "не задан" : AppConfig.defaultURL)
                )) {
                    Button("Открыть онлайн-версию") {
                        let value = normalized(address)
                        guard value.hasPrefix("http://") || value.hasPrefix("https://"),
                              let parsed = URL(string: value),
                              let host = parsed.host,
                              !host.isEmpty
                        else { return }
                        onlineURL = value
                        showSettings = false
                        model.load(value)
                    }
                    Button("Встроенная игра") {
                        showSettings = false
                        openLocal()
                    }
                }
            }
            .navigationTitle("Настройки")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) {
                    Button("Отмена") { showSettings = false }
                }
            }
        }
    }

    private func openLocal() {
        onlineURL = ""
        model.errorText = nil
        model.load(AppConfig.localURL)
    }

    private func normalized(_ raw: String) -> String {
        var value = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        while value.hasSuffix("/") {
            value.removeLast()
        }
        return value
    }
}

/// Отдаёт файлы из webapp/ в ресурсах приложения по схеме dragonlarp://.
/// Отдельная схема нужна, чтобы работали ES-модули и fetch, а относительные
/// адреса (/js/app.js, /api/config) разрешались как на обычном сайте.
final class LocalSchemeHandler: NSObject, WKURLSchemeHandler {
    private let root: URL?
    private let mimeTypes: [String: String] = [
        "html": "text/html",
        "js": "text/javascript",
        "mjs": "text/javascript",
        "css": "text/css",
        "json": "application/json",
        "webmanifest": "application/manifest+json",
        "png": "image/png",
        "svg": "image/svg+xml",
        "woff2": "font/woff2",
        "woff": "font/woff",
        "ico": "image/x-icon",
    ]

    override init() {
        root = Bundle.main.url(forResource: "webapp", withExtension: nil)
        super.init()
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url, let root = root else {
            respond(urlSchemeTask, url: urlSchemeTask.request.url, status: 404, body: Data())
            return
        }
        var path = url.path
        if path.isEmpty || path == "/" {
            path = "/index.html"
        }
        if path.hasPrefix("/api/") || path.contains("..") {
            // Бэкенда в приложении нет: страница сама уйдёт в автономный режим.
            respond(urlSchemeTask, url: url, status: 404, body: Data())
            return
        }
        let file = root.appendingPathComponent(String(path.dropFirst()))
        let standardized = file.standardizedFileURL
        guard standardized.path.hasPrefix(root.standardizedFileURL.path),
              let data = try? Data(contentsOf: standardized)
        else {
            respond(urlSchemeTask, url: url, status: 404, body: Data())
            return
        }
        let mime = mimeType(for: path)
        let response = HTTPURLResponse(
            url: url,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: [
                "Content-Type": "\(mime); charset=utf-8",
                "Cache-Control": "no-store",
                // ES-модули WebKit запрашивает в CORS-режиме. У схемы
                // dragonlarp:// происхождение непрозрачное, поэтому без
                // этого заголовка import падает с ошибкой CORS.
                "Access-Control-Allow-Origin": "*",
            ]
        )
        if let response = response {
            urlSchemeTask.didReceive(response)
        }
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        /* Синхронная отдача: отменять нечего. */
    }

    private func respond(_ task: WKURLSchemeTask, url: URL?, status: Int, body: Data) {
        guard let url = url else { return }
        if let response = HTTPURLResponse(
            url: url,
            statusCode: status,
            httpVersion: "HTTP/1.1",
            headerFields: [
                "Content-Type": "text/plain; charset=utf-8",
                "Access-Control-Allow-Origin": "*",
            ]
        ) {
            task.didReceive(response)
        }
        task.didReceive(body)
        task.didFinish()
    }

    private func mimeType(for path: String) -> String {
        let ext = (path as NSString).pathExtension.lowercased()
        return mimeTypes[ext] ?? "application/octet-stream"
    }
}

final class WebViewModel: NSObject, ObservableObject, WKScriptMessageHandler {
    @Published var progress: Double = 0
    @Published var errorText: String?

    let webView: WKWebView
    private var observation: NSKeyValueObservation?
    private let storageKey = "dm_storage"

    override init() {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.defaultWebpagePreferences.allowsContentJavaScript = true

        let controller = WKUserContentController()
        controller.addUserScript(WKUserScript(
            source: WebViewModel.storageSeedScript(),
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        config.userContentController = controller
        config.setURLSchemeHandler(LocalSchemeHandler(), forURLScheme: AppConfig.scheme)

        webView = WKWebView(frame: .zero, configuration: config)
        super.init()

        controller.add(self, name: "dmStorage")
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.contentInsetAdjustmentBehavior = .never

        observation = webView.observe(\.estimatedProgress, options: [.new]) { [weak self] view, _ in
            DispatchQueue.main.async {
                self?.progress = view.estimatedProgress
            }
        }
    }

    deinit {
        observation?.invalidate()
    }

    func load(_ urlString: String) {
        guard let url = URL(string: urlString) else { return }
        errorText = nil
        webView.load(URLRequest(url: url))
    }

    func reload() {
        errorText = nil
        if webView.url != nil {
            webView.reload()
        } else {
            webView.load(URLRequest(url: URL(string: AppConfig.localURL)!))
        }
    }

    func fail(_ message: String) {
        DispatchQueue.main.async {
            self.errorText = message
            self.progress = 1
        }
    }

    /* Сохранённое состояние попадает в страницу до первого скрипта игры:
       storage.js читает window.__dmNativeStorage и дальше шлёт сюда снимки. */
    private static func storageSeedScript() -> String {
        let raw = UserDefaults.standard.string(forKey: "dm_storage") ?? "{}"
        let object = (try? JSONSerialization.jsonObject(with: Data(raw.utf8))) as? [String: String]
        let clean = object.flatMap { try? JSONSerialization.data(withJSONObject: $0) }
        var json = clean.flatMap { String(data: $0, encoding: .utf8) } ?? "{}"
        json = json.replacingOccurrences(of: "\u{2028}", with: "\\u2028")
        json = json.replacingOccurrences(of: "\u{2029}", with: "\\u2029")
        return "window.__dmNativeStorage = \(json);"
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard message.name == "dmStorage",
              let payload = message.body as? [String: Any],
              JSONSerialization.isValidJSONObject(payload),
              let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8)
        else { return }
        UserDefaults.standard.set(json, forKey: storageKey)
    }
}

struct WebView: UIViewRepresentable {
    @ObservedObject var model: WebViewModel
    let urlString: String

    func makeCoordinator() -> Coordinator {
        Coordinator(model: model)
    }

    func makeUIView(context: Context) -> WKWebView {
        let webView = model.webView
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        if let url = URL(string: urlString) {
            webView.load(URLRequest(url: url))
        }
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        context.coordinator.model = model
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        var model: WebViewModel

        init(model: WebViewModel) {
            self.model = model
        }

        /// Вне приложения открываем только Telegram и не-web схемы.
        /// Всё остальное грузим внутри, чтобы не потерять сессию в Safari.
        private func isExternal(_ url: URL) -> Bool {
            let host = (url.host ?? "").lowercased()
            return host == "t.me" || host == "telegram.me" || host == "www.telegram.me"
        }

        func webView(_ webView: WKWebView,
                     decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.allow)
                return
            }
            let scheme = url.scheme?.lowercased() ?? ""
            if scheme == "http" || scheme == "https" {
                if isExternal(url) {
                    UIApplication.shared.open(url, options: [:], completionHandler: nil)
                    decisionHandler(.cancel)
                } else {
                    decisionHandler(.allow)
                }
                return
            }
            if scheme == AppConfig.scheme {
                decisionHandler(.allow)
                return
            }
            if scheme == "tg" || scheme == "mailto" || scheme == "tel" {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView,
                     createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction,
                     windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = navigationAction.request.url {
                if isExternal(url) {
                    UIApplication.shared.open(url, options: [:], completionHandler: nil)
                } else {
                    webView.load(navigationAction.request)
                }
            }
            return nil
        }

        func webView(_ webView: WKWebView,
                     didFailProvisionalNavigation navigation: WKNavigation!,
                     withError error: Error) {
            model.fail(error.localizedDescription)
        }

        func webView(_ webView: WKWebView,
                     didFail navigation: WKNavigation!,
                     withError error: Error) {
            model.fail(error.localizedDescription)
        }
    }
}
