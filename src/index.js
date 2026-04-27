// Public entry point.

import { loadConfig } from './config.js';
import { MidiManager } from './midi.js';
import { Stats } from './stats.js';
import { buildServer } from './server.js';

const logger = {
  log: (...a) => console.log('[midibridge]', ...a),
  warn: (...a) => console.warn('[midibridge]', ...a),
  error: (...a) => console.error('[midibridge]', ...a),
};

export async function startBridge(configPath, overrides = {}) {
  const config = loadConfig(configPath);
  if (overrides.host) config.http.host = overrides.host;
  if (overrides.port) config.http.port = overrides.port;

  const midi = new MidiManager();
  for (const portSpec of config.ports) {
    try {
      midi.openPort(portSpec);
      logger.log(`Opened MIDI port "${portSpec.name}" (virtual=${portSpec.virtual})`);
    } catch (err) {
      logger.error(`Failed to open MIDI port "${portSpec.name}": ${err.message}`);
      throw err;
    }
  }

  // Expose live system output enumeration to the server's /stats endpoint.
  // Keeps server.js free of native deps.
  globalThis._midibridgeSystemOutputs = () => MidiManager.availableSystemOutputs();

  const stats = new Stats();
  const app = buildServer({ midi, stats, config, logger });

  return new Promise((resolve, reject) => {
    const server = app.listen(config.http.port, config.http.host, () => {
      logger.log(`Listening on http://${config.http.host}:${config.http.port}`);
      logger.log(`Loaded ${config.routes.length} custom route(s) and ${midi.listPorts().length} MIDI port(s)`);
      resolve({ server, midi, stats, config });
    });
    server.on('error', reject);

    const shutdown = (signal) => {
      logger.log(`Received ${signal}, shutting down…`);
      server.close(() => {
        midi.closeAll();
        process.exit(0);
      });
      // Belt-and-braces — close MIDI immediately and force exit if HTTP hangs.
      setTimeout(() => {
        midi.closeAll();
        process.exit(0);
      }, 2000).unref();
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  });
}
