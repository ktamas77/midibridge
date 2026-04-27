// MidiBridgeMenuBar — tiny macOS menubar app that polls a midibridge daemon's
// /stats endpoint and shows live counts.
//
// Usage:
//   swift build -c release
//   .build/release/MidiBridgeMenuBar [--url http://127.0.0.1:7900]

import AppKit
import Foundation

// MARK: - Stats payload

struct Stats: Decodable {
    let uptimeSeconds: Int
    let requestCount: Int
    let messageCount: Int
    let errorCount: Int
    let lastRequestAt: Int64?
    let lastError: LastError?
    let byType: [String: Int]
    let byPort: [String: Int]
    let ports: [String]
    let systemOutputs: [String]?

    struct LastError: Decodable {
        let message: String
        let at: Int64
    }
}

// MARK: - Daemon client

final class DaemonClient {
    var baseURL: URL
    var lastStats: Stats?
    var lastFetchSucceeded: Bool = false
    var lastErrorMessage: String?

    init(baseURL: URL) {
        self.baseURL = baseURL
    }

    func fetchStats(completion: @escaping (Stats?) -> Void) {
        let url = baseURL.appendingPathComponent("stats")
        var req = URLRequest(url: url)
        req.timeoutInterval = 1.5
        URLSession.shared.dataTask(with: req) { data, response, error in
            if let error = error {
                self.lastFetchSucceeded = false
                self.lastErrorMessage = error.localizedDescription
                DispatchQueue.main.async { completion(nil) }
                return
            }
            guard let http = response as? HTTPURLResponse, http.statusCode == 200, let data = data else {
                self.lastFetchSucceeded = false
                self.lastErrorMessage = "HTTP error"
                DispatchQueue.main.async { completion(nil) }
                return
            }
            do {
                let decoder = JSONDecoder()
                let stats = try decoder.decode(Stats.self, from: data)
                self.lastFetchSucceeded = true
                self.lastErrorMessage = nil
                self.lastStats = stats
                DispatchQueue.main.async { completion(stats) }
            } catch {
                self.lastFetchSucceeded = false
                self.lastErrorMessage = "Parse error: \(error)"
                DispatchQueue.main.async { completion(nil) }
            }
        }.resume()
    }
}

// MARK: - App delegate

final class AppDelegate: NSObject, NSApplicationDelegate {
    var statusItem: NSStatusItem!
    let menu = NSMenu()
    var pollTimer: Timer?
    var client: DaemonClient!

    let titleItem = NSMenuItem(title: "midibridge", action: nil, keyEquivalent: "")
    let urlItem = NSMenuItem(title: "", action: nil, keyEquivalent: "")
    let statusLine = NSMenuItem(title: "", action: nil, keyEquivalent: "")
    let uptimeLine = NSMenuItem(title: "", action: nil, keyEquivalent: "")
    let messagesLine = NSMenuItem(title: "", action: nil, keyEquivalent: "")
    let requestsLine = NSMenuItem(title: "", action: nil, keyEquivalent: "")
    let errorsLine = NSMenuItem(title: "", action: nil, keyEquivalent: "")
    let portsHeader = NSMenuItem(title: "Ports", action: nil, keyEquivalent: "")
    let portsContainer = NSMenuItem()
    let typesHeader = NSMenuItem(title: "Messages by type", action: nil, keyEquivalent: "")
    let typesContainer = NSMenuItem()

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Parse --url
        var urlString = "http://127.0.0.1:7900"
        let args = CommandLine.arguments
        if let i = args.firstIndex(of: "--url"), i + 1 < args.count {
            urlString = args[i + 1]
        } else if let env = ProcessInfo.processInfo.environment["MIDIBRIDGE_URL"] {
            urlString = env
        }
        guard let url = URL(string: urlString) else {
            fputs("Invalid --url \(urlString)\n", stderr)
            exit(2)
        }
        client = DaemonClient(baseURL: url)

        // Status item
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let button = statusItem.button {
            button.title = "🎹"
            button.toolTip = "midibridge"
        }

        // Build static menu skeleton
        titleItem.isEnabled = false
        urlItem.isEnabled = false
        statusLine.isEnabled = false
        uptimeLine.isEnabled = false
        messagesLine.isEnabled = false
        requestsLine.isEnabled = false
        errorsLine.isEnabled = false
        portsHeader.isEnabled = false
        typesHeader.isEnabled = false

        urlItem.title = "→ \(url.absoluteString)"

        menu.addItem(titleItem)
        menu.addItem(urlItem)
        menu.addItem(.separator())
        menu.addItem(statusLine)
        menu.addItem(uptimeLine)
        menu.addItem(.separator())
        menu.addItem(messagesLine)
        menu.addItem(requestsLine)
        menu.addItem(errorsLine)
        menu.addItem(.separator())
        menu.addItem(portsHeader)
        menu.addItem(portsContainer)
        menu.addItem(.separator())
        menu.addItem(typesHeader)
        menu.addItem(typesContainer)
        menu.addItem(.separator())

        let openLogs = NSMenuItem(title: "Open Logs Folder", action: #selector(openLogs(_:)), keyEquivalent: "l")
        openLogs.target = self
        menu.addItem(openLogs)

        let copyURL = NSMenuItem(title: "Copy URL", action: #selector(copyURL(_:)), keyEquivalent: "c")
        copyURL.target = self
        menu.addItem(copyURL)

        let refresh = NSMenuItem(title: "Refresh Now", action: #selector(refreshNow(_:)), keyEquivalent: "r")
        refresh.target = self
        menu.addItem(refresh)

        menu.addItem(.separator())
        let quit = NSMenuItem(title: "Quit", action: #selector(quit(_:)), keyEquivalent: "q")
        quit.target = self
        menu.addItem(quit)

        statusItem.menu = menu

        // Initial render + poll loop
        renderEmpty()
        refreshNow(self)
        pollTimer = Timer.scheduledTimer(withTimeInterval: 2.0, repeats: true) { [weak self] _ in
            self?.refreshNow(self ?? "")
        }
    }

    @objc func refreshNow(_ sender: Any) {
        client.fetchStats { stats in
            self.render(stats: stats)
        }
    }

    @objc func quit(_ sender: Any) {
        NSApp.terminate(nil)
    }

    @objc func copyURL(_ sender: Any) {
        let pb = NSPasteboard.general
        pb.clearContents()
        pb.setString(client.baseURL.absoluteString, forType: .string)
    }

    @objc func openLogs(_ sender: Any) {
        let path = NSString("~/Library/Logs/midibridge").expandingTildeInPath
        NSWorkspace.shared.open(URL(fileURLWithPath: path))
    }

    private func renderEmpty() {
        statusLine.title = "Status: connecting…"
        uptimeLine.title = "Uptime: —"
        messagesLine.title = "Messages: —"
        requestsLine.title = "Requests: —"
        errorsLine.title = "Errors: —"
        portsContainer.submenu = NSMenu()
        typesContainer.submenu = NSMenu()
    }

    private func render(stats: Stats?) {
        guard let stats = stats else {
            statusLine.title = "Status: ⚠️ unreachable"
            statusItem.button?.title = "🎹⚠️"
            uptimeLine.title = "Uptime: —"
            messagesLine.title = "Messages: —"
            requestsLine.title = "Requests: —"
            errorsLine.title = client.lastErrorMessage.map { "Errors: \($0)" } ?? "Errors: —"
            return
        }

        statusItem.button?.title = stats.errorCount > 0 ? "🎹·" : "🎹"
        statusLine.title = "Status: ✅ running"
        uptimeLine.title = "Uptime: \(formatUptime(stats.uptimeSeconds))"
        messagesLine.title = "Messages sent: \(stats.messageCount)"
        requestsLine.title = "Requests: \(stats.requestCount)"
        if stats.errorCount > 0 {
            errorsLine.title = "Errors: \(stats.errorCount)"
        } else {
            errorsLine.title = "Errors: 0"
        }

        // Ports submenu
        let portsMenu = NSMenu()
        for port in stats.ports {
            let count = stats.byPort[port] ?? 0
            portsMenu.addItem(NSMenuItem(title: "\(port) — \(count) msgs", action: nil, keyEquivalent: ""))
        }
        if stats.ports.isEmpty {
            portsMenu.addItem(NSMenuItem(title: "(none)", action: nil, keyEquivalent: ""))
        }
        portsContainer.submenu = portsMenu

        // Types submenu
        let typesMenu = NSMenu()
        let sortedTypes = stats.byType.sorted { $0.key < $1.key }
        for (k, v) in sortedTypes {
            typesMenu.addItem(NSMenuItem(title: "\(k): \(v)", action: nil, keyEquivalent: ""))
        }
        if sortedTypes.isEmpty {
            typesMenu.addItem(NSMenuItem(title: "(no messages yet)", action: nil, keyEquivalent: ""))
        }
        typesContainer.submenu = typesMenu
    }

    private func formatUptime(_ seconds: Int) -> String {
        if seconds < 60 { return "\(seconds)s" }
        if seconds < 3600 { return "\(seconds / 60)m \(seconds % 60)s" }
        let h = seconds / 3600
        let m = (seconds % 3600) / 60
        return "\(h)h \(m)m"
    }
}

// MARK: - Main

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)  // no Dock icon
app.run()
