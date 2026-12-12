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
let test = try String(contentsOf: root.appendingPathComponent(commands ? "tests/commands.js" : "tests/interface.js"), encoding:.utf8)
class Runner: NSObject, WKNavigationDelegate {
    func webView(_ webView:WKWebView, didFinish navigation:WKNavigation!) {
        func run(_ width:Int) {
            view.setFrameSize(NSSize(width:width,height:768))
            view.evaluateJavaScript(test) { result,error in
                guard error == nil, let status=result as? String, status.hasPrefix("OK") else {
                    print(error?.localizedDescription ?? String(describing:result))
                    exit(1)
                }
                print(width,status)
                if !commands && width==1366 {run(360)} else {exit(0)}
            }
        }
        run(1366)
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
view.loadFileURL(page,allowingReadAccessTo:root)
DispatchQueue.main.asyncAfter(deadline:.now()+45){print("WebKit timeout"); exit(2)}
app.run()
