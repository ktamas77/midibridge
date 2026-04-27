// MIDI port manager — wraps easymidi with port-by-name lookup, channel/value
// clamping, and a portable note-on/note-off helper.

import * as easymidi from 'easymidi';

const ch = (n) => Math.max(0, Math.min(15, (typeof n === 'number' ? n : 1) - 1));
const v7 = (n) => Math.max(0, Math.min(127, Math.round(typeof n === 'number' ? n : 0)));

export class MidiManager {
  constructor() {
    /** @type {Map<string, import('easymidi').Output>} */
    this.outputs = new Map();
    /** @type {string|null} */
    this.defaultPort = null;
  }

  openPort(spec) {
    if (this.outputs.has(spec.name)) return;
    const out = new easymidi.Output(spec.name, spec.virtual === true);
    this.outputs.set(spec.name, out);
    if (this.defaultPort === null) this.defaultPort = spec.name;
  }

  closeAll() {
    for (const [, out] of this.outputs) {
      try {
        out.close();
      } catch {
        // ignore
      }
    }
    this.outputs.clear();
    this.defaultPort = null;
  }

  resolvePort(name) {
    const target = name ?? this.defaultPort;
    if (!target) throw new Error('No MIDI ports configured');
    const out = this.outputs.get(target);
    if (!out) throw new Error(`Unknown MIDI port: ${target}`);
    return out;
  }

  send(portName, type, params = {}) {
    const out = this.resolvePort(portName);
    switch (type) {
      case 'cc':
        out.send('cc', {
          channel: ch(params.channel),
          controller: v7(params.cc ?? params.controller),
          value: v7(params.value),
        });
        return;

      case 'noteon':
        out.send('noteon', {
          channel: ch(params.channel),
          note: v7(params.note),
          velocity: v7(params.velocity ?? 100),
        });
        return;

      case 'noteoff':
        out.send('noteoff', {
          channel: ch(params.channel),
          note: v7(params.note),
          velocity: v7(params.velocity ?? 0),
        });
        return;

      case 'note': {
        const c = ch(params.channel);
        const n = v7(params.note);
        const vel = v7(params.velocity ?? 100);
        const dur = Math.max(1, Number(params.durationMs ?? 200));
        out.send('noteon', { channel: c, note: n, velocity: vel });
        setTimeout(() => {
          try {
            out.send('noteoff', { channel: c, note: n, velocity: 0 });
          } catch {
            // port may have closed; ignore
          }
        }, dur);
        return;
      }

      case 'program':
        out.send('program', {
          channel: ch(params.channel),
          number: v7(params.program ?? params.number),
        });
        return;

      case 'clock':
        out.send('clock');
        return;

      case 'start':
        out.send('start');
        return;

      case 'stop':
        out.send('stop');
        return;

      case 'continue':
        out.send('continue');
        return;

      default:
        throw new Error(`Unknown MIDI message type: ${type}`);
    }
  }

  listPorts() {
    return Array.from(this.outputs.keys());
  }

  static availableSystemOutputs() {
    try {
      return easymidi.getOutputs();
    } catch {
      return [];
    }
  }
}
