import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { liveStreamThumbnail, productImageCandidates, withLiveStreamThumbnail } from '../src/utils/liveStreamThumbnail.js';

/**
 * Live vendor card thumbnails.
 *
 * Every storefront live section renders `stream.thumbnail_url`, but
 * live_streams has no such column and the API never returned one — real live
 * vendors always showed a placeholder (or a hotlinked stock photo that failed
 * to load). The API now derives it from the vendor's own imagery.
 */
const vendor = (profile: Record<string, unknown>) => ({ vendor: { vendor_profile: profile } });

describe('live stream thumbnail — derivation order', () => {
  it('prefers the vendor storefront cover', () => {
    expect(liveStreamThumbnail({
      ...vendor({ cover_image_url: '/uploads/cover.jpg', logo_url: '/uploads/logo.png' }),
      products: [{ product: { images: { images: ['/images/demo-products/dress.jpg'] } } }],
    })).toBe('/uploads/cover.jpg');
  });

  it('falls back to a featured product photo, then the vendor logo', () => {
    expect(liveStreamThumbnail({
      ...vendor({ cover_image_url: null, logo_url: '/uploads/logo.png' }),
      products: [{ product: { images: { images: ['/images/demo-products/dress.jpg'] } } }],
    })).toBe('/images/demo-products/dress.jpg');
    expect(liveStreamThumbnail({ ...vendor({ logo_url: 'uploads/logo.png' }), products: [] })).toBe('/uploads/logo.png');
  });

  it('returns null when the vendor has published no imagery (the client shows its placeholder)', () => {
    expect(liveStreamThumbnail({ ...vendor({ cover_image_url: null, logo_url: null }), products: [] })).toBeNull();
    expect(liveStreamThumbnail({})).toBeNull();
    expect(liveStreamThumbnail({ vendor: null, products: null })).toBeNull();
  });

  it('skips malformed or unsafe candidates instead of returning them', () => {
    expect(liveStreamThumbnail({
      ...vendor({ cover_image_url: 'javascript:alert(1)', logo_url: '/uploads/logo.png' }),
      products: [{ product: { images: ['', 'null', 'data:text/html,x'] } }],
    })).toBe('/uploads/logo.png');
  });
});

describe('live stream thumbnail — product image JSON shapes', () => {
  it('reads { images: [...] }, plain arrays and [{ url }] entries', () => {
    expect(productImageCandidates({ images: ['/a.jpg', '/b.jpg'] })).toEqual(['/a.jpg', '/b.jpg']);
    expect(productImageCandidates(['/a.jpg'])).toEqual(['/a.jpg']);
    expect(productImageCandidates([{ url: '/uploads/a.jpg' }])).toEqual(['/uploads/a.jpg']);
    expect(productImageCandidates(null)).toEqual([]);
    expect(productImageCandidates('not-json')).toEqual([]);
  });
});

describe('live stream thumbnail — API wiring', () => {
  it('adds thumbnail_url without dropping any field', () => {
    const stream = { id: 9, title: 'Live', ...vendor({ business_name: 'Ada Fashion Hub', logo_url: '/uploads/logo.png' }) };
    expect(withLiveStreamThumbnail(stream)).toEqual({ ...stream, thumbnail_url: '/uploads/logo.png' });
  });

  it('is applied to the public list and by-id reads, which select the vendor cover', () => {
    const service = fs.readFileSync(path.resolve(__dirname, '../src/services/livestream.service.ts'), 'utf8');
    expect(service).toContain('items: items.map(withLiveStreamThumbnail)');
    expect(service).toContain('return withLiveStreamThumbnail(stream);');
    const listStart = service.indexOf('export async function listStreams');
    const listEnd = service.indexOf('export async function', listStart + 1);
    expect(listStart).toBeGreaterThan(-1);
    const listBlock = service.slice(listStart, listEnd);
    expect(listBlock).toContain('cover_image_url: true');
    expect(listBlock).toContain('items.map(withLiveStreamThumbnail)');
  });
});
