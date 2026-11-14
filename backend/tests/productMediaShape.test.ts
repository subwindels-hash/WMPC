/**
 * Product detail media: the public `media` field stays image-only (every image
 * consumer depends on it), while vendor videos are exposed separately so the
 * gallery can show them. Documents and audio never enter the gallery.
 */
import { describe, expect, it } from 'vitest';
import { shapeProductMedia } from '../src/utils/productMedia.js';

describe('shapeProductMedia', () => {
  it('keeps images in `media` and moves vendor video rows to `videos`', () => {
    const shaped = shapeProductMedia({
      id: 1,
      media: [
        { id: 11, url: '/uploads/front.jpg', type: 'image', position: 0 },
        { id: 12, url: '/uploads/demo.mp4', type: 'video', position: 1 },
        { id: 13, url: '/uploads/manual.pdf', type: 'pdf', position: 2 },
        { id: 14, url: '/uploads/back.jpg', type: 'image', position: 3 },
      ],
      videos: [],
    }) as { media: Array<{ url: string }>; videos: Array<{ url: string }> };
    expect(shaped.media.map((m) => m.url)).toEqual(['/uploads/front.jpg', '/uploads/back.jpg']);
    expect(shaped.videos.map((v) => v.url)).toEqual(['/uploads/demo.mp4']);
  });

  it('merges dedicated ProductVideo rows and de-duplicates by URL', () => {
    const shaped = shapeProductMedia({
      media: [{ id: 12, url: 'https://cdn.example/a.mp4', type: 'video' }],
      videos: [
        { id: 3, url: 'https://cdn.example/a.mp4', thumbnail: 'https://cdn.example/a.jpg', duration_sec: 40 },
        { id: 4, url: 'https://cdn.example/b.mp4', thumbnail: null, duration_sec: null },
      ],
    }) as { videos: Array<{ url: string; duration_sec: number | null }> };
    expect(shaped.videos.map((v) => v.url)).toEqual(['https://cdn.example/a.mp4', 'https://cdn.example/b.mp4']);
    expect(shaped.videos[0].duration_sec).toBeNull();
  });

  it('returns empty collections for a product with no media', () => {
    const shaped = shapeProductMedia({ id: 2 }) as { media: unknown[]; videos: unknown[] };
    expect(shaped.media).toEqual([]);
    expect(shaped.videos).toEqual([]);
  });
});
