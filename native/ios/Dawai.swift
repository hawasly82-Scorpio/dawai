import SwiftUI
import WebKit
import AlarmKit
import AppIntents
import ActivityKit
import CryptoKit

struct DoseInfo: AlarmMetadata {}
@MainActor
enum DeviceAlarms {
    static let manager = AlarmManager.shared
    static var records: [String: String] {
        get { UserDefaults.standard.dictionary(forKey: "scheduledDoseIDs") as? [String:String] ?? [:] }
        set { UserDefaults.standard.set(newValue, forKey: "scheduledDoseIDs") }
    }
    static func id(_ key: String) -> UUID {
        let bytes = Array(SHA256.hash(data: Data(key.utf8)).prefix(16))
        return UUID(uuid: (bytes[0],bytes[1],bytes[2],bytes[3],bytes[4],bytes[5],bytes[6],bytes[7],bytes[8],bytes[9],bytes[10],bytes[11],bytes[12],bytes[13],bytes[14],bytes[15]))
    }
    static func schedule(key: String, origin: String, date: Date, lang: String) async throws {
        let arabic = lang == "ar"
        let stop = AlarmButton(text: arabic ? "إيقاف" : "Stop", textColor: .white, systemImageName: "stop.circle")
        let later = AlarmButton(text: arabic ? "بعد ٥ دقائق" : "In 5 minutes", textColor: .white, systemImageName: "clock")
        let alert = AlarmPresentation.Alert(title: arabic ? "حان وقت الدواء" : "Medication reminder", stopButton: stop, secondaryButton: later, secondaryButtonBehavior: .custom)
        let attributes = AlarmAttributes<DoseInfo>(presentation: AlarmPresentation(alert: alert), metadata: DoseInfo(), tintColor: .teal)
        let config = AlarmManager.AlarmConfiguration<DoseInfo>.alarm(schedule: .fixed(date), attributes: attributes, secondaryIntent: SnoozeDose(origin: origin, lang: lang), sound: .named("voice_\(lang).caf"))
        _ = try await manager.schedule(id: id(key), configuration: config)
        records[key] = origin
    }
    static func sync(times: [Int64], active: [Int64], lang: String) async throws {
        let next = Set(times.map { String($0) })
        let open = Set(active.map { String($0) })
        let live = Set(try manager.alarms.map(\.id))
        for (key, origin) in records where !live.contains(id(key)) || (!next.contains(origin) && !open.contains(origin)) {
            if live.contains(id(key)) { try manager.cancel(id: id(key)) }
            records.removeValue(forKey: key)
        }
        let oldLang = UserDefaults.standard.string(forKey: "voiceLanguage")
        for t in times {
            let key = String(t)
            if live.contains(id(key)), oldLang == lang { continue }
            if live.contains(id(key)) {try manager.cancel(id: id(key))}
            try await schedule(key: key, origin: key, date: Date(timeIntervalSince1970: Double(t)/1000), lang: lang)
        }
        UserDefaults.standard.set(lang, forKey: "voiceLanguage")
    }
}
struct SnoozeDose: LiveActivityIntent {
    static var title: LocalizedStringResource = "Remind me in five minutes"
    @Parameter(title: "Dose") var origin: String
    @Parameter(title: "Language") var lang: String
    init() {}
    init(origin: String, lang: String) { self.origin = origin; self.lang = lang }
    @MainActor func perform() async throws -> some IntentResult {
        try await DeviceAlarms.schedule(key: UUID().uuidString, origin: origin, date: Date().addingTimeInterval(300), lang: lang)
        return .result()
    }
}
@MainActor
final class AlarmBridge: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    let host = "hawasly82-scorpio.github.io"
    func trusted(_ url: URL?) -> Bool {
        guard let u = url else {return false}
        return u.scheme == "https" && u.host == host && (u.path == "/dawai/" || u.path == "/dawai/index.html")
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.targetFrame?.isMainFrame == true && !trusted(action.request.url) {
            decisionHandler(.cancel)
            if action.navigationType == .linkActivated, let url = action.request.url, url.scheme == "https" { UIApplication.shared.open(url) }
        } else {decisionHandler(.allow)}
    }
    private func presenter(_ web: WKWebView) -> UIViewController? {
        var vc = web.window?.rootViewController
        while let presented = vc?.presentedViewController {vc = presented}
        return vc
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard let vc=presenter(webView) else {completionHandler(false);return}
        let a=UIAlertController(title:nil,message:message,preferredStyle:.alert)
        a.addAction(UIAlertAction(title:"إلغاء / Cancel",style:.cancel){_ in completionHandler(false)})
        a.addAction(UIAlertAction(title:"موافق / OK",style:.default){_ in completionHandler(true)})
        vc.present(a,animated:true)
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        guard let vc=presenter(webView) else {completionHandler(nil);return}
        let a=UIAlertController(title:nil,message:prompt,preferredStyle:.alert)
        a.addTextField{$0.text=defaultText}
        a.addAction(UIAlertAction(title:"إلغاء / Cancel",style:.cancel){_ in completionHandler(nil)})
        a.addAction(UIAlertAction(title:"موافق / OK",style:.default){_ in completionHandler(a.textFields?.first?.text)})
        vc.present(a,animated:true)
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, trusted(message.frameInfo.request.url), let args=message.body as? [String:Any], let op=args["op"] as? String else {replyHandler(nil,"Invalid request");return}
        Task { @MainActor in
            do {
                let m=DeviceAlarms.manager
                if op == "enable" && m.authorizationState == .notDetermined {_ = try await m.requestAuthorization()}
                if op == "disable" { for a in try m.alarms {try m.cancel(id:a.id)};DeviceAlarms.records=[:];replyHandler("ok",nil);return }
                guard m.authorizationState == .authorized else {replyHandler("denied",nil);return}
                if op == "sync", let times=args["times"] as? [NSNumber],let active=args["active"] as? [NSNumber] {
                    let lang=args["lang"] as? String ?? "ar"
                    try await DeviceAlarms.sync(times:times.map(\.int64Value),active:active.map(\.int64Value),lang:["ar","en","tr","es","fr","de"].contains(lang) ? lang : "ar")
                }
                replyHandler("ok",nil)
            } catch {replyHandler("error",nil)}
        }
    }
}
struct DawaiWeb: UIViewRepresentable {
    func makeCoordinator() -> AlarmBridge {AlarmBridge()}
    func makeUIView(context: Context) -> WKWebView {
        let c=WKWebViewConfiguration()
        c.userContentController.addScriptMessageHandler(context.coordinator, contentWorld:.page, name:"dawaiAlarm")
        let v=WKWebView(frame:.zero,configuration:c);v.navigationDelegate=context.coordinator;v.uiDelegate=context.coordinator
        v.load(URLRequest(url:URL(string:"https://hawasly82-scorpio.github.io/dawai/index.html?v=1.7.6")!));return v
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
@main struct DawaiApp: App {var body: some Scene {WindowGroup { DawaiWeb() }}}
