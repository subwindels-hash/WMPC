import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Router } from 'express';

/**
 * Route reachability.
 *
 * Two controllers shipped complete — handler, service, tenant-context posture,
 * the lot — but no route ever referenced them, so neither was reachable over
 * HTTP:
 *
 *   - `notification.markAllRead`      → `markAllNotificationsRead` service
 *   - `productTypeEngine.getTypedProduct` → typed read incl. all 9 extensions
 *
 * Nothing failed: they compiled, they type-checked, and the services they call
 * were themselves exercised by other tests. They were simply unreachable.
 *
 * The sweep below is the general guard: every exported controller handler must
 * be referenced by some route file. That turns this defect class into a test
 * failure instead of something found by reading the code.
 */

process.env.DATABASE_URL ??= 'postgresql://user:pass@127.0.0.1:5432/unused';

const CONTROLLERS = path.resolve('src/controllers');
const ROUTES = path.resolve('src/routes');

/** Collect `path` strings registered on an Express router, with methods. */
function registered(router: Router): Array<{ method: string; path: string }> {
  const out: Array<{ method: string; path: string }> = [];
  for (const layer of (router as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }> }).stack) {
    if (!layer.route) continue;
    for (const method of Object.keys(layer.route.methods)) {
      out.push({ method: method.toUpperCase(), path: layer.route.path });
    }
  }
  return out;
}

describe('every exported controller handler is reachable through a route', () => {
  const routeSources = fs
    .readdirSync(ROUTES)
    .filter((f) => f.endsWith('.ts'))
    .map((f) => fs.readFileSync(path.join(ROUTES, f), 'utf8'))
    .join('\n');

  // Only EXPRESS HANDLERS are policed: an exported helper that happens to live
  // in a controller file (a masker, a formatter) is not routable by design, and
  // demanding a route for it would push people to delete useful utilities or
  // wire nonsense endpoints. A handler is identified by its signature — its
  // first parameter is an Express `Request`.
  const HANDLER_SIGNATURE = /^export\s+(?:async\s+)?function\s+([A-Za-z0-9_]+)\s*\(\s*(?:_?req|request)\s*:\s*Request\b/gm;
  // Every exported function name, used only to find what is NOT a handler.
  const EXPORTED_FUNCTION = /^export\s+(?:async\s+)?function\s+([A-Za-z0-9_]+)\s*\(/gm;
  const handlers: Array<{ file: string; fn: string }> = [];
  // Exported HELPERS are not handlers. `giftCardStore.controller.ts` exports
  // maskedPreview(code) and previewCodeMask(sample) — pure masking utilities
  // used by its own responses and by tests, with no (req, res) signature and
  // therefore nothing for a router to mount. Counting them as unreachable
  // endpoints made this guard fail on a file that has no missing route, which
  // trains people to ignore it. A handler is an exported function whose first
  // parameter is the request.
  const helperExports: string[] = [];
  for (const file of fs.readdirSync(CONTROLLERS).filter((f) => f.endsWith('.ts'))) {
    const src = fs.readFileSync(path.join(CONTROLLERS, file), 'utf8');
    // One rule, two buckets (both sides of this merge independently fixed the
    // same bug: exported masking helpers were being policed as unrouted
    // endpoints). `HANDLER_SIGNATURE` — a first parameter typed as an Express
    // `Request` — decides what is a handler; every other exported function in a
    // controller is a helper and is listed so the exemption census below can
    // fail loudly if the signature rule ever starts swallowing real handlers.
    const handlerNames = new Set<string>();
    for (const match of src.matchAll(HANDLER_SIGNATURE)) {
      handlers.push({ file, fn: match[1] });
      handlerNames.add(match[1]);
    }
    for (const match of src.matchAll(EXPORTED_FUNCTION)) {
      if (!handlerNames.has(match[1])) helperExports.push(`${file}::${match[1]}`);
    }
  }

  it('finds a non-trivial number of controller handlers to check', () => {
    // Guards the guard: a broken regex would make this suite vacuously pass.
    expect(handlers.length).toBeGreaterThan(500);
  });

  it('leaves no exported handler unreferenced by any route file', () => {
    const orphans = handlers
      .filter(({ fn }) => !new RegExp(`\\b${fn}\\b`).test(routeSources))
      .map(({ file, fn }) => `${file}::${fn}`);
    expect(orphans).toEqual([]);
  });

  it('classifies only the known masking helpers as non-handlers', () => {
    // Guards the guard: if the signature rule ever starts swallowing real
    // handlers, the exemption list grows and this fails loudly.
    expect(helperExports.sort()).toEqual([
      'giftCardStore.controller.ts::maskedPreview',
      'giftCardStore.controller.ts::previewCodeMask',
    ]);
  });
});

describe('the two previously unreachable endpoints are wired', () => {
  it('exposes POST /read-all for bulk notification read', async () => {
    const { notificationRoutes } = await import('../src/routes/notification.routes.js');
    const paths = registered(notificationRoutes);
    expect(paths).toContainEqual({ method: 'POST', path: '/read-all' });
    // The single-notification sibling must still work.
    expect(paths).toContainEqual({ method: 'PUT', path: '/:id/read' });
  });

  it('exposes GET /products/:productId for the typed-product read', async () => {
    const { productTypeEngineRoutes } = await import('../src/routes/productTypeEngine.routes.js');
    const paths = registered(productTypeEngineRoutes);
    expect(paths).toContainEqual({ method: 'GET', path: '/products/:productId' });
    // Siblings intact.
    expect(paths).toContainEqual({ method: 'GET', path: '/:type' });
    expect(paths).toContainEqual({ method: 'POST', path: '/:type/products' });
  });

  it('does not let GET /:type shadow the typed-product read', async () => {
    // `/:type` matches one segment, so it cannot swallow /products/:productId.
    // Asserted rather than assumed: if a future edit widens it to a wildcard,
    // the typed read would silently start resolving to the schema handler.
    const { productTypeEngineRoutes } = await import('../src/routes/productTypeEngine.routes.js');
    const stack = registered(productTypeEngineRoutes);
    const typed = stack.findIndex((r) => r.path === '/products/:productId');
    const schema = stack.findIndex((r) => r.path === '/:type' && r.method === 'GET');
    expect(typed).toBeGreaterThanOrEqual(0);
    expect(schema).toBeGreaterThanOrEqual(0);
    expect(typed).toBeLessThan(schema);
  });
});
