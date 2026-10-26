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
// Layout follows the reference the storefront was designed
// against: a large, light, centred panel over a dimmed-but-visible
// page; a media tab row and a hairline divider across the top with
// the close control at the far right; the selected image large and
// contained on the left; the product title and a grid of small,
// consistently sized thumbnails on the right, the chosen one
// ringed in the marketplace teal. On narrow screens the same parts
// stack in reading order — image first, then title, then a
// horizontally scrollable thumbnail strip — and the panel goes
// full-bleed so nothing scrolls sideways.
//
// It sits at z-[300], above every piece of fixed page chrome (cart
// drawer 200, AI assistant 100, sticky headers 80–95, announcement
// bars 70), so nothing can ever cover the image a customer is
// inspecting.
//
// Magnification from the earlier viewer is retained — wheel, pinch,
// pan, keyboard — capped where the source's real detail ends, with
// the same honest wording when a small upload has none left.
// ============================================================

/** Two-finger travel that counts as a pinch rather than a jitter. */
const PINCH_SLOP_PX = 4;
/** Single-pointer travel that counts as a drag rather than a tap. */
const DRAG_SLOP_PX = 6;
/** Length of the open/close transition; the close resolves after it. */
const TRANSITION_MS = 190;

type MediaTab = 'images' | 'videos';
type Phase = 'entering' | 'open' | 'closing';

export interface ProductImageLightboxProps {
  /** Photos and videos, in display order (photos first). */
  media: ProductMediaItem[];
  /** Index into `media` to open on — the image the customer selected. */
  index: number;
  /** Product name: the title shown in the panel and the alt text. */
  alt: string;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

interface PositionedMedia {
  entry: ProductMediaItem;
  at: number;
}

export default function ProductImageLightbox({ media, index, alt, onIndexChange, onClose }: ProductImageLightboxProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeTimer = useRef<number | null>(null);
  const closingRef = useRef(false);

  const [phase, setPhase] = useState<Phase>('entering');
  // The parent owns the selection (the rail and the viewer must agree), but the
  // viewer also moves immediately on its own controls and reports upwards, so a
  // tap is never waiting on a round trip.
  const [current, setCurrent] = useState(index);
  const [tab, setTab] = useState<MediaTab>(media[index]?.kind === 'video' ? 'videos' : 'images');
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

  useEffect(() => { setCurrent(index); }, [index]);

  const goTo = useCallback((at: number) => {
    setCurrent(at);
    onIndexChange(at);
  }, [onIndexChange]);

  const item = media[current] ?? media[0] ?? null;
  const images = useMemo<PositionedMedia[]>(
    () => media.map((entry, at) => ({ entry, at })).filter((x) => x.entry.kind === 'image'),
    [media],
  );
  const videos = useMemo<PositionedMedia[]>(
    () => media.map((entry, at) => ({ entry, at })).filter((x) => x.entry.kind === 'video'),
    [media],
  );
  const activeList = tab === 'images' ? images : videos;
  const position = Math.max(0, activeList.findIndex((x) => x.at === current));
  const hasMultipleInTab = activeList.length > 1;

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

  useEffect(() => { resetView(); }, [current, resetView]);

  // The open half of the transition: mount painted at scale/opacity 0, then one
  // frame later the panel eases in.
  useEffect(() => {
    const raf = requestAnimationFrame(() => setPhase('open'));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
  }, []);

  /**
   * Close with the exit transition played first. Customers who have asked for
   * reduced motion get an immediate close — an animation they cannot perceive
   * is only a delay.
   */
  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    const reduced = typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { onClose(); return; }
    closingRef.current = true;
    setPhase('closing');
    closeTimer.current = window.setTimeout(onClose, TRANSITION_MS);
  }, [onClose]);

  // ---- Escape -------------------------------------------------------------
  useEscapeToClose(true, requestClose);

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

  // ---- preload the neighbouring images so stepping is instant --------------
  useEffect(() => {
    if (typeof window === 'undefined' || activeList.length < 2) return;
    for (const step of [-1, 1]) {
      const neighbour = activeList[(position + step + activeList.length) % activeList.length];
      if (neighbour?.entry.kind === 'image') {
        const preload = new window.Image();
        preload.src = neighbour.entry.src;
      }
    }
  }, [position, activeList]);

  const step = useCallback((direction: 1 | -1) => {
    if (activeList.length < 2) return;
    goTo(activeList[(position + direction + activeList.length) % activeList.length].at);
  }, [activeList, position, goTo]);

  const switchTab = useCallback((next: MediaTab) => {
    if (next === tab) return;
    const list = next === 'images' ? images : videos;
    setTab(next);
    if (list.length) goTo(list[0].at);
  }, [tab, images, videos, goTo]);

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
    requestClose();
  };

  // ---- keyboard: every pointer affordance has a key ------------------------
  // A window listener rather than a JSX handler on the panel, so the keys work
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
      // On a tab, the arrow keys move between tabs, as the tab pattern expects;
      // anywhere else they step through the media of the open tab.
      const onTab = (document.activeElement as HTMLElement | null)?.getAttribute?.('role') === 'tab';
      if (onTab && (event.key === 'ArrowLeft' || event.key === 'ArrowRight') && videos.length > 0) {
        event.preventDefault();
        const next: MediaTab = tab === 'images' ? 'videos' : 'images';
        switchTab(next);
        document.getElementById(`lightbox-tab-${next}`)?.focus();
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
  }, [item, step, zoomBy, resetView, switchTab, tab, videos.length]);

  if (!item) return null;

  const counterLine = [
    hasMultipleInTab ? `${tab === 'images' ? 'Image' : 'Video'} ${position + 1} of ${activeList.length}` : '',
    item.kind === 'image' ? describeZoom({ limits, scale }) : 'Video',
  ].filter(Boolean).join(' · ');

  const cursor = item.kind !== 'image'
    ? undefined
    : scale > 1 ? (dragging ? 'grabbing' : 'grab') : limits.canZoom ? 'zoom-in' : 'default';

  const settled = phase === 'open';

  return (
    <div
      className={`fixed inset-0 z-[300] flex items-center justify-center p-0 transition-opacity duration-200 ease-out motion-reduce:transition-none sm:p-6 lg:px-14 lg:py-10 ${settled ? 'opacity-100' : 'opacity-0'}`}
      data-testid="product-image-lightbox"
      data-phase={phase}
    >
      {/* Dimmed backdrop: the product page stays visible behind the panel. */}
      <button
        type="button"
        tabIndex={-1}
        aria-label="Dismiss full-size product image"
        onClick={onBackdropClick}
        className="absolute inset-0 h-full w-full cursor-zoom-out bg-slate-900/55"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Full-size product image"
        tabIndex={-1}
        className={`relative flex h-dvh w-full max-w-[1680px] flex-col overflow-hidden bg-white shadow-2xl outline-none transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none sm:h-[min(88dvh,940px)] sm:rounded-lg ${settled ? 'scale-100 opacity-100' : 'scale-[0.98] opacity-0'}`}
      >
        {/* ---- header: media tabs over a hairline, close at the far right ---- */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#E3E6E6] pl-5 pr-2 sm:pl-10">
          <div role="tablist" aria-label="Product media" className="flex items-stretch gap-7">
            {videos.length > 0 && (
              <button
                type="button"
                role="tab"
                id="lightbox-tab-videos"
                aria-selected={tab === 'videos'}
                aria-controls="lightbox-panel"
                tabIndex={tab === 'videos' ? 0 : -1}
                onClick={() => switchTab('videos')}
                className={`relative py-4 text-[13px] font-semibold uppercase tracking-[0.08em] transition-colors ${tab === 'videos' ? 'text-[#0F1111]' : 'text-[#565959] hover:text-[#0F1111]'}`}
              >
                Videos
                {tab === 'videos' && <span aria-hidden="true" className="absolute inset-x-0 -bottom-px h-[3px] rounded-t-full bg-[#007185]" />}
              </button>
            )}
            <button
              type="button"
              role="tab"
              id="lightbox-tab-images"
              aria-selected={tab === 'images'}
              aria-controls="lightbox-panel"
              tabIndex={tab === 'images' ? 0 : -1}
              onClick={() => switchTab('images')}
              className={`relative py-4 text-[13px] font-semibold uppercase tracking-[0.08em] transition-colors ${tab === 'images' ? 'text-[#0F1111]' : 'text-[#565959] hover:text-[#0F1111]'}`}
            >
              Images
              {tab === 'images' && <span aria-hidden="true" className="absolute inset-x-0 -bottom-px h-[3px] rounded-t-full bg-[#007185]" />}
            </button>
          </div>
          {/* Icon-only, 44px target: visible and reachable at every breakpoint. */}
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close"
            title="Close (Esc)"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[#0F1111] transition hover:bg-slate-100 hover:text-[#C7511F]"
            data-testid="lightbox-close"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </div>

        {/* ---- body: large contained image, then title + thumbnails ----------
             DOM order is the mobile order (image, title, strip); from `md` up
             the same two blocks sit side by side, image left. */}
        <div
          id="lightbox-panel"
          role="tabpanel"
          aria-labelledby={`lightbox-tab-${tab}`}
          className="flex min-h-0 flex-1 flex-col md:flex-row"
        >
          <div
            ref={stageRef}
            className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden bg-white p-3 sm:p-6"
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
                }}
                className="max-h-full max-w-full select-none object-contain will-change-transform"
                data-testid="lightbox-image"
              />
            ) : (
              <ProductMediaVideo src={item.src} alt={alt} testId="lightbox-video" />
            )}

            {hasMultipleInTab && (
              <>
                <button
                  type="button"
                  onClick={() => step(-1)}
                  onPointerDown={(event) => event.stopPropagation()}
                  onPointerUp={(event) => event.stopPropagation()}
                  aria-label="Previous image"
                  className="absolute left-2 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-[#D5D9D9] bg-white/90 text-[#0F1111] shadow-sm transition hover:bg-white sm:left-3"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
                </button>
                <button
                  type="button"
                  onClick={() => step(1)}
                  onPointerDown={(event) => event.stopPropagation()}
                  onPointerUp={(event) => event.stopPropagation()}
                  aria-label="Next image"
                  className="absolute right-2 top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-[#D5D9D9] bg-white/90 text-[#0F1111] shadow-sm transition hover:bg-white sm:right-3"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
                </button>
              </>
            )}

            {item.kind === 'image' && natural && limits.limitedBySource && (
              <p className="pointer-events-none absolute bottom-3 left-1/2 w-max max-w-[70%] -translate-x-1/2 rounded-full bg-[#0F1111]/75 px-3 py-1 text-[10px] font-semibold text-white">
                This image is {natural.width} × {natural.height} — already shown at its full available detail.
              </p>
            )}

            {item.kind === 'image' && limits.canZoom && (
              <div
                className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full border border-[#D5D9D9] bg-white/95 px-1.5 py-1 shadow-sm"
                role="group"
                aria-label="Image zoom controls"
                onPointerDown={(event) => event.stopPropagation()}
                onPointerUp={(event) => event.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => zoomBy(-1)}
                  disabled={scale <= 1}
                  aria-label="Zoom out"
                  className="h-7 w-7 rounded-full text-sm font-black text-[#0F1111] hover:bg-slate-100 disabled:opacity-40"
                >
                  −
                </button>
                <span className="w-11 text-center text-[11px] font-bold text-[#0F1111]" data-testid="lightbox-zoom-level">
                  {Math.round(scale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => zoomBy(1)}
                  disabled={!limits.canZoom || scale >= limits.maxScale}
                  aria-label="Zoom in"
                  className="h-7 w-7 rounded-full text-sm font-black text-[#0F1111] hover:bg-slate-100 disabled:opacity-40"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={resetView}
                  disabled={scale <= 1}
                  className="rounded-full px-2 py-1 text-[10px] font-bold text-[#007185] hover:bg-slate-100 disabled:opacity-40"
                >
                  Reset
                </button>
              </div>
            )}
          </div>

          <aside className="flex w-full shrink-0 flex-col gap-4 border-t border-[#E3E6E6] p-4 sm:p-5 md:w-[340px] md:border-l md:border-t-0 md:p-6 lg:w-[380px]">
            <h2 className="text-base font-medium leading-snug text-[#0F1111] lg:text-lg" data-testid="lightbox-title">
              {alt}
            </h2>
            <p className="-mt-3 text-[11px] leading-relaxed text-[#565959]" data-testid="lightbox-counter">
              {counterLine}
            </p>

            <div
              className="flex gap-3 overflow-x-auto pb-1 md:grid md:grid-cols-4 md:overflow-visible md:pb-0"
              role="group"
              aria-label={tab === 'images' ? 'Product image thumbnails' : 'Product video thumbnails'}
              data-testid="lightbox-thumbs"
            >
              {activeList.map(({ entry, at }, nth) => (
                <button
                  key={`${entry.kind}:${entry.src}:${at}`}
                  type="button"
                  onClick={() => goTo(at)}
                  aria-pressed={at === current}
                  aria-label={entry.kind === 'video'
                    ? `Play video ${nth + 1} of ${activeList.length} in full size`
                    : `View image ${nth + 1} of ${activeList.length} in full size`}
                  className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-sm bg-white transition ${at === current ? 'border-2 border-[#007185]' : 'border border-[#D5D9D9] hover:border-[#007185]'}`}
                >
                  {entry.kind === 'video' ? (
                    <span className="flex h-full w-full items-center justify-center bg-slate-900 text-[10px] font-bold text-white">▶</span>
                  ) : (
                    <SmartImage src={entry.src} alt="" fill sizes="64px" className="object-contain p-1" />
                  )}
                </button>
              ))}
            </div>

            <p className="mt-auto hidden text-[10px] leading-relaxed text-[#565959] md:block">
              Scroll or pinch to zoom · drag to pan{hasMultipleInTab ? ' · swipe or use the arrow keys to step' : ''} · Esc to close
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
