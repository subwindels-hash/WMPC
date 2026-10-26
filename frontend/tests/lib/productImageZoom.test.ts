import { describe, expect, it } from 'vitest';
import {
  MAX_ZOOM_CEILING,
  ZERO_OFFSET,
  centreRelative,
  clampOffset,
  containedSize,
  describeZoom,
  hoverScale,
  hoverTransformOrigin,
  maxOffset,
  offsetAtPoint,
  pinchDistance,
  pinchScale,
  resolveZoomLimits,
  swipeDirection,
  toProductMedia,
  zoomStep,
  type ZoomLimits,
} from '@/lib/productImageZoom';

// The geometry behind hover-to-zoom and the full-size viewer.
//
// What is pinned here is the *contract*, not a particular picture: aspect ratio
// is preserved for portrait, landscape and square sources; magnification is
// capped where the source's real detail ends (a small upload is reported
// honestly rather than blurred up); the point under the cursor stays under the
// cursor while zooming; and dragging can never pull the image out of its frame.

/** A box the gallery frame could plausibly be. */
const FRAME = { width: 400, height: 400 };

function limitsFor(natural: { width: number; height: number }, box = FRAME, devicePixelRatio = 1): ZoomLimits {
  return resolveZoomLimits({ natural, box, devicePixelRatio });
}

describe('toProductMedia — one extractor for every detail surface', () => {
  it('returns nothing for a product with no media', () => {
    expect(toProductMedia(null)).toEqual([]);
    expect(toProductMedia(undefined)).toEqual([]);
    expect(toProductMedia({})).toEqual([]);
    expect(toProductMedia([])).toEqual([]);
  });

  it('accepts a bare URL and an array of URLs', () => {
    expect(toProductMedia('/images/dress.jpg')).toEqual([{ kind: 'image', src: '/images/dress.jpg' }]);
    expect(toProductMedia(['/images/a.jpg', '/images/b.jpg'])).toEqual([
      { kind: 'image', src: '/images/a.jpg' },
      { kind: 'image', src: '/images/b.jpg' },
    ]);
  });

  it('keeps the { images, videos } envelope apart, photos first', () => {
    expect(toProductMedia({ images: ['/images/a.jpg'], videos: ['/uploads/clip.mp4'] })).toEqual([
      { kind: 'image', src: '/images/a.jpg' },
      { kind: 'video', src: '/uploads/clip.mp4' },
    ]);
  });

  it('reads url, secure_url, src and image_url, and honours an explicit video type', () => {
    expect(toProductMedia([{ url: '/a.jpg' }, { secure_url: '/b.jpg' }, { src: '/c.jpg' }, { image_url: '/d.jpg' }])).toEqual([
      { kind: 'image', src: '/a.jpg' },
      { kind: 'image', src: '/b.jpg' },
      { kind: 'image', src: '/c.jpg' },
      { kind: 'image', src: '/d.jpg' },
    ]);
    expect(toProductMedia([{ type: 'video', url: '/clip.mp4' }, { url: '/a.jpg' }])).toEqual([
      { kind: 'image', src: '/a.jpg' },
      { kind: 'video', src: '/clip.mp4' },
    ]);
  });

  it('trims, drops blanks and de-duplicates', () => {
    expect(toProductMedia(['  /a.jpg  ', '', '   ', '/a.jpg', '/b.jpg'])).toEqual([
      { kind: 'image', src: '/a.jpg' },
      { kind: 'image', src: '/b.jpg' },
    ]);
  });
});

describe('containedSize — natural aspect ratio, no crop, no stretch', () => {
  it('fits a portrait source by height', () => {
    expect(containedSize({ width: 900, height: 1600 }, FRAME)).toEqual({ width: 225, height: 400 });
  });

  it('fits a landscape source by width', () => {
    expect(containedSize({ width: 1600, height: 900 }, FRAME)).toEqual({ width: 400, height: 225 });
  });

  it('fills the frame exactly for a square source', () => {
    expect(containedSize({ width: 1000, height: 1000 }, FRAME)).toEqual({ width: 400, height: 400 });
  });

  it('falls back to the box before the source has been measured', () => {
    expect(containedSize({ width: 0, height: 0 }, FRAME)).toEqual(FRAME);
    expect(containedSize({ width: 1000, height: 1000 }, { width: 0, height: 0 })).toEqual({ width: 0, height: 0 });
  });

  it('preserves the source ratio at every box size', () => {
    for (const box of [{ width: 320, height: 480 }, { width: 1200, height: 700 }, { width: 400, height: 400 }]) {
      const fitted = containedSize({ width: 1600, height: 900 }, box);
      expect(fitted.width / fitted.height).toBeCloseTo(1600 / 900, 1);
      expect(fitted.width).toBeLessThanOrEqual(box.width);
      expect(fitted.height).toBeLessThanOrEqual(box.height);
    }
  });
});

describe('resolveZoomLimits — magnification stops where real detail stops', () => {
  it('gives a high-resolution source plenty of headroom', () => {
    const limits = limitsFor({ width: 1500, height: 1500 });
    expect(limits.rendered).toEqual({ width: 400, height: 400 });
    expect(limits.pixelZoom).toBe(3.75);
    expect(limits.maxScale).toBe(3.75);
    expect(limits.canZoom).toBe(true);
    expect(limits.limitedBySource).toBe(false);
  });

  it('refuses to magnify a source that is already shown at full detail', () => {
    // A 210 × 179 card thumbnail fitted into a 400px frame is *enlarged* by the
    // browser; there is nothing left to reveal.
    const limits = limitsFor({ width: 210, height: 179 });
    expect(limits.maxScale).toBe(1);
    expect(limits.canZoom).toBe(false);
    expect(limits.limitedBySource).toBe(true);
  });

  it('counts a retina display as needing twice the pixels', () => {
    const standard = limitsFor({ width: 750, height: 750 }, FRAME, 1);
    const retina = limitsFor({ width: 750, height: 750 }, FRAME, 2);
    expect(standard.maxScale).toBe(1.88);
    expect(retina.maxScale).toBe(3.75);
  });

  it('never exceeds the ceiling, however large the upload', () => {
    const limits = limitsFor({ width: 6000, height: 6000 });
    expect(limits.pixelZoom).toBe(15);
    expect(limits.maxScale).toBe(MAX_ZOOM_CEILING);
  });

  it('offers no zoom before the frame has been measured', () => {
    const limits = limitsFor({ width: 1500, height: 1500 }, { width: 0, height: 0 });
    expect(limits.canZoom).toBe(false);
    expect(limits.maxScale).toBe(1);
  });

  it('ignores a nonsensical device pixel ratio', () => {
    expect(limitsFor({ width: 1500, height: 1500 }, FRAME, 0).maxScale).toBe(3.75);
    expect(limitsFor({ width: 1500, height: 1500 }, FRAME, Number.NaN).maxScale).toBe(3.75);
  });
});

describe('hoverScale — the desktop magnifier', () => {
  it('aims for 2.5× when the source supports it', () => {
    expect(hoverScale(limitsFor({ width: 1500, height: 1500 }))).toBe(2.5);
  });

  it('drops to what the source can actually deliver', () => {
    expect(hoverScale(limitsFor({ width: 750, height: 750 }))).toBe(1.88);
  });

  it('stays at 1× — no hover magnification at all — for a low-resolution source', () => {
    expect(hoverScale(limitsFor({ width: 210, height: 179 }))).toBe(1);
  });
});

describe('maxOffset / clampOffset — the frame always stays full of image', () => {
  it('allows half the overflow on each axis, about the centre', () => {
    expect(maxOffset(2, { width: 400, height: 300 })).toEqual({ x: 200, y: 150 });
    expect(maxOffset(1, { width: 400, height: 300 })).toEqual(ZERO_OFFSET);
  });

  it('clamps an over-eager drag on both axes and keeps the sign', () => {
    expect(clampOffset({ x: 9999, y: -9999 }, 2, { width: 400, height: 300 })).toEqual({ x: 200, y: -150 });
    expect(clampOffset({ x: -40, y: 25 }, 2, { width: 400, height: 300 })).toEqual({ x: -40, y: 25 });
  });

  it('pins the image at fit scale, where panning would only reveal a gutter', () => {
    expect(clampOffset({ x: 120, y: -120 }, 1, { width: 400, height: 300 })).toEqual(ZERO_OFFSET);
  });

  it('treats a non-finite offset as no offset', () => {
    expect(clampOffset({ x: Number.NaN, y: Number.POSITIVE_INFINITY }, 2, { width: 400, height: 300 })).toEqual(ZERO_OFFSET);
  });
});

describe('zoomStep — multiplicative, and always lands back on exactly fit', () => {
  const limits = limitsFor({ width: 1500, height: 1500 });

  it('steps up by 1.5× and stops at the source limit', () => {
    expect(zoomStep(1, 1, limits)).toBe(1.5);
    expect(zoomStep(1.5, 1, limits)).toBe(2.25);
    expect(zoomStep(2.25, 1, limits)).toBe(3.38);
    expect(zoomStep(3.38, 1, limits)).toBe(3.75);
    expect(zoomStep(3.75, 1, limits)).toBe(3.75);
  });

  it('returns to exactly 1 — fit to screen is never an approximation', () => {
    expect(zoomStep(1.5, -1, limits)).toBe(1);
    expect(zoomStep(2.25, -1, limits)).toBe(1.5);
    expect(zoomStep(1, -1, limits)).toBe(1);
  });

  it('refuses to zoom a source with nothing left to show', () => {
    const small = limitsFor({ width: 210, height: 179 });
    expect(zoomStep(1, 1, small)).toBe(1);
  });

  it('recovers from a corrupted current scale', () => {
    expect(zoomStep(Number.NaN, 1, limits)).toBe(1.5);
    expect(zoomStep(0.4, 1, limits)).toBe(1.5);
  });
});

describe('offsetAtPoint — the point under the cursor stays under the cursor', () => {
  const rendered = { width: 400, height: 400 };

  it('keeps the inspected point fixed while magnifying', () => {
    const pointer = { x: 100, y: -60 };
    const before = ZERO_OFFSET;
    const after = offsetAtPoint({ current: 1, next: 2, offset: before, pointer, rendered });
    // Screen position of an image point p is p × scale + offset.
    expect(pointer.x * 1 + before.x).toBeCloseTo(pointer.x * 2 + after.x, 5);
    expect(pointer.y * 1 + before.y).toBeCloseTo(pointer.y * 2 + after.y, 5);
    expect(after).toEqual({ x: -100, y: 60 });
  });

  it('returns to the same place when zooming back out', () => {
    const pointer = { x: 80, y: 40 };
    const zoomedIn = offsetAtPoint({ current: 1, next: 2, offset: ZERO_OFFSET, pointer, rendered });
    const zoomedOut = offsetAtPoint({ current: 2, next: 1, offset: zoomedIn, pointer, rendered });
    expect(zoomedOut).toEqual(ZERO_OFFSET);
  });

  it('never lets the anchored point pull the image out of its frame', () => {
    const clamped = offsetAtPoint({ current: 1, next: 4, offset: ZERO_OFFSET, pointer: { x: 400, y: 400 }, rendered });
    expect(Math.abs(clamped.x)).toBeLessThanOrEqual(maxOffset(4, rendered).x);
    expect(Math.abs(clamped.y)).toBeLessThanOrEqual(maxOffset(4, rendered).y);
  });

  it('zooming about the centre leaves the offset untouched', () => {
    expect(offsetAtPoint({ current: 1, next: 2, offset: ZERO_OFFSET, pointer: ZERO_OFFSET, rendered })).toEqual(ZERO_OFFSET);
  });
});

describe('centreRelative / hoverTransformOrigin — cursor tracking', () => {
  const rect = { left: 20, top: 100, width: 400, height: 400 };

  it('expresses a client-space point relative to the frame centre', () => {
    expect(centreRelative({ clientX: 220, clientY: 300, rect })).toEqual(ZERO_OFFSET);
    expect(centreRelative({ clientX: 70, clientY: 150, rect })).toEqual({ x: -150, y: -150 });
    expect(centreRelative({ clientX: 420, clientY: 500, rect })).toEqual({ x: 200, y: 200 });
  });

  it('anchors the magnifier where the cursor is', () => {
    expect(hoverTransformOrigin({ pointer: ZERO_OFFSET, frame: FRAME })).toBe('50% 50%');
    expect(hoverTransformOrigin({ pointer: { x: -150, y: 50 }, frame: FRAME })).toBe('12.5% 62.5%');
    expect(hoverTransformOrigin({ pointer: { x: -200, y: -200 }, frame: FRAME })).toBe('0% 0%');
    expect(hoverTransformOrigin({ pointer: { x: 200, y: 200 }, frame: FRAME })).toBe('100% 100%');
  });

  it('stays centred while the frame is unmeasured, and clamps a cursor outside it', () => {
    expect(hoverTransformOrigin({ pointer: { x: 10, y: 10 }, frame: { width: 0, height: 0 } })).toBe('50% 50%');
    expect(hoverTransformOrigin({ pointer: { x: -9000, y: 9000 }, frame: FRAME })).toBe('0% 100%');
  });
});

describe('swipeDirection — navigation on touch', () => {
  it('reads a clear horizontal swipe', () => {
    expect(swipeDirection({ startX: 300, startY: 200, endX: 200, endY: 205 })).toBe('next');
    expect(swipeDirection({ startX: 200, startY: 200, endX: 300, endY: 195 })).toBe('previous');
  });

  it('ignores a short drag, a diagonal one, and a vertical scroll', () => {
    expect(swipeDirection({ startX: 300, startY: 200, endX: 285, endY: 200 })).toBeNull();
    expect(swipeDirection({ startX: 300, startY: 200, endX: 200, endY: 110 })).toBeNull();
    expect(swipeDirection({ startX: 300, startY: 200, endX: 298, endY: 60 })).toBeNull();
  });

  it('never navigates while magnified — that drag is a pan', () => {
    expect(swipeDirection({ startX: 300, startY: 200, endX: 100, endY: 200, scale: 2 })).toBeNull();
  });
});

describe('pinchDistance / pinchScale — two-finger magnification', () => {
  const limits = limitsFor({ width: 1500, height: 1500 });

  it('measures the gap between two fingers, and nothing with fewer', () => {
    expect(pinchDistance([{ x: 0, y: 0 }, { x: 30, y: 40 }])).toBe(50);
    expect(pinchDistance([{ x: 0, y: 0 }])).toBeNull();
    expect(pinchDistance([])).toBeNull();
  });

  it('follows the fingers, proportionally', () => {
    expect(pinchScale({ startDistance: 100, currentDistance: 200, startScale: 1, limits })).toBe(2);
    expect(pinchScale({ startDistance: 100, currentDistance: 50, startScale: 2, limits })).toBe(1);
  });

  it('clamps to the source limit and never below fit scale', () => {
    expect(pinchScale({ startDistance: 100, currentDistance: 5000, startScale: 1, limits })).toBe(3.75);
    expect(pinchScale({ startDistance: 100, currentDistance: 2, startScale: 1, limits })).toBe(1);
  });

  it('holds still when the source has nothing more to show', () => {
    const small = limitsFor({ width: 210, height: 179 });
    expect(pinchScale({ startDistance: 100, currentDistance: 400, startScale: 1, limits: small })).toBe(1);
  });

  it('ignores a zero start distance rather than dividing by it', () => {
    expect(pinchScale({ startDistance: 0, currentDistance: 200, startScale: 1.5, limits })).toBe(1.5);
  });
});

describe('describeZoom — an honest statement of what is on screen', () => {
  it('reports the source resolution and the magnification', () => {
    expect(describeZoom({ limits: limitsFor({ width: 1500, height: 1500 }), scale: 2.25 }))
      .toBe('1500 × 1500 source · 225%');
  });

  it('says plainly when a small source is already shown at full detail', () => {
    expect(describeZoom({ limits: limitsFor({ width: 210, height: 179 }), scale: 1 }))
      .toBe('210 × 179 source — shown at its full available detail (100%)');
  });

  it('does not invent a resolution it has not been told', () => {
    expect(describeZoom({ limits: limitsFor({ width: 0, height: 0 }), scale: 1 })).toContain('unknown size');
  });
});
