// HTTP server: built-in routes (/cc, /note, etc.) + user-defined routes from config.

import express from 'express';

const BUILT_IN_ROUTES = [
  { path: '/cc', type: 'cc', body: ['port', 'channel', 'cc', 'value'] },
  { path: '/note', type: 'note', body: ['port', 'channel', 'note', 'velocity', 'durationMs'] },
  { path: '/noteon', type: 'noteon', body: ['port', 'channel', 'note', 'velocity'] },
  { path: '/noteoff', type: 'noteoff', body: ['port', 'channel', 'note', 'velocity'] },
  { path: '/program', type: 'program', body: ['port', 'channel', 'program'] },
  { path: '/clock', type: 'clock', body: ['port'] },
  { path: '/start', type: 'start', body: ['port'] },
  { path: '/stop', type: 'stop', body: ['port'] },
  { path: '/continue', type: 'continue', body: ['port'] },
];

const PLACEHOLDER_RE = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g;

function interpolate(value, params) {
  if (typeof value !== 'string') return value;
  if (!PLACEHOLDER_RE.test(value)) return value;
  PLACEHOLDER_RE.lastIndex = 0;
  return value.replace(PLACEHOLDER_RE, (_, name) => {
    const v = params[name];
    return v === undefined || v === null ? '' : String(v);
  });
}

function interpolateMessage(template, params) {
  const out = { ...template };
  for (const k of Object.keys(out)) {
    const v = out[k];
    if (typeof v === 'string') {
      const interpolated = interpolate(v, params);
      // Auto-coerce to number if it parses cleanly (channels, CCs, etc. are numbers).
      const asNumber = Number(interpolated);
      out[k] = interpolated !== '' && !Number.isNaN(asNumber) ? asNumber : interpolated;
    }
  }
  return out;
}

export function buildServer({ midi, stats, config, logger }) {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Health
  app.get('/healthz', (_req, res) => res.json({ ok: true }));

  // Stats
  app.get('/stats', (_req, res) => {
    res.json({
      ...stats.snapshot(),
      ports: midi.listPorts(),
      systemOutputs: (function () {
        try {
          // Fresh enumeration so the menubar can list new system ports.
          // eslint-disable-next-line no-undef
          return globalThis._midibridgeSystemOutputs?.() ?? [];
        } catch {
          return [];
        }
      })(),
    });
  });

  // Listing of user routes (for the menubar UI / debugging)
  app.get('/routes', (_req, res) => {
    res.json({
      builtIn: BUILT_IN_ROUTES.map((r) => ({ path: r.path, body: r.body })),
      custom: config.routes.map((r) => ({
        path: r.path,
        description: r.description ?? null,
        messages: r.messages.length,
      })),
    });
  });

  // Built-in routes
  for (const route of BUILT_IN_ROUTES) {
    app.post(route.path, (req, res) => {
      stats.recordRequest();
      try {
        const { port, ...params } = req.body || {};
        midi.send(port, route.type, params);
        stats.recordMessage(route.type, port ?? midi.defaultPort);
        res.json({ ok: true });
      } catch (err) {
        stats.recordError(err.message);
        logger.warn(`POST ${route.path} failed: ${err.message}`);
        res.status(400).json({ ok: false, error: err.message });
      }
    });
  }

  // User-defined routes
  for (const route of config.routes) {
    app.post(route.path, (req, res) => {
      stats.recordRequest();
      const params = req.body ?? {};
      try {
        for (const messageTemplate of route.messages) {
          const msg = interpolateMessage(messageTemplate, params);
          midi.send(msg.port, msg.type, msg);
          stats.recordMessage(msg.type, msg.port ?? midi.defaultPort);
        }
        res.json({ ok: true });
      } catch (err) {
        stats.recordError(err.message);
        logger.warn(`POST ${route.path} failed: ${err.message}`);
        res.status(400).json({ ok: false, error: err.message });
      }
    });
  }

  return app;
}
