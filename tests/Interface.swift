// Запуск из корня проекта через swift tests/Interface.swift
import Cocoa
import WebKit

let app = NSApplication.shared
let config = WKWebViewConfiguration()
config.websiteDataStore = .nonPersistent()
let view = WKWebView(frame: NSRect(x:0,y:0,width:1366,height:768), configuration:config)
let root = URL(fileURLWithPath:FileManager.default.currentDirectoryPath)
let page = root.appendingPathComponent("Seti_KR_trainer.html")
let commands = CommandLine.arguments.contains("--commands")
let kr2 = CommandLine.arguments.contains("--kr2")
let lessons = CommandLine.arguments.contains("--lessons")
let catalog = CommandLine.arguments.contains("--catalog")
let submissions = CommandLine.arguments.contains("--submissions")
let extra = ["practice", "equivalents", "photo"].first { CommandLine.arguments.contains("--" + $0) }
let variants = extra != nil || submissions || kr2 || lessons || catalog || CommandLine.arguments.contains("--variants")
let portal = CommandLine.arguments.contains("--portal")
let theatre = CommandLine.arguments.contains("--theatre")
let desk = CommandLine.arguments.contains("--desk")
let test = try String(contentsOf: root.appendingPathComponent(extra.map { "tests/" + $0 + ".js" } ?? (submissions ? "tests/submissions.js" : catalog ? "tests/catalog.js" : lessons ? "tests/packet-lessons.js" : portal ? "tests/portal.js" : kr2 ? "tests/kr2.js" : commands ? "tests/commands.js" : variants ? "tests/variants.js" : theatre ? "tests/theatre.js" : desk ? "tests/desk.js" : "tests/interface.js")), encoding:.utf8)
class Runner: NSObject, WKNavigationDelegate {
    func webView(_ webView:WKWebView, didFinish navigation:WKNavigation!) {
        func run(_ width:Int) {
            view.setFrameSize(NSSize(width:width,height:desk ? (width==1440 ? 900 : 800) : 768))
            view.evaluateJavaScript(test) { result,error in
                guard error == nil, let status=result as? String, status.hasPrefix("OK") else {
                    print(error?.localizedDescription ?? String(describing:result))
                    exit(1)
                }
                print(width,status)
                if desk && width>360 {run(width==1440 ? 1280 : 360)} else if !commands && !variants && width==1366 {run(360)} else {exit(0)}
            }
        }
        run(desk ? 1440 : 1366)
    }
}
let runner=Runner()
view.navigationDelegate=runner
if commands {
    let source = root.deletingLastPathComponent().appendingPathComponent("materials/context/KR3.json")
    let data = try Data(contentsOf:source).base64EncodedString()
    let content = "window.testSource = '" + data + "';"
    config.userContentController.addUserScript(WKUserScript(source:content,injectionTime:.atDocumentStart,forMainFrameOnly:true))
}
if CommandLine.arguments.contains("--preview") {
    view.load(URLRequest(url:URL(string:"http://127.0.0.1:8765/")!))
} else {
    view.loadFileURL(page,allowingReadAccessTo:root)
}
DispatchQueue.main.asyncAfter(deadline:.now()+45){print("WebKit timeout"); exit(2)}
app.run()
