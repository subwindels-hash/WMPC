import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  IMAGE_REFERENCE_MAX_LENGTH,
  normalizeImageReference,
  optionalImageReferenceSchema,
  resolveImageReference,
} from '../src/utils/imageReference.js';

/**
 * Stored image references (event covers, vendor logos/covers, avatars).
 *
 * Covers used to be validated with z.string().url(), which rejects the
 * platform's own `/uploads/...` paths, so the only storable value was a
 * third-party hotlink — the root cause of the broken "Lagos Fashion Week
 * Live" cover. These rules accept platform paths and absolute URLs alike,
 * normalised, and refuse anything unsafe to render.
 */
describe('image references — normalisation', () => {
  it('keeps platform paths and absolute URLs, normalised', () => {
    expect(normalizeImageReference('/uploads/1700000000-abc.jpg')).toBe('/uploads/1700000000-abc.jpg');
    expect(normalizeImageReference('  /images/demo-events/lagos-fashion-week-live.jpg  ')).toBe('/images/demo-events/lagos-fashion-week-live.jpg');
    expect(normalizeImageReference('uploads/a.png')).toBe('/uploads/a.png');
    expect(normalizeImageReference('/uploads//a.png')).toBe('/uploads/a.png');
    expect(normalizeImageReference('/uploads/my photo.png')).toBe('/uploads/my%20photo.png');
    expect(normalizeImageReference('https://cdn.example.com/a b.jpg?w=800')).toBe('https://cdn.example.com/a%20b.jpg?w=800');
    expect(normalizeImageReference('//cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(normalizeImageReference('http://localhost:5000/uploads/a.jpg')).toBe('http://localhost:5000/uploads/a.jpg');
  });

  it('rejects missing, malformed and unsafe references', () => {
    const rejected: unknown[] = [
      undefined, null, 42, {}, '', '   ', 'null', 'abc.jpg',
      'javascript:alert(1)', 'data:image/png;base64,AAAA', 'file:///etc/passwd', 'ftp://files.example/a.jpg',
      '/api/v1/users', '/uploads/', '/uploads/../.env', '/uploads/%2e%2e/.env', '/uploads/%zz.png',
      '/\\evil.example/a.jpg', 'https://user:pass@cdn.example.com/a.jpg',
      'https://cdn.example.com/a.jpg\nX-Injected: 1',
      `/uploads/${'a'.repeat(IMAGE_REFERENCE_MAX_LENGTH)}`,
    ];
    for (const value of rejected) expect(normalizeImageReference(value), JSON.stringify(value)).toBeNull();
  });
});

describe('image references — server-side resolution', () => {
  const bases = {
    publicBaseUrl: 'http://api.example.test:5000',
    frontendBaseUrl: 'https://shop.example.test',
  };

  it('resolves relative uploads and static images against their serving origins', () => {
    expect(resolveImageReference('/uploads/a.webp', bases)).toBe('http://api.example.test:5000/uploads/a.webp');
    expect(resolveImageReference('uploads/a.webp', bases)).toBe('http://api.example.test:5000/uploads/a.webp');
    expect(resolveImageReference('/images/demo/a.png', bases)).toBe('https://shop.example.test/images/demo/a.png');
  });

  it('preserves normalized absolute URLs and rejects invalid paths or base URLs', () => {
    expect(resolveImageReference('https://cdn.example.test/product image.jpg', bases)).toBe('https://cdn.example.test/product%20image.jpg');
    expect(resolveImageReference('/uploads/../private.txt', bases)).toBeNull();
    expect(resolveImageReference('/uploads/a.webp', { ...bases, publicBaseUrl: 'javascript:alert(1)' })).toBeNull();
  });
});

describe('image references — request schema', () => {
  const schema = z.object({ coverImageUrl: optionalImageReferenceSchema });

  it('leaves an omitted field untouched and clears it with null or a blank string', () => {
    expect(schema.parse({})).toEqual({});
    expect(schema.parse({ coverImageUrl: null })).toEqual({ coverImageUrl: null });
    expect(schema.parse({ coverImageUrl: '' })).toEqual({ coverImageUrl: null });
    expect(schema.parse({ coverImageUrl: '   ' })).toEqual({ coverImageUrl: null });
    expect(schema.partial().parse({})).toEqual({});
  });

  it('accepts platform uploads the old z.string().url() rule rejected', () => {
    expect(z.string().url().safeParse('/uploads/a.webp').success).toBe(false);
    expect(schema.parse({ coverImageUrl: 'uploads/a.webp' })).toEqual({ coverImageUrl: '/uploads/a.webp' });
    expect(schema.parse({ coverImageUrl: 'https://cdn.example.com/a.jpg' })).toEqual({ coverImageUrl: 'https://cdn.example.com/a.jpg' });
  });

  it('rejects unsafe references with an actionable message', () => {
    for (const coverImageUrl of ['javascript:alert(1)', '/etc/passwd', 42]) {
      const result = schema.safeParse({ coverImageUrl });
      expect(result.success, String(coverImageUrl)).toBe(false);
    }
    const result = schema.safeParse({ coverImageUrl: 'javascript:alert(1)' });
    expect(result.error!.issues[0].message).toMatch(/uploaded image/);
  });
});
