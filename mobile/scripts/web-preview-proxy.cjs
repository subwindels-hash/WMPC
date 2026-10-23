#!/usr/bin/env node
/**
 * WMPC — mobile web preview proxy (development only).
 *
 * The Expo/Metro web bundle uses same-origin API paths (`/api/v1`,
 * `/socket.io`, `/uploads`) because `src/constants/config.ts` deliberately
 * resolves to `/api/v1` on web — a hard-coded `http://localhost:5000` would
 * make the visitor's browser call their own machine.
 *
 * Metro does not proxy those paths, so running `expo start --web` alone gives
 * an app that loads but cannot reach the API. This proxy sits in front of
 * Metro exactly the way `next.config.mjs` sits in front of the web app:
 *
 *   browser ──▶ :8081 (this proxy) ──▶ :5000  WMPC API  (/api/v1, /socket.io, …)
 *                                  └──▶ :8082  Metro dev server (everything else)
 *
 * Result: one origin for the browser, no CORS, no localhost references in
 * client code, and WebSocket upgrades (socket.io + Metro hot reload) pass
 * through untouched.
 *
 * Usage:
 *   node scripts/web-preview-proxy.cjs [--port 8081] [--metro 8082] [--api 5000]
 */
'use strict';

const http = require('node:http');
const net = require('node:net');

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? Number(process.argv[index + 1]) : fallback;
}

const LISTEN_PORT = arg('port', Number(process.env.WEB_PREVIEW_PORT) || 8081);
const METRO_PORT = arg('metro', Number(process.env.METRO_PORT) || 8082);
const API_PORT = arg('api', Number(process.env.WMPC_API_PORT) || 5000);
const BIND_HOST = process.env.WEB_PREVIEW_HOST || '0.0.0.0';

/** Paths that belong to the WMPC backend rather than to Metro. */
const API_PREFIXES = ['/api/', '/socket.io', '/uploads/', '/health'];

function isApiPath(pathname) {
  return API_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix));
}

function targetPortFor(pathname) {
  return isApiPath(pathname) ? API_PORT : METRO_PORT;
}

const server = http.createServer((req, res) => {
  const url = req.url || '/';
  const pathname = url.split('?')[0];
  const port = targetPortFor(pathname);

  const upstream = http.request(
    {
      host: '127.0.0.1',
      port,
      method: req.method,
      path: url,
      // Pass the original headers through so Metro's host checks and the API's
      // X-Tenant-ID / Authorization handling see exactly what the browser sent.
      headers: { ...req.headers, host: `127.0.0.1:${port}` },
    },
    (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
      upstreamRes.pipe(res);
    },
  );

  upstream.on('error', (error) => {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        success: false,
        error: {
          code: 'UPSTREAM_UNAVAILABLE',
          message: `port ${port} is not responding (${error.code || error.message})`,
        },
      }),
    );
  });

  req.pipe(upstream);
});

// WebSocket upgrades: socket.io goes to the API, everything else (Metro HMR) to
// Metro. Without this the app loads but never receives realtime events.
server.on('upgrade', (req, socket, head) => {
  const pathname = (req.url || '/').split('?')[0];
  const port = targetPortFor(pathname);

  const upstream = net.connect(port, '127.0.0.1', () => {
    const headers = Object.entries(req.headers)
      .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`)
      .join('\r\n');
    upstream.write(`${req.method} ${req.url} HTTP/1.1\r\n${headers}\r\n\r\n`);
    if (head && head.length) upstream.write(head);
    upstream.pipe(socket);
    socket.pipe(upstream);
  });

  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
});

server.listen(LISTEN_PORT, BIND_HOST, () => {
  console.log(
    `[web-preview] http://${BIND_HOST}:${LISTEN_PORT} → API :${API_PORT} (/api/v1, /socket.io, /uploads, /health), Metro :${METRO_PORT} (everything else)`,
  );
});
