'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import SmartImage from '@/components/ui/SmartImage';
import ProductImageLightbox from './ProductImageLightbox';
import ProductMediaVideo from './ProductMediaVideo';
import {
  hoverScale,
  hoverTransformOrigin,
  centreRelative,
  resolveZoomLimits,
  toProductMedia,
  type Offset,
  type ProductMediaItem,
  type Size,
} from '@/lib/productImageZoom';

// ============================================================
// Product image gallery — the one gallery every product detail
// surface uses: marketplace products, professional services and
// auctions alike, so a customer gets the same inspection
// experience whichever category they arrived from.
//
// Two affordances, both modelled on the reference marketplace:
//
//  1. Hover to zoom (desktop, fine pointer). The frame the image
//     already occupies becomes the magnifier: the area beneath the
//     cursor is enlarged inside that same box. Nothing outside the
//     frame moves, so the price, the buy box and the page layout
//     are never covered or shifted.
//  2. Click (or tap) for the full-size viewer — a large modal with
//     magnification, panning, previous/next and thumbnails.
//
// Magnification always uses the preserved original file, never the
// card thumbnail, and always stops at the source's real detail: a
// small upload is reported honestly rather than blurred up.
// ============================================================

export interface ProductImageGalleryProps {
  /**
   * Product media in any of the shapes the catalogue uses — a URL, an array of
   * URLs, or the `{ images, videos }` envelope. Normalised by `toProductMedia`.
   */
  images: unknown;
  /** Product name: alt text and the accessible thumbnail labels. */
  alt: string;
  /** Give the main image `priority` (above-the-fold galleries). */
  priority?: boolean;
  /** Shown when a product has no media at all. */
  fallbackSrc?: string;
  /** Rendered over the frame — e.g. the Marketplace Applause button. */
  overlay?: React.ReactNode;
  /**
   * Hover-to-zoom capability. `auto` (default) follows the device's pointer
   * capability; the explicit values exist for tests and for surfaces that must
   * never magnify on hover.
   */
  hoverZoom?: 'auto' | 'always' | 'never';
  /** Responsive hint for the main image's optimized derivative. */
  sizes?: string;
  /**
   * Photo to show, e.g. the chosen variant's own photo. When it is present in
   * the gallery the frame jumps to it; shoppers can still browse freely after.
   */
  selectedSrc?: string | null;
  className?: string;
}

/** Horizontal swipe distance (px) that counts as a gallery swipe. */
const SWIPE_THRESHOLD_PX = 48;

/**
 * Whether this device can hover with a fine pointer (a mouse or trackpad).
 * Starts `false` so server rendering and the first client render agree, then
 * settles from the media query. Environments without `matchMedia` (jsdom) keep
 * the initial value, which is why the gallery also accepts an explicit
 * `hoverZoom` override.
 */
export function useFinePointer(): boolean {
  const [fine, setFine] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(hover: hover) and (pointer: fine)');
    const apply = () => setFine(query.matches);
    apply();
    query.addEventListener?.('change', apply);
    return () => query.removeEventListener?.('change', apply);
  }, []);
  return fine;
}

/**
 * The thumbnail rail.
 *
 * Memoised on purpose: hovering the main image re-renders the gallery on every
 * pointer event, and the rail has nothing to do with any of them. Without this,
 * a dozen `next/image` thumbnails would recompute their srcsets sixty times a
 * second and the magnifier would stop tracking the cursor smoothly.
 */
const ThumbnailRail = memo(function ThumbnailRail({
  media,
  alt,
  activeImage,
  onSelect,
}: {
  media: ProductMediaItem[];
  alt: string;
  activeImage: number;
  onSelect: (index: number) => void;
}) {
  return (
    <div
      className="order-2 flex gap-2 overflow-x-auto sm:order-1 sm:w-14 sm:shrink-0 sm:flex-col sm:overflow-visible"
      role="group"
      aria-label="Product images"
    >
      {media.map((entry, at) => {
        const nth = media.slice(0, at + 1).filter((x) => x.kind === entry.kind).length;
        return (
          <button
            key={`${entry.kind}:${entry.src}:${at}`}
            type="button"
            onClick={() => onSelect(at)}
            aria-label={entry.kind === 'video' ? `Play video ${nth} of ${alt}` : `View image ${nth} of ${alt}`}
            aria-pressed={activeImage === at}
            className={`relative h-16 w-16 shrink-0 overflow-hidden rounded border bg-white transition sm:h-12 sm:w-14 ${activeImage === at ? 'border-[#007185] ring-2 ring-[#007185]/30' : 'border-[#D5D9D9] hover:border-[#007185]'}`}
          >
            {entry.kind === 'video' ? (
              <span className="flex h-full w-full items-center justify-center bg-slate-900 text-[10px] font-bold text-white">▶</span>
            ) : (
              // Thumbnails really are thumbnails: the optimizer's small
              // derivative, never the original.
              <SmartImage src={entry.src} alt="" fill sizes="64px" className="object-contain p-1" />
            )}
          </button>
        );
      })}
    </div>
  );
});

/**
 * The fitted main image — likewise memoised, and likewise nothing to do with a
 * cursor move. Every prop is a primitive, so the memo actually holds.
 */
const FittedImage = memo(function FittedImage({
  src,
  alt,
  priority,
  sizes,
}: {
  src: string;
  alt: string;
  priority: boolean;
  sizes: string;
}) {
  return <Image src={src} alt={alt} fill priority={priority} sizes={sizes} className="object-contain p-4" />;
});

export default function ProductImageGallery({
  images,
  alt,
  priority = false,
  fallbackSrc = '/images/marketplace-fallback.png',
  overlay,
  hoverZoom = 'auto',
  sizes = '(max-width: 1024px) 100vw, 420px',
  selectedSrc = null,
  className = '',
}: ProductImageGalleryProps) {
  const media = useMemo<ProductMediaItem[]>(() => toProductMedia(images), [images]);
  const [activeImage, setActiveImage] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [pointer, setPointer] = useState<Offset | null>(null);
  const [frameBox, setFrameBox] = useState<Size>({ width: 0, height: 0 });
  const [zoomNatural, setZoomNatural] = useState<Size | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const finePointer = useFinePointer();

  const currentMedia = media[activeImage] ?? media[0] ?? null;
  const isImage = currentMedia?.kind === 'image';

  // Reset to the first photo when a *different product* is loaded into the same
  // mounted gallery (category rails and the detail page reuse these trees).
  //
  // Keyed on a content signature rather than the `images` object: a re-render
  // that hands us an equal-but-new object (a fresh Redux payload, a spread in a
  // selector) must not slam a viewer the customer just opened.
  const mediaSignature = useMemo(() => media.map((entry) => `${entry.kind}:${entry.src}`).join('|'), [media]);
  useEffect(() => { setActiveImage(0); setViewerOpen(false); setPointer(null); }, [mediaSignature]);

  // A chosen variant's photo takes the frame. Keyed on the photo and the media
  // signature only (never the array identity), so a shopper's own thumbnail
  // choice is not undone by an unrelated re-render.
  useEffect(() => {
    if (!selectedSrc) return;
    const index = media.findIndex((entry) => entry.kind === 'image' && entry.src === selectedSrc.trim());
    if (index >= 0) setActiveImage(index);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `media` is represented by `mediaSignature`.
  }, [selectedSrc, mediaSignature]);

  // Touch swipe between photos (mobile). Vertical gestures are left to the page.
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    touchStart.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch || media.length < 2) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    setActiveImage((index) => (dx < 0 ? (index + 1) % media.length : (index - 1 + media.length) % media.length));
  };

  const selectImage = useCallback((index: number) => { setActiveImage(index); }, []);

  const measure = useCallback(() => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (rect) setFrameBox({ width: Math.round(rect.width), height: Math.round(rect.height) });
  }, []);

  useEffect(() => {
    // A different photo has different pixels: drop the previous measurement so
    // the magnifier never claims detail from the image it is replacing.
    setZoomNatural(null);
    measure();
    if (typeof window === 'undefined') return undefined;
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure, activeImage]);

  const limits = useMemo(
    () => resolveZoomLimits({
      natural: zoomNatural ?? { width: 0, height: 0 },
      box: frameBox,
      devicePixelRatio: typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1,
    }),
    [zoomNatural, frameBox],
  );

  const hoverEnabled = isImage && hoverZoom !== 'never' && (hoverZoom === 'always' || finePointer);
  // Hovering magnifies only while the source genuinely has more detail than the
  // fitted frame is already showing.
  const hoverActive = hoverEnabled && limits.canZoom && pointer !== null;
  const magnification = hoverScale(limits);

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!hoverEnabled) return;
    // Ignore touch-driven pointer events: a tap opens the viewer instead.
    if (event.pointerType !== 'mouse') return;
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPointer(centreRelative({ clientX: event.clientX, clientY: event.clientY, rect }));
  };

  const openViewer = () => {
    if (!isImage) return;
    measure();
    setViewerOpen(true);
  };

  return (
    <>
      <div className={`flex flex-col gap-2 sm:flex-row sm:gap-3 ${className}`.trim()}>
        {media.length > 1 && (
          <ThumbnailRail media={media} alt={alt} activeImage={activeImage} onSelect={selectImage} />
        )}

        <div className="order-1 min-w-0 flex-1">
          <div
            ref={frameRef}
            className="relative overflow-hidden rounded-lg border border-[#D5D9D9] bg-white"
            onPointerMove={onPointerMove}
            onPointerLeave={() => setPointer(null)}
            onPointerCancel={() => setPointer(null)}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            data-testid="product-image-frame"
          >
            <div className="relative aspect-square">
              {currentMedia ? (
                currentMedia.kind === 'video' ? (
                  <ProductMediaVideo
                    src={currentMedia.src}
                    alt={alt}
                    className="absolute inset-0 h-full w-full bg-black object-contain"
                  />
                ) : (
                  <FittedImage src={currentMedia.src} alt={alt} priority={priority} sizes={sizes} />
                )
              ) : (
                <Image src={fallbackSrc} alt={`${alt} image coming soon`} fill priority sizes={sizes} className="object-cover opacity-80" />
              )}

              {/* ---- hover magnifier --------------------------------------
                  Same box, same padding, same contain geometry as the fitted
                  image above it — only magnified about the cursor. It is
                  pointer-transparent and absolutely positioned inside the
                  frame, so the surrounding layout (and the buy box beside it)
                  is untouched. */}
              {hoverEnabled && isImage && (
                <div
                  aria-hidden="true"
                  data-testid="product-image-hover-zoom"
                  data-active={hoverActive ? 'true' : 'false'}
                  className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-150 ${hoverActive ? 'opacity-100' : 'opacity-0'}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- the magnifier must use the preserved original at full resolution; an optimized derivative would be no sharper than the fitted view it replaces. */}
                  <img
                    src={currentMedia.src}
                    alt=""
                    draggable={false}
                    loading="lazy"
                    decoding="async"
                    onLoad={(event) => setZoomNatural({
                      width: event.currentTarget.naturalWidth || 0,
                      height: event.currentTarget.naturalHeight || 0,
                    })}
                    onError={() => setZoomNatural(null)}
                    style={{
                      transform: `scale(${magnification})`,
                      transformOrigin: pointer ? hoverTransformOrigin({ pointer, frame: frameBox }) : '50% 50%',
                    }}
                    className="h-full w-full object-contain p-4"
                  />
                </div>
              )}

              {/* Click/tap catcher: the whole image opens the full-size viewer.
                  Transparent, and below any overlay so floated controls (the
                  Applause button) keep their own clicks. */}
              {isImage && (
                <button
                  type="button"
                  onClick={openViewer}
                  aria-label={`Open full-size image of ${alt}`}
                  className="absolute inset-0 z-20 cursor-zoom-in bg-transparent"
                  data-testid="product-image-open-viewer"
                />
              )}

              {overlay ? <div className="absolute inset-0 z-30 pointer-events-none [&>*]:pointer-events-auto">{overlay}</div> : null}

              {media.length > 1 && (
                <p className="pointer-events-none absolute right-2 top-2 z-10 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white" aria-live="polite">
                  {activeImage + 1} / {media.length}{currentMedia?.kind === 'video' ? ' · video' : ''}
                </p>
              )}

              {hoverEnabled && isImage && (
                <p className="pointer-events-none absolute bottom-2 left-1/2 z-10 w-max -translate-x-1/2 rounded-full bg-black/65 px-2.5 py-1 text-[10px] font-semibold text-white opacity-0 transition-opacity duration-150 data-[visible=true]:opacity-100" data-visible={hoverActive}>
                  {limits.canZoom ? 'Hover to zoom · click for full view' : 'Click for full view'}
                </p>
              )}
            </div>
          </div>
          {isImage && (
            <button
              type="button"
              onClick={openViewer}
              className="mt-2 text-xs font-medium text-[#007185] hover:text-[#C7511F] hover:underline"
            >
              Click to see full view
            </button>
          )}
        </div>
      </div>

      {viewerOpen && currentMedia && (
        <ProductImageLightbox
          media={media}
          index={activeImage}
          alt={alt}
          onIndexChange={setActiveImage}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </>
  );
}
