import { describe, expect, it } from 'vitest';
import { canOptimizeImageSrc, IMAGE_FALLBACKS, nameInitials, normalizeImageSrc } from '@/lib/imageUrl';

// ============================================================
// Render-side image source normalisation (mirrors the backend rules).
// ============================================================
describe('normalizeImageSrc', () => {
  it('keeps valid platform paths, absolute URLs and in-browser URIs', () => {
    expect(normalizeImageSrc('/uploads/a.jpg')).toBe('/uploads/a.jpg');
    expect(normalizeImageSrc('  /images/demo-events/lagos-fashion-week-live.jpg ')).toBe('/images/demo-events/lagos-fashion-week-live.jpg');
    expect(normalizeImageSrc('uploads/a.jpg')).toBe('/uploads/a.jpg');
    expect(normalizeImageSrc('/uploads/my photo.jpg')).toBe('/uploads/my%20photo.jpg');
    expect(normalizeImageSrc('//cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(normalizeImageSrc('https://cdn.example.com/a.jpg?w=800')).toBe('https://cdn.example.com/a.jpg?w=800');
    expect(normalizeImageSrc('blob:http://localhost/abc')).toBe('blob:http://localhost/abc');
    expect(normalizeImageSrc('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
  });

  it('turns missing, junk and unsafe values into null (a deliberate fallback)', () => {
    for (const value of [undefined, null, 0, {}, '', '  ', 'null', 'undefined', 'N/A', 'cover.jpg',
      'javascript:alert(1)', 'data:text/html,<script>', 'file:///etc/passwd', '/\\evil.example/a.jpg',
      'https://user:pw@cdn.example.com/a.jpg', 'https://cdn.example.com/a.jpg\nX-Injected: 1']) {
      expect(normalizeImageSrc(value), JSON.stringify(value)).toBeNull();
    }
  });

  it('trims surrounding whitespace, including stray newlines from pasted values', () => {
    expect(normalizeImageSrc('\n https://cdn.example.com/a.jpg \n')).toBe('https://cdn.example.com/a.jpg');
  });
});

describe('canOptimizeImageSrc (mirrors next.config.mjs images.remotePatterns)', () => {
  it('allows local raster paths, https anywhere and http only on localhost', () => {
    expect(canOptimizeImageSrc('/uploads/a.jpg')).toBe(true);
    expect(canOptimizeImageSrc('https://cdn.example.com/a.jpg')).toBe(true);
    expect(canOptimizeImageSrc('http://localhost:5000/uploads/a.jpg')).toBe(true);
  });

  it('refuses sources next/image would throw on or cannot optimise', () => {
    expect(canOptimizeImageSrc('http://cdn.example.com/a.jpg')).toBe(false);
    expect(canOptimizeImageSrc(IMAGE_FALLBACKS.eventCover)).toBe(false); // SVG
    expect(canOptimizeImageSrc('data:image/png;base64,AAAA')).toBe(false);
    expect(canOptimizeImageSrc('blob:http://localhost/abc')).toBe(false);
  });
});

describe('nameInitials', () => {
  it('derives up to two initials with a default', () => {
    expect(nameInitials('Ada Fashion Hub')).toBe('AF');
    expect(nameInitials('naija bites')).toBe('NB');
    expect(nameInitials('  Glow  ')).toBe('G');
    expect(nameInitials('')).toBe('W');
    expect(nameInitials(null, 'V')).toBe('V');
  });
});

describe('IMAGE_FALLBACKS', () => {
  it('points only at local /public assets, never a third-party host', () => {
    for (const src of Object.values(IMAGE_FALLBACKS)) expect(src.startsWith('/images/')).toBe(true);
  });
});
