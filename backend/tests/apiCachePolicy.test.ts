import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { noStoreApiResponses } from '../src/middleware/noStore.middleware.js';

/**
 * Chromium will reuse a 200 GET that carries an ETag even when the server sent
 * no Cache-Control. A dashboard list reloaded after a create was therefore
 * served from cache and the change looked unsaved until a hard refresh. The
 * API now states `no-store` by default.
 */
const servers: http.Server[] = [];

async function listen(app: express.Express): Promise<string> {
  const server = app.listen(0, '127.0.0.1');
  servers.push(server);
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const { port } = server.address() as { port: number };
  return `http://127.0.0.1:${port}`;
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise<void>((resolve) => s.close(() => resolve()))));
});

describe('API cache policy', () => {
  it('marks API responses no-store by default', async () => {
    const app = express();
    app.use('/api', noStoreApiResponses);
    app.get('/api/v1/flags', (_req, res) => { res.json({ success: true, data: [] }); });
    const base = await listen(app);

    const response = await fetch(`${base}/api/v1/flags`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('still lets a handler opt into caching deliberately', async () => {
    const app = express();
    app.use('/api', noStoreApiResponses);
    app.get('/api/v1/gift-card-catalog', (_req, res) => {
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.json({ success: true, data: [] });
    });
    const base = await listen(app);

    const response = await fetch(`${base}/api/v1/gift-card-catalog`);
    expect(response.headers.get('cache-control')).toBe('private, max-age=300');
  });

  it('is mounted before the v1 router in the application entrypoint', () => {
    const source = fs.readFileSync(path.resolve(__dirname, '../src/index.ts'), 'utf8');
    const policy = source.indexOf("app.use('/api', noStoreApiResponses)");
    const router = source.indexOf("app.use('/api/v1', router)");
    expect(policy).toBeGreaterThan(-1);
    expect(router).toBeGreaterThan(policy);
  });
});
