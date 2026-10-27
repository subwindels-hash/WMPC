import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listLive: vi.fn().mockResolvedValue([]),
  listAll: vi.fn().mockResolvedValue([]),
  preview: vi.fn().mockResolvedValue([]),
  create: vi.fn().mockResolvedValue({ id: 1 }),
  update: vi.fn().mockResolvedValue({ id: 1 }),
  archive: vi.fn().mockResolvedValue({ id: 1 }),
  reorder: vi.fn().mockResolvedValue([]),
}));

vi.mock('../src/services/promoShoppingCarousel.service.js', () => ({
  PROMO_CAROUSEL_MAX_CARDS: 12,
  listLivePromoCards: mocks.listLive,
  listPromoCards: mocks.listAll,
  previewPromoCards: mocks.preview,
  createPromoCard: mocks.create,
  updatePromoCard: mocks.update,
  archivePromoCard: mocks.archive,
  reorderPromoCards: mocks.reorder,
}));

import * as controller from '../src/controllers/promoShoppingCarousel.controller.js';

function makeResponse() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
}

async function run(handler: (req: never, res: never, next: never) => Promise<void>, req: Record<string, unknown>) {
  const res = makeResponse();
  let forwarded: any;
  await handler(req as never, res as never, ((error?: unknown) => { forwarded = error; }) as never);
  return { res, forwarded };
}

const validBody = {
  title: 'Seasonal Offers',
  eyebrow: 'Festive season',
  imageUrl: '/images/promotions/carousel-seasonal.jpg',
  targetUrl: '/products?deals=1',
  backgroundColor: '#fde8c8',
  startAt: '2026-11-01T00:00:00.000Z',
  endAt: '2026-11-30T00:00:00.000Z',
  isActive: true,
};

describe('promotional carousel controller — validation before persistence', () => {
  it('rejects a card with no headline or destination before the service is called', async () => {
    for (const bad of [{ ...validBody, title: '' }, { ...validBody, targetUrl: '' }, { ...validBody, imageUrl: undefined }]) {
      mocks.create.mockClear();
      const { forwarded } = await run(controller.createCard as never, { body: bad, user: { userId: 7 } });
      expect(forwarded, JSON.stringify(bad)).toMatchObject({ name: 'ZodError' });
      expect(mocks.create).not.toHaveBeenCalled();
    }
  });

  it('rejects an invalid schedule date and an impossible display order', async () => {
    for (const bad of [{ ...validBody, startAt: 'tomorrow' }, { ...validBody, displayOrder: -1 }, { ...validBody, displayOrder: 1.5 }]) {
      const { forwarded } = await run(controller.createCard as never, { body: bad, user: { userId: 7 } });
      expect(forwarded).toMatchObject({ name: 'ZodError' });
    }
  });

  it('passes a valid card through with the authenticated actor', async () => {
    mocks.create.mockClear();
    const { forwarded } = await run(controller.createCard as never, { body: validBody, user: { userId: 7 } });
    expect(forwarded).toBeUndefined();
    expect(mocks.create).toHaveBeenCalledWith(7, expect.objectContaining({ title: 'Seasonal Offers', targetUrl: '/products?deals=1' }));
  });

  it('requires authentication for every admin write', async () => {
    const { forwarded } = await run(controller.createCard as never, { body: validBody });
    expect(forwarded).toMatchObject({ statusCode: 401 });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('rejects non-numeric ids on update and delete', async () => {
    for (const id of ['abc', '0', '1.5']) {
      expect((await run(controller.updateCard as never, { params: { id }, body: {}, user: { userId: 7 } })).forwarded)
        .toMatchObject({ name: 'ZodError' });
      expect((await run(controller.removeCard as never, { params: { id }, user: { userId: 7 } })).forwarded)
        .toMatchObject({ name: 'ZodError' });
    }
  });

  // Duplicate / unknown ids are rejected by the service (normalizeCarouselOrder)
  // because only the service can tell whether an id belongs to this placement;
  // the controller's job is the payload shape.
  it('rejects a reorder payload with no ids', async () => {
    for (const bad of [{ order: [] }, {}, { order: '1,2' }]) {
      const { forwarded } = await run(controller.reorderCards as never, { body: bad, user: { userId: 7 } });
      expect(forwarded).toMatchObject({ name: 'ZodError' });
    }
    expect(mocks.reorder).not.toHaveBeenCalled();
  });

  it('clamps the public rail to the carousel maximum', async () => {
    mocks.listLive.mockClear();
    await run(controller.listCards as never, { query: { limit: '500' } });
    expect(mocks.listLive).toHaveBeenCalledWith(12);
    mocks.listLive.mockClear();
    await run(controller.listCards as never, { query: {} });
    expect(mocks.listLive).toHaveBeenCalledWith(12);
    mocks.listLive.mockClear();
    await run(controller.listCards as never, { query: { limit: '3' } });
    expect(mocks.listLive).toHaveBeenCalledWith(3);
  });
});

describe('promotional carousel controller — artwork upload', () => {
  it('rejects a file that is not an accepted image type', async () => {
    const { forwarded } = await run(controller.uploadCardImage as never, {
      user: { userId: 7 },
      file: { filename: 'x.pdf', mimetype: 'application/pdf', size: 10 },
    });
    expect(forwarded).toMatchObject({ statusCode: 400 });
  });

  it('rejects a request with no file', async () => {
    const { forwarded } = await run(controller.uploadCardImage as never, { user: { userId: 7 } });
    expect(forwarded).toMatchObject({ statusCode: 400 });
  });

  it('returns a /uploads URL built from the generated filename', async () => {
    const { res, forwarded } = await run(controller.uploadCardImage as never, {
      user: { userId: 7 },
      file: { filename: '1730000000-abc.webp', mimetype: 'image/webp', size: 2048 },
    });
    expect(forwarded).toBeUndefined();
    expect(res.statusCode).toBe(201);
    expect(res.body).toMatchObject({ data: { url: '/uploads/1730000000-abc.webp', kind: 'image', contentType: 'image/webp' } });
  });
});
