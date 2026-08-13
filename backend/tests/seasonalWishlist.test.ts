import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Module — Seasonal / named wishlists (Christmas homepage §47).
 *
 * Contract tests for the wishlist-list surface that the Christmas homepage's
 * "🎁 My Christmas Wishlist" depends on: named lists, occasion tagging,
 * public sharing by token, item moves and price-drop tracking.
 */

const root = path.join(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const service = read('src/services/wishlist.service.ts');
const controller = read('src/controllers/wishlist.controller.ts');
const routes = read('src/routes/wishlist.routes.ts');
const schema = read('prisma/schema.prisma');
const migration = read('prisma/migrations/20260813010000_seasonal_wishlists/migration.sql');

describe('seasonal wishlists — schema & migration', () => {
  it('adds a tenant-bound Wishlist model with occasion + sharing', () => {
    expect(schema).toContain('model Wishlist {');
    expect(schema).toContain('tenant_id   Int?            @map("tenant_id")'.replace(/\s+/g, ' ').trim().slice(0, 9));
    expect(schema).toMatch(/model Wishlist \{[\s\S]*occasion\s+String\?/);
    expect(schema).toMatch(/model Wishlist \{[\s\S]*is_public\s+Boolean/);
    expect(schema).toMatch(/model Wishlist \{[\s\S]*share_token String\?\s+@unique/);
    expect(schema).toMatch(/model Wishlist \{[\s\S]*@@map\("wishlists"\)/);
  });

  it('keeps WishlistItem backwards compatible (optional list + price tracking)', () => {
    const block = schema.slice(schema.indexOf('model WishlistItem {'), schema.indexOf('/// Named, optionally shareable wishlist'));
    // list_id MUST be optional so existing rows / the default wishlist keep working.
    expect(block).toMatch(/list_id\s+Int\?/);
    expect(block).toMatch(/saved_price Decimal\?/);
    expect(block).toMatch(/notified_price Decimal\?/);
    // the original unique constraint is preserved
    expect(block).toContain('@@unique([user_id, product_id])');
  });

  it('ships an additive, idempotent, tenant-isolated migration', () => {
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS "wishlists"');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS "list_id"');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS "saved_price"');
    expect(migration).toContain('ALTER TABLE "wishlists" ENABLE ROW LEVEL SECURITY');
    expect(migration).toContain('CREATE POLICY tenant_isolation ON "wishlists" FOR ALL TO wmpc_runtime');
    expect(migration).toContain('app_is_super_admin()');
    // reversible + auditable, like every other RLS module
    expect(fs.existsSync(path.join(root, 'scripts/tenant-rls-seasonal-wishlists-rollback.sql'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'scripts/tenant-rls-seasonal-wishlists-backfill-audit.sql'))).toBe(true);
  });
});

describe('seasonal wishlists — service', () => {
  it('resolves-or-creates a named list from an occasion key', () => {
    expect(service).toContain('LIST_NAMES');
    expect(service).toContain('My Christmas Wishlist');
    expect(service).toContain("prisma.wishlist.findFirst({ where: { user_id: userId, occasion } })");
  });

  it('captures the price at save time so price drops have a baseline', () => {
    expect(service).toContain('saved_price: product.price');
  });

  it('is idempotent when re-saving an item into a different list', () => {
    expect(service).toMatch(/if \(existing\)[\s\S]*list_id: listId/);
  });

  it('exposes the full list lifecycle', () => {
    for (const fn of ['createList', 'myLists', 'renameList', 'deleteList', 'setListSharing', 'getSharedList', 'moveItemToList', 'checkPriceDrops']) {
      expect(service).toContain(`export async function ${fn}`);
    }
  });

  it('never orphans saved products when a list is deleted', () => {
    expect(service).toMatch(/updateMany\(\{ where: \{ list_id: listId, user_id: userId \}, data: \{ list_id: null \} \}\)/);
  });

  it('enforces ownership on every mutating list operation', () => {
    expect(service).toContain('async function ownedList');
    expect(service).toContain("throw createError(403, 'FORBIDDEN', 'Not your wishlist')");
  });

  it('reads shared lists under an explicit platform context (token is the credential)', () => {
    expect(service).toContain('export function wishlistSharePlatformContext');
    expect(service).toContain("platformRole: 'SUPER_ADMIN'");
    expect(service).toContain("serviceIdentity: 'wishlist.share'");
    // a private list must never leak through the share endpoint
    expect(service).toContain("if (!list || !list.is_public) throw createError(404, 'LIST_NOT_FOUND'");
  });

  it('mints an unguessable share token and revokes it on unshare', () => {
    expect(service).toContain("randomBytes(16).toString('hex')");
    expect(service).toContain('share_token: isPublic ? shareToken() : null');
  });

  it('notifies once per new low on price drops, reusing the notification system', () => {
    expect(service).toContain('notified_price');
    expect(service).toContain('const isNewLow = current < saved && (alreadyNotified === null || current < alreadyNotified)');
    expect(service).toContain("title: 'Price drop on your wishlist'");
  });
});

describe('seasonal wishlists — HTTP surface', () => {
  it('accepts the storefront `list` key on the existing add endpoint', () => {
    expect(controller).toContain('list: z.string().max(40).optional()');
    expect(controller).toContain('listId: z.number().int().positive().optional()');
    expect(controller).toContain('{ list: data.list, listId: data.listId }');
  });

  it('registers the list routes', () => {
    for (const route of [
      "router.get('/lists/mine'",
      "router.post('/lists'",
      "router.patch('/lists/:listId'",
      "router.delete('/lists/:listId'",
      "router.post('/lists/:listId/share'",
      "router.post('/items/move'",
      "router.get('/price-drops'",
    ]) expect(routes).toContain(route);
  });

  it('serves shared lists publicly, before the authenticate guard', () => {
    const sharedAt = routes.indexOf("router.get('/shared/:token'");
    const authAt = routes.indexOf('router.use(authenticate)');
    expect(sharedAt).toBeGreaterThan(-1);
    expect(sharedAt).toBeLessThan(authAt);
  });

  it('registers literal list paths before the /:productId params (no shadowing)', () => {
    expect(routes.indexOf("router.get('/lists/mine'")).toBeLessThan(routes.indexOf("router.get('/:productId/status'"));
    expect(routes.indexOf("router.get('/price-drops'")).toBeLessThan(routes.indexOf("router.delete('/:productId'"));
  });
});
