// ============================================================
// Product image zoom — the geometry behind hover-to-zoom and the
// full-size viewer.
//
// Everything here is pure: no React, no DOM, no network. The
// components measure the real boxes and hand the numbers in, which
// keeps the behaviour testable for portrait, landscape and square
// images, for high- and low-resolution sources, and for any device
// pixel ratio.
//
// The rule this file exists to enforce: **never invent detail**. A
// zoom level is capped at the point where one source pixel maps to
// one device pixel, so a 1500×1500 photo can be inspected closely
// while a 210×179 thumbnail is honestly reported as already shown at
// its full available detail instead of being blurred up to look
// larger.
// ============================================================

export type ProductMediaKind = 'image' | 'video';

export interface ProductMediaItem {
  kind: ProductMediaKind;
  src: string;
}

export interface Size {
  width: number;
  height: number;
}

export interface Offset {
  x: number;
  y: number;
}

export const ZERO_OFFSET: Offset = { x: 0, y: 0 };

/**
 * Hard ceiling on magnification, whatever the source resolution. Beyond
 * roughly 4× a product photo stops being useful inspection and starts being
 * pixels, and panning becomes hard to control.
 */
export const MAX_ZOOM_CEILING = 4;

/**
 * The magnification the desktop hover panel aims for. It is reduced
 * automatically when the source cannot support it (see `hoverScale`).
 */
export const HOVER_ZOOM_TARGET = 2.5;

/**
 * Round to 2 decimals: transform values beyond that are invisible. Negative
 * zero is folded to zero so it never reaches a CSS transform as `-0px` or an
 * assertion as a surprise.
 */
function round(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function positive(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Normalise the many shapes product media arrives in — a bare URL, an array of
 * URLs, the `{ images, videos }` envelope the product API stores, or objects
 * carrying `url` / `secure_url` — into one ordered list: photos first, then
 * videos.
 *
 * One extractor used by every detail surface, so the gallery, the viewer and
 * the tests all agree on what a product's media is.
 */
export function toProductMedia(images: unknown): ProductMediaItem[] {
  const urls: string[] = [];
  const videos: string[] = [];

  const pushUrl = (value: unknown, into: string[]) => {
    if (typeof value === 'string') {
      const src = value.trim();
      if (src) into.push(src);
      return;
    }
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      const candidate = record.url ?? record.secure_url ?? record.src ?? record.image_url;
      if (typeof candidate === 'string' && candidate.trim()) into.push(candidate.trim());
    }
  };

  const walk = (value: unknown) => {
    if (!value) return;
    if (typeof value === 'string') { pushUrl(value, urls); return; }
    if (Array.isArray(value)) { value.forEach(walk); return; }
    if (typeof value === 'object') {
      const record = value as Record<string, unknown>;
      // A `{ images, videos }` envelope: keep the two kinds apart.
      if (Array.isArray(record.images) || Array.isArray(record.videos)) {
        if (Array.isArray(record.images)) record.images.forEach((entry) => pushUrl(entry, urls));
        if (Array.isArray(record.videos)) record.videos.forEach((entry) => pushUrl(entry, videos));
        return;
      }
      const kind = typeof record.type === 'string' ? record.type.toLowerCase() : '';
      const isVideo = kind === 'video' || (typeof record.kind === 'string' && record.kind.toLowerCase() === 'video');
      pushUrl(record, isVideo ? videos : urls);
    }
  };

  walk(images);

  const media: ProductMediaItem[] = [
    ...dedupe(urls).map((src) => ({ kind: 'image' as const, src })),
    ...dedupe(videos).map((src) => ({ kind: 'video' as const, src })),
  ];
  return media;
}

function dedupe(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}

/**
 * The size an image occupies when it is fitted inside `box` with its natural
 * aspect ratio preserved (`object-contain`): no cropping, no stretching. Small
 * sources are enlarged to fill the box — which is exactly what the browser
 * already does, and what `resolveZoomLimits` accounts for.
 */
export function containedSize(natural: Size, box: Size): Size {
  const width = positive(natural.width);
  const height = positive(natural.height);
  const boxWidth = positive(box.width);
  const boxHeight = positive(box.height);
  if (!width || !height || !boxWidth || !boxHeight) return { width: boxWidth, height: boxHeight };
  const fit = Math.min(boxWidth / width, boxHeight / height);
  return { width: round(width * fit), height: round(height * fit) };
}

export interface ZoomLimits {
  /** Highest magnification that still shows real source detail. */
  maxScale: number;
  /** Whether the source is too small to magnify at the rendered size. */
  limitedBySource: boolean;
  /** Convenience: is any zoom available at all? */
  canZoom: boolean;
  /** The source's own pixel dimensions, as reported by the browser. */
  natural: Size;
  /** The size the image is rendered at before any magnification. */
  rendered: Size;
  /** How much magnification the source supports before hitting native pixels. */
  pixelZoom: number;
}

/**
 * How far may this image be magnified inside this box?
 *
 * The answer is the point where one source pixel maps to one *device* pixel:
 * `devicePixelRatio / fitScale`. Beyond that the browser is interpolating, i.e.
 * pretending detail exists that the vendor never uploaded. The result is capped
 * at `MAX_ZOOM_CEILING` and never below 1, and `limitedBySource` reports when
 * the cap came from the source rather than from the ceiling so the UI can say
 * so plainly instead of offering a zoom that adds nothing.
 */
export function resolveZoomLimits(input: {
  natural: Size;
  box: Size;
  devicePixelRatio?: number;
  maxZoom?: number;
}): ZoomLimits {
  const natural = { width: positive(input.natural.width), height: positive(input.natural.height) };
  const box = { width: positive(input.box.width), height: positive(input.box.height) };
  const dpr = Number.isFinite(input.devicePixelRatio) && (input.devicePixelRatio as number) > 0
    ? (input.devicePixelRatio as number)
    : 1;
  const ceiling = Number.isFinite(input.maxZoom) && (input.maxZoom as number) >= 1
    ? Math.min(input.maxZoom as number, MAX_ZOOM_CEILING)
    : MAX_ZOOM_CEILING;

  const rendered = containedSize(natural, box);
  const fitScale = natural.width > 0 && rendered.width > 0 ? rendered.width / natural.width : 1;
  const pixelZoom = fitScale > 0 ? round(dpr / fitScale) : 1;
  const maxScale = round(Math.max(1, Math.min(ceiling, pixelZoom)));

  return {
    maxScale,
    // Anything under ~1.05× of headroom means the rendered image is already at
    // (or beyond) the source's own resolution.
    limitedBySource: pixelZoom <= 1.05,
    canZoom: maxScale > 1,
    natural,
    rendered,
    pixelZoom,
  };
}

/** The magnification the desktop hover panel should use for this image. */
export function hoverScale(limits: ZoomLimits, target: number = HOVER_ZOOM_TARGET): number {
  if (!limits.canZoom) return 1;
  return round(Math.max(1, Math.min(target, limits.maxScale)));
}

/**
 * How far the image may be dragged at a given magnification. Transforms run
 * about the centre, so the overflow on each axis is `(scale - 1) / 2` of the
 * rendered size — clamping to that keeps the frame full of image and never
 * shows an empty gutter.
 */
export function maxOffset(scale: number, rendered: Size): Offset {
  const factor = Math.max(0, (scale - 1) / 2);
  return {
    x: round(factor * positive(rendered.width)),
    y: round(factor * positive(rendered.height)),
  };
}

export function clampOffset(offset: Offset, scale: number, rendered: Size): Offset {
  const limit = maxOffset(scale, rendered);
  // Offsets are legitimately negative (dragging left/up), so only non-finite
  // values are replaced — never the sign.
  const finite = (value: number) => (Number.isFinite(value) ? value : 0);
  return {
    x: round(Math.min(limit.x, Math.max(-limit.x, finite(offset.x)))),
    y: round(Math.min(limit.y, Math.max(-limit.y, finite(offset.y)))),
  };
}

/**
 * One zoom step. Magnification is multiplicative (×1.5), which feels linear to
 * the eye, and always lands back on exactly 1 when zooming out — "fit to
 * screen" is never an approximation.
 */
export function zoomStep(current: number, direction: 1 | -1, limits: ZoomLimits): number {
  const from = Number.isFinite(current) && current >= 1 ? current : 1;
  if (!limits.canZoom) return 1;
  const next = direction > 0 ? from * 1.5 : from / 1.5;
  if (next <= 1.02) return 1;
  return round(Math.min(limits.maxScale, next));
}

/**
 * The offset that keeps the image point under the cursor fixed while the scale
 * changes from `current` to `next` — so zooming in magnifies *what the customer
 * was looking at*, and zooming out returns to the same place.
 *
 * `pointer` is the cursor position relative to the centre of the rendered image.
 */
export function offsetAtPoint(input: {
  current: number;
  next: number;
  offset: Offset;
  pointer: Offset;
  rendered: Size;
}): Offset {
  const current = input.current > 0 ? input.current : 1;
  const ratio = input.next / current;
  return clampOffset(
    {
      x: input.pointer.x - (input.pointer.x - input.offset.x) * ratio,
      y: input.pointer.y - (input.pointer.y - input.offset.y) * ratio,
    },
    input.next,
    input.rendered,
  );
}

/** Pointer position relative to the centre of a box, from a client-space point. */
export function centreRelative(input: { clientX: number; clientY: number; rect: { left: number; top: number; width: number; height: number } }): Offset {
  return {
    x: round(input.clientX - input.rect.left - input.rect.width / 2),
    y: round(input.clientY - input.rect.top - input.rect.height / 2),
  };
}

/**
 * Where the hover magnifier anchors. The enlarged image is scaled about the
 * cursor as a percentage of the frame, so the area beneath the pointer is what
 * fills the panel — the same trick the reference marketplace uses, and it keeps
 * the surrounding layout completely still.
 */
export function hoverTransformOrigin(input: { pointer: Offset; frame: Size }): string {
  const width = positive(input.frame.width);
  const height = positive(input.frame.height);
  if (!width || !height) return '50% 50%';
  const x = ((input.pointer.x + width / 2) / width) * 100;
  const y = ((input.pointer.y + height / 2) / height) * 100;
  const clamp = (value: number) => Math.min(100, Math.max(0, value));
  return `${round(clamp(x))}% ${round(clamp(y))}%`;
}

/**
 * Swipe between images. Only counted while the image is at fit scale (a drag
 * while zoomed is a pan, never a navigation), and the horizontal travel must
 * clearly dominate the vertical one so a scroll gesture is not mistaken for a
 * swipe.
 */
export function swipeDirection(input: {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  scale?: number;
  thresholdPx?: number;
  lockRatio?: number;
}): 'next' | 'previous' | null {
  if ((input.scale ?? 1) > 1.02) return null;
  const dx = input.endX - input.startX;
  const dy = input.endY - input.startY;
  const threshold = input.thresholdPx ?? 48;
  const ratio = input.lockRatio ?? 1.5;
  if (Math.abs(dx) < threshold) return null;
  if (Math.abs(dx) < Math.abs(dy) * ratio) return null;
  return dx < 0 ? 'next' : 'previous';
}

/** Distance between two pointers, or null while fewer than two are down. */
export function pinchDistance(pointers: Offset[]): number | null {
  if (pointers.length < 2) return null;
  const dx = pointers[0].x - pointers[1].x;
  const dy = pointers[0].y - pointers[1].y;
  return Math.hypot(dx, dy);
}

/**
 * Pinch magnification, clamped to the same honest limits as every other zoom
 * path: it can never exceed what the source resolution supports.
 */
export function pinchScale(input: {
  startDistance: number;
  currentDistance: number;
  startScale: number;
  limits: ZoomLimits;
}): number {
  if (!input.limits.canZoom) return 1;
  if (input.startDistance <= 0) return input.startScale;
  const raw = input.startScale * (input.currentDistance / input.startDistance);
  return round(Math.min(input.limits.maxScale, Math.max(1, raw)));
}

/**
 * The plain-language statement of what the customer is looking at: the source's
 * own resolution, the current magnification, and — when the source is small —
 * an honest note that no further detail exists rather than a blurred enlarge.
 */
export function describeZoom(input: { limits: ZoomLimits; scale: number }): string {
  const { natural } = input.limits;
  const percent = Math.round(input.scale * 100);
  const size = natural.width && natural.height ? `${natural.width} × ${natural.height}` : 'unknown size';
  if (input.limits.limitedBySource) {
    return `${size} source — shown at its full available detail (${percent}%)`;
  }
  return `${size} source · ${percent}%`;
}
