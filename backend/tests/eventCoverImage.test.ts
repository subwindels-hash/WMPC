import { describe, expect, it, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const mocks = vi.hoisted(() => ({ createEvent: vi.fn(), updateEvent: vi.fn() }));
vi.mock('../src/services/event.service.js', () => ({
  createEvent: mocks.createEvent,
  updateEvent: mocks.updateEvent,
}));

import { createEvent, updateEvent, uploadEventCoverImage } from '../src/controllers/event.controller.js';

/**
 * Event cover images.
 *
 * Root cause of the broken "Lagos Fashion Week Live" card: the seeded cover
 * hotlinked images.unsplash.com, the image optimizer could not fetch it
 * server-side (/_next/image → 500), and the API's z.string().url() rule made
 * a hotlink the only storable value. Covers now accept the platform's own
 * uploads, have a verified upload endpoint, and the seeded record points at
 * artwork shipped with the web app.
 */
const repoRoot = path.resolve(__dirname, '..', '..');
const LEGACY_URL = 'https://images.unsplash.com/photo-1509631179647-0177331693ae?w=800';
const LOCAL_COVER = '/images/demo-events/lagos-fashion-week-live.jpg';

function makeResponse() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
}

const user = { userId: 2 };
const baseEvent = { title: 'Lagos Fashion Week Live', startTime: '2099-11-12T16:00:00Z', endTime: '2099-11-12T19:00:00Z' };

async function run(handler: typeof createEvent, req: Record<string, unknown>) {
  const res = makeResponse();
  let forwarded: unknown;
  await handler(req as never, res as never, (error?: unknown) => { forwarded = error; });
  return { res, forwarded };
}

beforeEach(() => {
  mocks.createEvent.mockReset().mockImplementation(async (input) => ({ id: 1, ...input }));
  mocks.updateEvent.mockReset().mockImplementation(async (_id, _vendor, input) => ({ id: 1, ...input }));
});

describe('event cover — create/update validation', () => {
  it('accepts an uploaded cover path and stores it normalised', async () => {
    const { res, forwarded } = await run(createEvent, { user, body: { ...baseEvent, coverImageUrl: ' uploads/1700-abc.webp ' } });
    expect(forwarded).toBeUndefined();
    expect(res.statusCode).toBe(201);
    expect(mocks.createEvent).toHaveBeenCalledWith(expect.objectContaining({ coverImageUrl: '/uploads/1700-abc.webp', vendorId: 2 }));
  });

  it('still accepts absolute https cover URLs', async () => {
    await run(createEvent, { user, body: { ...baseEvent, coverImageUrl: 'https://cdn.example.com/cover.jpg' } });
    expect(mocks.createEvent).toHaveBeenCalledWith(expect.objectContaining({ coverImageUrl: 'https://cdn.example.com/cover.jpg' }));
  });

  it('rejects unsafe cover values before reaching the service', async () => {
    for (const coverImageUrl of ['javascript:alert(1)', 'data:image/svg+xml,<svg onload=alert(1)>', '/uploads/../.env']) {
      const { forwarded } = await run(createEvent, { user, body: { ...baseEvent, coverImageUrl } });
      expect(forwarded, coverImageUrl).toMatchObject({ name: 'ZodError' });
    }
    expect(mocks.createEvent).not.toHaveBeenCalled();
  });

  it('lets an edit remove the cover and leaves it untouched when omitted', async () => {
    await run(updateEvent, { user, params: { id: '1' }, body: { coverImageUrl: null } });
    expect(mocks.updateEvent).toHaveBeenLastCalledWith(1, 2, expect.objectContaining({ coverImageUrl: null }));
    await run(updateEvent, { user, params: { id: '1' }, body: { title: 'Renamed event' } });
    expect(mocks.updateEvent.mock.lastCall?.[2]).not.toHaveProperty('coverImageUrl');
  });
});

describe('event cover — upload endpoint', () => {
  it('returns the stored /uploads URL for a verified image', async () => {
    const { res, forwarded } = await run(uploadEventCoverImage, { user, file: { filename: '1700-abc.png' } });
    expect(forwarded).toBeUndefined();
    expect(res.statusCode).toBe(201);
    expect(res.body).toEqual({ success: true, data: { url: '/uploads/1700-abc.png', kind: 'image' } });
  });

  it('requires a file and an authenticated user', async () => {
    expect((await run(uploadEventCoverImage, { user })).forwarded).toMatchObject({ statusCode: 400, code: 'NO_FILE' });
    expect((await run(uploadEventCoverImage, { file: { filename: 'x.png' } })).forwarded).toMatchObject({ statusCode: 401 });
  });

  it('is wired behind authentication, the events:create permission and verified image upload', () => {
    const routes = fs.readFileSync(path.join(repoRoot, 'backend/src/routes/event.routes.ts'), 'utf8');
    expect(routes).toMatch(/router\.post\('\/media', authenticate, requirePermission\('events', 'create'\), verifiedImageUpload\('file'\), eventController\.uploadEventCoverImage\)/);
  });
});

describe('seeded "Lagos Fashion Week Live" cover', () => {
  it('seeds artwork shipped with the web app instead of a third-party hotlink', () => {
    const seed = fs.readFileSync(path.join(repoRoot, 'backend/prisma/seed.ts'), 'utf8');
    expect(seed).not.toContain('images.unsplash.com');
    expect(seed).toContain(`cover_image_url: '${LOCAL_COVER}'`);
    const asset = path.join(repoRoot, 'frontend/public', LOCAL_COVER);
    expect(fs.existsSync(asset)).toBe(true);
    const head = fs.readFileSync(asset).subarray(0, 3);
    expect([...head]).toEqual([0xff, 0xd8, 0xff]); // a real JPEG
  });

  it('repairs existing databases with a targeted, idempotent update', () => {
    const sql = fs.readFileSync(path.join(repoRoot, 'backend/prisma/migrations/20261029120000_event_cover_local_artwork/migration.sql'), 'utf8');
    expect(sql).toContain("set_config('app.platform_role', 'SUPER_ADMIN', true)");
    expect(sql).toContain(`SET "cover_image_url" = '${LOCAL_COVER}'`);
    expect(sql).toContain(`WHERE "slug" = 'lagos-fashion-week-live'`);
    expect(sql).toContain(`AND "cover_image_url" = '${LEGACY_URL}'`);
    expect(sql).not.toMatch(/DELETE FROM|DROP |TRUNCATE|ALTER TABLE/i);
  });
});
