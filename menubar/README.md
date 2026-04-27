# MidiBridgeMenuBar

A tiny native macOS status-bar app that polls a running [`midibridge`](..) daemon
and shows live counts (messages sent, requests, errors, per-port and per-type breakdowns).

No Electron, no Chromium — a single Swift binary that links against AppKit.

## Build

Requires Swift 5.9+ (Xcode Command Line Tools).

```sh
swift build -c release
```

The binary lands at `.build/release/MidiBridgeMenuBar`.

## Run

```sh
.build/release/MidiBridgeMenuBar                       # defaults to http://127.0.0.1:7900
.build/release/MidiBridgeMenuBar --url http://localhost:7900
MIDIBRIDGE_URL=http://other-mac:7900 .build/release/MidiBridgeMenuBar
```

The icon `🎹` appears in the menubar. The dropdown shows status, uptime,
counters, and submenus per-port and per-message-type. Click "Refresh Now" to
force an immediate poll.

## Auto-launch

The simplest path is to add the binary to **System Settings → General → Login
Items**. For a launchd-based setup, see the parent project's `launchd/`
directory.

## Why Swift?

A status-bar UI is purely native. Electron (~150 MB) is wildly oversized for
this; Tauri (~15 MB) is closer but still adds a Rust + JS toolchain.
A Swift+AppKit menubar app is ~2 MB, depends on nothing, looks correct, and
is ~250 lines of code.
