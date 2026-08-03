// ============================================================
// WMPC — Sandbox Stub Engine Server (development/CI fallback ONLY)
//
// In sandboxes where binaries.prisma.sh is unreachable, the
// prisma client generator still needs to "download" the native
// query-engine binary. This server satisfies the generator's
// HTTP requests with a tiny placeholder payload so that
// `scripts/generate-client.mjs` can complete and TypeScript can
// compile. It is NEVER used at runtime on a real machine — there
// `npm install` downloads the genuine engines from Prisma's CDN.
//
// Usage:
//   node scripts/stub-engine-server.mjs <port> &
//   PRISMA_ENGINES_MIRROR=http://127.0.0.1:<port> node scripts/generate-client.mjs
// ============================================================

import http from 'node:http';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const port = Number(process.argv[2] || 5555);

const stub = Buffer.from('WMPC sandbox stub engine — real engines are downloaded by npm install on developer machines.');
const gz = zlib.gzipSync(stub);
// Prisma .sha256 files contain TWO lines: sha256 of the zipped archive, then sha256 of the unzipped payload
const shaZipped = crypto.createHash('sha256').update(gz).digest('hex');
const shaUnzipped = crypto.createHash('sha256').update(stub).digest('hex');

const server = http.createServer((req, res) => {
  const url = req.url || '/';
  console.log(`[stub-engine] ${req.method} ${url}`);
  res.setHeader('content-type', 'application/octet-stream');
  if (url.endsWith('.gz.sha256')) {
    res.end(`${shaZipped}\n`);
  } else if (url.endsWith('.sha256')) {
    res.end(`${shaUnzipped}\n`);
  } else if (url.endsWith('.sig')) {
    res.end('stub-signature\n');
  } else {
    res.end(gz);
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`🧪 Stub engine server listening on http://127.0.0.1:${port} (sha256=${shaUnzipped.slice(0, 16)}…)`);
});
