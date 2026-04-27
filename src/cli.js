#!/usr/bin/env node
// midibridge — REST → local MIDI bridge for macOS (and beyond).
//
// Usage:
//   midibridge --config /path/to/config.yaml
//   midibridge --config ./config.yaml --port 7900
//
// If --config is omitted, looks at:
//   1. $MIDIBRIDGE_CONFIG
//   2. ./config.yaml
//   3. ~/.midibridge/config.yaml

import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

import { startBridge } from './index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function parseArgs(argv) {
  const args = { config: null, port: null, host: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--config' || a === '-c') args.config = argv[++i];
    else if (a === '--port' || a === '-p') args.port = Number(argv[++i]);
    else if (a === '--host' || a === '-h') args.host = argv[++i];
    else if (a === '--help') {
      console.log(`midibridge — REST → MIDI bridge

Usage:
  midibridge --config /path/to/config.yaml [--port 7900] [--host 0.0.0.0]

If --config is omitted, midibridge looks at:
  $MIDIBRIDGE_CONFIG, ./config.yaml, ~/.midibridge/config.yaml

See: https://github.com/ktamas77/midibridge`);
      process.exit(0);
    } else if (a === '--version' || a === '-v') {
      console.log('midibridge 0.1.0');
      process.exit(0);
    }
  }
  return args;
}

function findConfigPath(cliPath) {
  if (cliPath) return resolve(cliPath);
  if (process.env.MIDIBRIDGE_CONFIG) return resolve(process.env.MIDIBRIDGE_CONFIG);
  const cwd = resolve(process.cwd(), 'config.yaml');
  if (existsSync(cwd)) return cwd;
  const home = join(homedir(), '.midibridge', 'config.yaml');
  if (existsSync(home)) return home;
  return null;
}

const args = parseArgs(process.argv);
const configPath = findConfigPath(args.config);

if (!configPath) {
  console.error('No config found. Pass --config <path> or place config.yaml in cwd or ~/.midibridge/');
  console.error(`See ${join(__dirname, '..', 'examples', 'config.example.yaml')} for a starting point.`);
  process.exit(2);
}

const overrides = {};
if (args.port !== null) overrides.port = args.port;
if (args.host !== null) overrides.host = args.host;

try {
  await startBridge(configPath, overrides);
} catch (err) {
  console.error('Failed to start midibridge:', err.message);
  process.exit(1);
}
