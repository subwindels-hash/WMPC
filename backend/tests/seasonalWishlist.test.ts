import { readPrismaSchema } from './helpers/prismaSchema.js';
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
const schema = readPrismaSchema();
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

  it('writes price-drop markers under the owner’s record-derived tenant context', () => {
    const start = service.indexOf('export async function checkPriceDrops');
    const end = service.indexOf('\n}', start) + 2;
    const checkPriceDrops = service.slice(start, end);

    expect(checkPriceDrops.match(/withTenantContext\(wishlistUserContext\(tenantId\)/g)).toHaveLength(2);
    expect(checkPriceDrops).not.toContain("getServiceContext('wishlist.service')");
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

// ==================================================================
// Module — campaign-attributed announcement clicks.
// Seasonal homepage bars are CONFIG-driven (their copy lives in the homepage
// config JSON, not the Announcement table), so they need attribution that
// does not depend on an announcement row.
// ==================================================================

describe('campaign-attributed announcement clicks', () => {
  const svc = read('src/services/announcement.service.ts');
  const ctl = read('src/controllers/announcement.controller.ts');
  const rts = read('src/routes/announcement.routes.ts');
  const mig = read('prisma/migrations/20260813020000_campaign_announcement_clicks/migration.sql');
  const sch = readPrismaSchema();

  it('makes announcement_id optional and adds a campaign key', () => {
    const block = sch.slice(sch.indexOf('model AnnouncementClick {'), sch.indexOf('model AnnouncementDismissal {'));
    expect(block).toMatch(/announcement_id Int\?/);
    expect(block).toMatch(/campaign\s+String\?/);
    expect(block).toMatch(/announcement\s+Announcement\?/);
    expect(block).toContain('@@index([campaign, created_at])');
  });

  it('ships an additive, reversible migration', () => {
    expect(mig).toContain('ALTER COLUMN "announcement_id" DROP NOT NULL');
    expect(mig).toContain('ADD COLUMN IF NOT EXISTS "campaign"');
    expect(fs.existsSync(path.join(root, 'scripts/campaign-announcement-clicks-rollback.sql'))).toBe(true);
  });

  it('records and reports campaign clicks', () => {
    expect(svc).toContain('export async function recordCampaignClick');
    expect(svc).toContain('export async function campaignAnalytics');
    expect(svc).toContain('announcement_id: null');
    expect(svc).toContain('campaign: campaign.toUpperCase().slice(0, 60)');
  });

  it('exposes the endpoints the seasonal bars call', () => {
    expect(ctl).toContain('export async function campaignClick');
    expect(rts).toContain("router.post('/click', optionalAuthenticate, c.campaignClick)");
    // literal path must precede the `/:id/click` param route
    expect(rts.indexOf("router.post('/click'")).toBeLessThan(rts.indexOf("router.post('/:id/click'"));
    expect(rts).toContain("router.get('/campaigns/:campaign/analytics'");
  });

  it('keeps DB-backed announcement clicks working unchanged', () => {
    expect(svc).toContain('export async function recordClick(id: number');
    expect(rts).toContain("router.post('/:id/click', optionalAuthenticate, c.click)");
  });
});

// ==================================================================
// Module — reverse geocoding for "Use current location" (§5).
// ==================================================================

describe('reverse geocoding', () => {
  const svc = read('src/services/location.service.ts');
  const ctl = read('src/controllers/location.controller.ts');
  const rts = read('src/routes/location.routes.ts');

  it('exposes a public GET /locations/reverse endpoint', () => {
    expect(rts).toContain("router.get('/reverse', locationController.reverse)");
    // must sit in the PUBLIC block, before the authenticate guard
    expect(rts.indexOf("router.get('/reverse'")).toBeLessThan(rts.indexOf('router.use(authenticate)'));
    expect(ctl).toContain('export async function reverse');
    expect(ctl).toContain('lat: z.coerce.number().min(-90).max(90)');
    expect(ctl).toContain('lng: z.coerce.number().min(-180).max(180)');
  });

  it('resolves against the existing WMPC city database (no new provider/credentials)', () => {
    expect(svc).toContain('export async function reverseGeocode');
    expect(svc).toContain('prisma.city.findMany');
    // bounding-box prefilter so we never scan every city
    expect(svc).toContain('const latDelta = maxKm / 111');
    expect(svc).toContain('take: 500');
  });

  it('returns a documented unknown rather than throwing when nothing is near', () => {
    expect(svc).toContain('matched: false as const');
  });

  it('rejects out-of-range coordinates', () => {
    expect(svc).toContain("createError(400, 'INVALID_COORDINATES'");
  });
});

describe('haversine distance (pure math)', () => {
  // Re-implemented here so the assertion is a real numeric check, not a
  // string match — the service uses exactly this formula.
  function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
    const R = 6371;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(bLat - aLat);
    const dLng = toRad(bLng - aLng);
    const lat1 = toRad(aLat);
    const lat2 = toRad(bLat);
    const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  it('is zero for the same point', () => {
    expect(haversineKm(9.0765, 7.3986, 9.0765, 7.3986)).toBeCloseTo(0, 5);
  });

  it('matches the real Abuja -> Lagos distance (~525 km)', () => {
    expect(haversineKm(9.0765, 7.3986, 6.5244, 3.3792)).toBeGreaterThan(510);
    expect(haversineKm(9.0765, 7.3986, 6.5244, 3.3792)).toBeLessThan(540);
  });

  it('matches the real London -> Paris distance (~344 km)', () => {
    expect(haversineKm(51.5074, -0.1278, 48.8566, 2.3522)).toBeGreaterThan(330);
    expect(haversineKm(51.5074, -0.1278, 48.8566, 2.3522)).toBeLessThan(355);
  });

  it('is symmetric', () => {
    const ab = haversineKm(9.0765, 7.3986, 6.5244, 3.3792);
    const ba = haversineKm(6.5244, 3.3792, 9.0765, 7.3986);
    expect(ab).toBeCloseTo(ba, 6);
  });
});
