# midibridge

> Tiny REST → local MIDI bridge for macOS (and Linux/Windows). YAML-configurable,
> launchd-installable, with an optional native Swift menubar status app.

`midibridge` is a small daemon that listens for HTTP requests and forwards them
as local MIDI messages. It uses CoreMIDI directly (no Network MIDI session
required), so it survives reboots and works headless.

It was born from a need to drive a MIDI-only macOS app (Vythm) from a different
Mac on the same LAN, without depending on the fragile Network MIDI session.

## Why?

- **You have an app on macOS that only speaks MIDI** (a visualizer, a synth,
  Ableton, etc.) and want to drive it from a different machine over the network.
- **You want to expose simple HTTP endpoints** to your Stream Deck / OBS /
  custom dashboard / studio controller and have them turn into MIDI.
- **macOS Network MIDI is unreliable** (manual re-enable after reboot, fiddly
  Directory connections). A local virtual port created by `midibridge` is
  always present as long as the daemon runs.

## Install

```sh
git clone https://github.com/ktamas77/midibridge.git
cd midibridge
npm install
cp examples/config.example.yaml ~/.midibridge/config.yaml   # or anywhere
node src/cli.js --config ~/.midibridge/config.yaml
```

Or install as a launchd LaunchAgent that survives reboots:

```sh
./scripts/install-launchd.sh
```

This:

- Creates a starter config at `~/.midibridge/config.yaml` (if missing)
- Installs `~/Library/LaunchAgents/com.ktamas77.midibridge.plist`
- Loads + starts the agent
- Logs to `~/Library/Logs/midibridge/midibridge.{out,err}.log`

To stop and remove:

```sh
./scripts/uninstall-launchd.sh
```

## Configure

`config.yaml`:

```yaml
http:
  host: 0.0.0.0
  port: 7900

ports:
  - name: midibridge
    virtual: true       # creates a virtual CoreMIDI port other apps can subscribe to
  # - name: IAC Driver Bus 1
  #   virtual: false    # use an existing system MIDI port

routes:
  - path: /preset
    messages:
      - { type: program, channel: 1, program: "{{program}}" }

  - path: /flash
    messages:
      - { type: note, channel: 1, note: 60, velocity: 100, durationMs: 100 }
```

The receiving app (Vythm, Ableton, etc.) subscribes to the port named
`midibridge` and sees it as a normal MIDI input.

## REST API

### Built-in endpoints

All built-ins accept JSON. `port` is optional — defaults to the first port in
your `ports:` list.

```http
POST /cc       { "port": "midibridge", "channel": 1, "cc": 20, "value": 127 }
POST /note     { "channel": 1, "note": 60, "velocity": 100, "durationMs": 200 }
POST /noteon   { "channel": 1, "note": 60, "velocity": 100 }
POST /noteoff  { "channel": 1, "note": 60 }
POST /program  { "channel": 1, "program": 5 }
POST /clock    {}                                # MIDI clock tick (24 PPQN)
POST /start    {}
POST /stop     {}
POST /continue {}
```

### Custom routes

Defined in YAML. Each route has one or more message templates with
`{{placeholder}}` substitution from the POST body.

```yaml
routes:
  - path: /preset
    messages:
      - { type: program, channel: 1, program: "{{program}}" }
```

```http
POST /preset { "program": 12 }     # → Program Change 12 on channel 1
```

### Status & introspection

```http
GET /healthz   → { "ok": true }
GET /stats     → counters, ports, system MIDI outputs visible to CoreMIDI
GET /routes    → list of built-in and custom routes
```

## Menubar app (optional)

A native Swift menubar app shows live stats from the daemon's `/stats`
endpoint. See [`menubar/`](./menubar) for build instructions.

```sh
cd menubar
swift build -c release
.build/release/MidiBridgeMenuBar --url http://localhost:7900
```

## Examples

### Vythm preset switcher

Vythm receives MIDI Program Change to switch presets. After installing
`midibridge` on the Mac running Vythm:

```yaml
routes:
  - path: /vythm/preset
    messages:
      - { type: program, channel: 1, program: "{{program}}" }
```

From any other machine:

```sh
curl -X POST http://mac-mini.local:7900/vythm/preset \
     -H 'Content-Type: application/json' \
     -d '{"program": 7}'
```

### Beat-synced trigger

If your show controller fires HTTP on each beat, route it to a Note On:

```yaml
routes:
  - path: /beat/kick
    messages:
      - { type: note, channel: 1, note: 36, velocity: 100, durationMs: 50 }
```

## License

MIT — see [LICENSE](./LICENSE).

## Acknowledgments

- Built on [easymidi](https://github.com/dinchak/node-easymidi), which wraps
  [@julusian/midi](https://github.com/Julusian/node-midi).
