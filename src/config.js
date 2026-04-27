// YAML config loader + validator.

import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';

const VALID_MESSAGE_TYPES = new Set([
  'cc',
  'note',
  'noteon',
  'noteoff',
  'program',
  'clock',
  'start',
  'stop',
  'continue',
]);

export function loadConfig(path) {
  const raw = readFileSync(path, 'utf8');
  const parsed = yaml.load(raw);
  return validate(parsed);
}

function validate(c) {
  if (!c || typeof c !== 'object') {
    throw new Error('Config must be a YAML object');
  }

  const http = c.http ?? {};
  const host = http.host ?? '0.0.0.0';
  const port = http.port ?? 7900;
  if (typeof port !== 'number' || port < 1 || port > 65535) {
    throw new Error(`http.port must be 1..65535 (got ${port})`);
  }

  const ports = Array.isArray(c.ports) ? c.ports : [];
  if (ports.length === 0) {
    throw new Error('At least one MIDI port must be defined under `ports:`');
  }
  for (const p of ports) {
    if (!p.name || typeof p.name !== 'string') {
      throw new Error('Every port must have a string `name`');
    }
    if (typeof p.virtual !== 'boolean') {
      p.virtual = false;
    }
  }

  const routes = Array.isArray(c.routes) ? c.routes : [];
  for (const r of routes) {
    if (!r.path || typeof r.path !== 'string' || !r.path.startsWith('/')) {
      throw new Error(`Route path must start with '/', got ${JSON.stringify(r.path)}`);
    }
    if (!Array.isArray(r.messages) || r.messages.length === 0) {
      throw new Error(`Route ${r.path} must have a non-empty messages array`);
    }
    for (const m of r.messages) {
      if (!VALID_MESSAGE_TYPES.has(m.type)) {
        throw new Error(`Route ${r.path}: unknown message type "${m.type}"`);
      }
    }
  }

  return {
    http: { host, port },
    ports,
    routes,
  };
}
