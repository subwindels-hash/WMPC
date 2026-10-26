'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SmartImage from '@/components/ui/SmartImage';
import ProductMediaVideo from './ProductMediaVideo';
import { useEscapeToClose } from '@/hooks/useEscapeToClose';
import {
  centreRelative,
  clampOffset,
  describeZoom,
  offsetAtPoint,
  pinchDistance,
  pinchScale,
  resolveZoomLimits,
  swipeDirection,
  zoomStep,
  ZERO_OFFSET,
  type Offset,
  type ProductMediaItem,
  type Size,
  type ZoomLimits,
} from '@/lib/productImageZoom';

// ============================================================
// Product image lightbox — the full-size viewer.
//
// Modelled on the reference marketplace's full-image experience:
// a large, centred surface that occupies most of the viewport, the
// image at its natural aspect ratio (never cropped, never
// stretched), magnification that stops where the source's real
// detail stops, panning while magnified, previous/next with a
// thumbnail strip, and dismissal by button, Escape or backdrop.
//
// It renders the *preserved original* file rather than an
// optimised derivative: a zoom surface is only worth opening if it
// can show more than the fitted view already did. Thumbnails in the
// strip still go through the optimizer, because those really are
// thumbnails.
//
// One viewer, reused by every product detail surface (marketplace
// products, professional services, auctions) so the experience is
// identical whichever category the customer arrived from.
// ============================================================

/** Two-finger travel that counts as a pinch rather than a jitter. */
const PINCH_SLOP_PX = 4;
/** Single-pointer travel that counts as a drag rather than a tap. */
const DRAG_SLOP_PX = 6;

export interface ProductImageLightboxProps {
  /** Photos and videos, in display order (photos first). */
  media: ProductMediaItem[];
  /** Index into `media` to open on. */
  index: number;
  /** Product name — used for alt text and the thumbnail labels. */
  alt: string;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

export default function ProductImageLightbox({ media, index, alt, onIndexChange, onClose }: ProductImageLightboxProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState<Offset>(ZERO_OFFSET);
  const [natural, setNatural] = useState<Size | null>(null);
  const [stageBox, setStageBox] = useState<Size>({ width: 0, height: 0 });
  const [dragging, setDragging] = useState(false);

  // Live pointer bookkeeping. Refs, not state: these change on every move event
  // and must never trigger a render of their own.
  const pointers = useRef(new Map<number, Offset>());
  const gesture = useRef<{
    mode: 'none' | 'pan' | 'pinch' | 'swipe';
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    startDistance: number;
    startScale: number;
    moved: boolean;
  }>({ mode: 'none', startX: 0, startY: 0, lastX: 0, lastY: 0, startDistance: 0, startScale: 1, moved: false });

  const item = media[index] ?? media[0] ?? null;
  const imageCount = useMemo(() => media.filter((entry) => entry.kind === 'image').length, [media]);
  const videoCount = media.length - imageCount;
  const hasMultiple = media.length > 1;

  const limits: ZoomLimits = useMemo(
    () => resolveZoomLimits({
      natural: natural ?? { width: 0, height: 0 },
      box: stageBox,
      devicePixelRatio: typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1,
    }),
    [natural, stageBox],
  );

  /** Leaving one image must never carry magnification into the next. */
  const resetView = useCallback(() => {
    setScale(1);
    setOffset(ZERO_OFFSET);
    setDragging(false);
  }, []);

  useEffect(() => { resetView(); }, [index, resetView]);

  // ---- Escape -------------------------------------------------------------
  useEscapeToClose(true, onClose);

  // ---- background scroll lock ---------------------------------------------
  // The viewer is a modal: the page behind it must not scroll, and the layout
  // must not jump when the scrollbar disappears.
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const body = document.body;
    const previousOverflow = body.style.overflow;
    const previousPadding = body.style.paddingRight;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    body.style.overflow = 'hidden';
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
    return () => {
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPadding;
    };
  }, []);

  // ---- focus: move in on open, give it back on close, keep Tab inside ------
  useEffect(() => {
    const previouslyFocused = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    dialogRef.current?.focus();
    return () => { previouslyFocused?.focus?.(); };
  }, []);

  // ---- measure the stage so magnification maths uses real pixels -----------
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const measure = () => {
      const rect = stageRef.current?.getBoundingClientRect();
      if (rect) setStageBox({ width: Math.round(rect.width), height: Math.round(rect.height) });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, [index]);

  // ---- wheel magnifies at the cursor --------------------------------------
  // Attached natively with passive:false — React's synthetic onWheel cannot
  // preventDefault, and the page behind must not scroll while zooming.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || item?.kind !== 'image') return undefined;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (!limits.canZoom) return;
      const rect = stage.getBoundingClientRect();
      const pointer = centreRelative({ clientX: event.clientX, clientY: event.clientY, rect });
      setScale((current) => {
        const next = zoomStep(current, event.deltaY < 0 ? 1 : -1, limits);
        setOffset((previous) => offsetAtPoint({ current, next, offset: previous, pointer, rendered: limits.rendered }));
        return next;
      });
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [item, limits]);

  // ---- preload the neighbouring images so navigation is instant ------------
  useEffect(() => {
    if (typeof window === 'undefined' || !hasMultiple) return;
    for (const step of [-1, 1]) {
      const neighbour = media[(index + step + media.length) % media.length];
      if (neighbour?.kind === 'image') {
        const preload = new window.Image();
        preload.src = neighbour.src;
      }
    }
  }, [index, media, hasMultiple]);

  const step = useCallback((direction: 1 | -1) => {
    if (media.length < 2) return;
    onIndexChange((index + direction + media.length) % media.length);
  }, [index, media.length, onIndexChange]);

  const zoomBy = useCallback((direction: 1 | -1) => {
    if (!limits.canZoom) return;
    setScale((current) => {
      const next = zoomStep(current, direction, limits);
      // Zooming from the controls magnifies about the centre of the frame.
      setOffset((previous) => offsetAtPoint({ current, next, offset: previous, pointer: ZERO_OFFSET, rendered: limits.rendered }));
      return next;
    });
  }, [limits]);

  const onImageLoad = useCallback((event: React.SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget;
    setNatural({ width: image.naturalWidth || 0, height: image.naturalHeight || 0 });
    const rect = stageRef.current?.getBoundingClientRect();
    if (rect) setStageBox({ width: Math.round(rect.width), height: Math.round(rect.height) });
  }, []);

  // ---- pointer gestures: pan, pinch, swipe, tap-to-zoom --------------------
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (item?.kind !== 'image') return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    // Capture keeps the gesture alive if the finger slides off the stage. It
    // is an enhancement, not a precondition: where it is unavailable (older
    // browsers, jsdom) panning still works from the move events alone.
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      /* nothing to capture with — carry on */
    }
    const state = gesture.current;
    state.startX = event.clientX;
    state.startY = event.clientY;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    state.moved = false;
    if (pointers.current.size >= 2) {
      const distance = pinchDistance([...pointers.current.values()]) ?? 0;
      state.mode = 'pinch';
      state.startDistance = distance;
      state.startScale = scale;
    } else {
      state.mode = scale > 1 ? 'pan' : 'swipe';
      if (scale > 1) setDragging(true);
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (item?.kind !== 'image' || !pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const state = gesture.current;
    const dx = event.clientX - state.lastX;
    const dy = event.clientY - state.lastY;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    if (Math.abs(event.clientX - state.startX) > DRAG_SLOP_PX || Math.abs(event.clientY - state.startY) > DRAG_SLOP_PX) {
      state.moved = true;
    }

    if (state.mode === 'pinch' && pointers.current.size >= 2) {
      const distance = pinchDistance([...pointers.current.values()]) ?? 0;
      if (Math.abs(distance - state.startDistance) < PINCH_SLOP_PX) return;
      setScale(pinchScale({
        startDistance: state.startDistance,
        currentDistance: distance,
        startScale: state.startScale,
        limits,
      }));
      return;
    }
    if (state.mode === 'pan' && scale > 1) {
      setOffset((previous) => clampOffset({ x: previous.x + dx, y: previous.y + dy }, scale, limits.rendered));
    }
  };

  const endGesture = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    const state = gesture.current;
    const wasTap = !state.moved && state.mode !== 'pinch';

    if (state.mode === 'swipe' && state.moved) {
      const direction = swipeDirection({
        startX: state.startX,
        startY: state.startY,
        endX: event.clientX,
        endY: event.clientY,
        scale,
      });
      if (direction === 'next') step(1);
      else if (direction === 'previous') step(-1);
    } else if (wasTap && item?.kind === 'image') {
      // Tap (or click) toggles magnification at the point the customer touched.
      const rect = stageRef.current?.getBoundingClientRect();
      if (rect && limits.canZoom) {
        const pointer = centreRelative({ clientX: event.clientX, clientY: event.clientY, rect });
        setScale((current) => {
          const next = current > 1 ? 1 : zoomStep(1, 1, limits);
          setOffset((previous) => offsetAtPoint({ current, next, offset: previous, pointer, rendered: limits.rendered }));
          return next;
        });
      }
    }

    if (pointers.current.size === 0) {
      state.mode = 'none';
      state.moved = false;
      setDragging(false);
    } else if (pointers.current.size === 1) {
      // A pinch that loses one finger becomes a pan, not a jump.
      state.mode = scale > 1 ? 'pan' : 'swipe';
      state.startDistance = 0;
    }
  };

  /**
   * The backdrop dismisses the viewer — but only while the image is at fit
   * scale and no gesture just ended on it. A customer who has magnified into a
   * detail and drags slightly outside the image must not lose their place.
   */
  const onBackdropClick = () => {
    if (scale > 1) { resetView(); return; }
    onClose();
  };

  // ---- keyboard: every pointer affordance has a key ------------------------
  // A window listener rather than a JSX handler on the dialog, so the keys work
  // wherever focus happens to be — including inside the video element — and the
  // dialog itself stays a plain, non-interactive container.
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab' && dialogRef.current) {
        // Keep focus inside the modal while it is open.
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input, select, textarea, video, [tabindex]:not([tabindex="-1"])',
        );
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        return;
      }
      if (item?.kind !== 'image') return;
      switch (event.key) {
        case 'ArrowRight': event.preventDefault(); step(1); break;
        case 'ArrowLeft': event.preventDefault(); step(-1); break;
        case '+':
        case '=': event.preventDefault(); zoomBy(1); break;
        case '-':
        case '_': event.preventDefault(); zoomBy(-1); break;
        case '0': event.preventDefault(); resetView(); break;
        default: break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, step, zoomBy, resetView]);

  if (!item) return null;

  const position = media.length > 1 ? `${index + 1} of ${media.length}` : '';
  const cursor = item.kind !== 'image'
    ? undefined
    : scale > 1 ? (dragging ? 'grabbing' : 'grab') : limits.canZoom ? 'zoom-in' : 'default';

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Full-size product image"
      tabIndex={-1}
      className="fixed inset-0 z-[70] flex flex-col bg-black/90 p-3 outline-none sm:p-5"
      data-testid="product-image-lightbox"
    >
      {/* Backdrop. Sits under the chrome (z-10) so controls stay clickable. */}
      <button
        type="button"
        tabIndex={-1}
        aria-label="Dismiss full-size product image"
        onClick={onBackdropClick}
        className="absolute inset-0 h-full w-full cursor-zoom-out bg-transparent"
      />

      {/* ---- top chrome: position, source detail, close ---- */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-white" data-testid="lightbox-counter">
            {position || alt}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-white/70" data-testid="lightbox-resolution">
            {item.kind === 'image' ? describeZoom({ limits, scale }) : 'Video'}
          </p>
        </div>
        {/* No aria-label here on purpose: the accessible name comes from the
            visible text, so what a screen reader announces and what a voice
            control user has to say are the same words they can see. */}
        <button
          type="button"
          onClick={onClose}
          title="Close (Esc)"
          className="shrink-0 rounded-md bg-white px-3 py-1.5 text-xs font-bold text-[#0F1111] shadow hover:bg-slate-100"
          data-testid="lightbox-close"
        >
          ✕ Close
        </button>
      </div>

      {/* ---- stage: most of the viewport, with margins for the controls ---- */}
      <div className="relative z-10 mt-3 flex min-h-0 flex-1 items-stretch gap-2">
        {hasMultiple && (
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label="Previous image"
            className="w-9 shrink-0 self-center rounded-full bg-white/10 py-4 text-lg font-black text-white hover:bg-white/20 sm:w-10"
          >
            ‹
          </button>
        )}
        <div
          ref={stageRef}
          className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endGesture}
          onPointerCancel={endGesture}
          // The browser must not claim a pinch or a drag on the image; there is
          // nothing to scroll inside a modal whose page is already locked.
          style={{ touchAction: item.kind === 'image' ? 'none' : undefined }}
          data-testid="lightbox-stage"
        >
          {item.kind === 'image' ? (
            // eslint-disable-next-line @next/next/no-img-element -- the zoom surface deliberately loads the preserved original file at full resolution; the optimizer's largest derivative is what the fitted view already shows.
            <img
              src={item.src}
              alt={alt}
              draggable={false}
              fetchPriority="high"
              decoding="async"
              onLoad={onImageLoad}
              onError={() => setNatural(null)}
              style={{
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
                transformOrigin: 'center center',
                cursor,
                touchAction: 'none',
              }}
              className="max-h-full max-w-full select-none object-contain will-change-transform"
              data-testid="lightbox-image"
            />
          ) : (
            <ProductMediaVideo src={item.src} alt={alt} testId="lightbox-video" />
          )}

          {item.kind === 'image' && natural && limits.limitedBySource && (
            <p className="pointer-events-none absolute bottom-2 left-1/2 w-max max-w-[92%] -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-[10px] font-semibold text-white/90">
              This image is {natural.width} × {natural.height} — already shown at its full available detail.
            </p>
          )}
        </div>
        {hasMultiple && (
          <button
            type="button"
            onClick={() => step(1)}
            aria-label="Next image"
            className="w-9 shrink-0 self-center rounded-full bg-white/10 py-4 text-lg font-black text-white hover:bg-white/20 sm:w-10"
          >
            ›
          </button>
        )}
      </div>

      {/* ---- bottom chrome: magnification controls + thumbnail strip ---- */}
      <div className="relative z-10 mt-3 flex flex-col items-center gap-2">
        {item.kind === 'image' && (
          <div className="flex items-center gap-2" role="group" aria-label="Image zoom controls">
            <button
              type="button"
              onClick={() => zoomBy(-1)}
              disabled={scale <= 1}
              aria-label="Zoom out"
              className="h-8 w-8 rounded-full bg-white/10 text-sm font-black text-white hover:bg-white/20 disabled:opacity-40"
            >
              −
            </button>
            <span className="w-14 text-center text-[11px] font-bold text-white" data-testid="lightbox-zoom-level">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => zoomBy(1)}
              disabled={!limits.canZoom || scale >= limits.maxScale}
              aria-label="Zoom in"
              className="h-8 w-8 rounded-full bg-white/10 text-sm font-black text-white hover:bg-white/20 disabled:opacity-40"
            >
              +
            </button>
            <button
              type="button"
              onClick={resetView}
              disabled={scale <= 1}
              className="rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-white/20 disabled:opacity-40"
            >
              Reset
            </button>
            <span className="hidden text-[10px] text-white/60 sm:inline">
              Scroll or pinch to zoom · drag to pan{hasMultiple ? ' · swipe for the next image' : ''} · Esc to close
            </span>
          </div>
        )}

        {hasMultiple && (
          <div className="flex max-w-full gap-2 overflow-x-auto pb-1" role="group" aria-label="Full-size image thumbnails">
            {media.map((entry, at) => {
              const nth = media.slice(0, at + 1).filter((x) => x.kind === entry.kind).length;
              return (
                <button
                  key={`${entry.kind}:${entry.src}:${at}`}
                  type="button"
                  onClick={() => onIndexChange(at)}
                  aria-pressed={at === index}
                  aria-label={entry.kind === 'video'
                    ? `Play video ${nth} of ${videoCount} in full size`
                    : `View image ${nth} of ${imageCount} in full size`}
                  className={`relative h-12 w-12 shrink-0 overflow-hidden rounded border-2 bg-white ${at === index ? 'border-white' : 'border-white/30 hover:border-white/70'}`}
                >
                  {entry.kind === 'video' ? (
                    <span className="flex h-full w-full items-center justify-center bg-slate-900 text-[10px] font-bold text-white">▶</span>
                  ) : (
                    <SmartImage src={entry.src} alt="" fill sizes="48px" className="object-contain" />
                  )}
                </button>
              );
            })}
          </div>
        )}

      </div>
    </div>
  );
}
