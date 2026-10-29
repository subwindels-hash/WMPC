'use client';

import {
  useCallback, useEffect, useMemo, useRef, useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import {
  DEFAULT_PROMOTIONAL_CAROUSEL,
  isExternalDestination,
  normalizePromotionalCarousel,
  readableTextColor,
  type PromotionalCard,
  type PromotionalCarouselConfig,
} from './promotionalCarousel.types';

// ============================================================
// Windels Marketplace — mixed image/video promotional carousel.
//
// Placement is intentionally inside the existing More products wrapper in
// MarketplaceHome. This component is web-only and is never imported by the
// native app. Cards come from the sanitized public homepage config, with a
// local starter set only when the storefront API has not supplied config.
//
// Playback rules:
//  • manual video cards download no video bytes until their poster has loaded
//    and a visitor presses play;
//  • muted-autoplay cards start silently only while visible, only when the
//    section/document is visible, only when reduced motion is off, and only
//    when no other carousel video owns playback;
//  • every video pauses when its card or the section leaves the viewport;
//  • failed playback falls back to the poster and readable campaign copy.
// ============================================================

type ControlIconName = 'play' | 'pause' | 'volume' | 'volumeOff' | 'captions' | 'expand';

function ControlIcon({ name, className = 'h-4 w-4' }: { name: ControlIconName; className?: string }) {
  const paths: Record<ControlIconName, ReactNode> = {
    play: <path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none" />,
    pause: <><rect x="7" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none" /><rect x="13.5" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none" /></>,
    volume: <><path d="M5 10v4h3l4 3V7l-4 3H5Z" /><path d="M15 9.5a3.5 3.5 0 0 1 0 5M17.5 7a7 7 0 0 1 0 10" /></>,
    volumeOff: <><path d="M5 10v4h3l4 3V7l-4 3H5Z" /><path d="m16 10 4 4m0-4-4 4" /></>,
    captions: <><rect x="3.5" y="6" width="17" height="12" rx="2.5" /><path d="M9 11a2 2 0 1 0 0 2M17 11a2 2 0 1 0 0 2" /></>,
    expand: <><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function safeStop(video: HTMLVideoElement | null): void {
  if (!video) return;
  try {
    video.pause();
  } catch {
    // Some test/embedded webviews throw when a media element has no source.
  }
}

interface PromotionalCarouselCardProps {
  card: PromotionalCard;
  preview?: boolean;
  visible?: boolean;
  sectionVisible?: boolean;
  activeVideoId?: string | null;
  autoPlayId?: string | null;
  reducedMotion?: boolean;
  onRequestPlayback?: (id: string) => void;
  onPlaybackChange?: (id: string, playing: boolean) => void;
}

/** A single campaign card. Exported for the admin's pre-publication preview. */
export function PromotionalCarouselCard({
  card,
  preview = false,
  visible = true,
  sectionVisible = true,
  activeVideoId = null,
  autoPlayId = null,
  reducedMotion = false,
  onRequestPlayback = () => undefined,
  onPlaybackChange = () => undefined,
}: PromotionalCarouselCardProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const posterRef = useRef<HTMLImageElement>(null);
  const mediaRef = useRef<HTMLDivElement>(null);
  const loadedSourceRef = useRef<string | null>(null);
  const isVideoCard = card.type !== 'image';
  const isVideo = isVideoCard && !preview;
  const isAutoplay = isVideo && card.type === 'muted_autoplay';
  const textColor = readableTextColor(card.backgroundColor);
  const darkText = textColor === '#111827';

  const [posterReady, setPosterReady] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const [mediaArmed, setMediaArmed] = useState(false);
  const [wantsPlay, setWantsPlay] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackFailed, setPlaybackFailed] = useState(false);
  const [isMuted, setIsMuted] = useState(card.muted || isAutoplay);
  const [volume, setVolume] = useState(1);
  const [captionsOn, setCaptionsOn] = useState(false);

  const ownsPlayback = activeVideoId === null || activeVideoId === card.id;
  const canAutoplay = Boolean(
    isAutoplay && visible && sectionVisible && !reducedMotion
    && autoPlayId === card.id && ownsPlayback && !playbackFailed,
  );
  const shouldAttachSource = Boolean(
    isVideo && posterReady && visible && (mediaArmed || canAutoplay),
  );

  // A cached poster can finish before React attaches onLoad. This is also the
  // gate that prevents a video request from starting before poster paint.
  useEffect(() => {
    if (!isVideoCard) return;
    setPosterReady(false);
    setPosterFailed(false);
    const node = posterRef.current;
    if (node?.complete) setPosterReady(node.naturalWidth > 0);
  }, [card.posterUrl, isVideoCard]);

  // React sets the src only for visible, poster-ready videos. Calling load()
  // once on that transition keeps preload="none" honest for manual cards.
  useEffect(() => {
    if (!shouldAttachSource) {
      loadedSourceRef.current = null;
      return;
    }
    const video = videoRef.current;
    if (!video || loadedSourceRef.current === card.videoUrl) return;
    loadedSourceRef.current = card.videoUrl;
    try {
      video.load();
    } catch {
      // jsdom does not implement media loading; real browsers do.
    }
  }, [shouldAttachSource, card.videoUrl]);

  useEffect(() => {
    if (!isVideo) return;
    const video = videoRef.current;
    if (!video) return;
    video.muted = isAutoplay ? true : isMuted;
    video.volume = volume;
    video.loop = card.loop;
    video.playsInline = true;
    const track = video.textTracks?.[0];
    if (track) track.mode = captionsOn ? 'showing' : 'hidden';
  }, [isVideo, isAutoplay, isMuted, volume, card.loop, captionsOn, shouldAttachSource]);

  useEffect(() => {
    if (!canAutoplay && !wantsPlay) return;
    if (!shouldAttachSource || playbackFailed || !wantsPlay) return;
    if (!ownsPlayback) {
      safeStop(videoRef.current);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    try {
      const result = video.play();
      if (result && typeof (result as Promise<void>).then === 'function') {
        void (result as Promise<void>).then(() => {
          setIsPlaying(true);
          onPlaybackChange(card.id, true);
        }).catch(() => {
          setPlaybackFailed(true);
          setIsPlaying(false);
          onPlaybackChange(card.id, false);
        });
      } else {
        setIsPlaying(true);
        onPlaybackChange(card.id, true);
      }
    } catch {
      setPlaybackFailed(true);
      setIsPlaying(false);
      onPlaybackChange(card.id, false);
    }
  }, [canAutoplay, shouldAttachSource, wantsPlay, playbackFailed, ownsPlayback, card.id, onPlaybackChange]);

  // Off-screen, hidden-tab, section-exit and single-owner enforcement.
  useEffect(() => {
    if (!isVideo || (visible && sectionVisible)) return;
    safeStop(videoRef.current);
    setIsPlaying(false);
    setWantsPlay(false);
    if (isAutoplay) setIsMuted(true);
    onPlaybackChange(card.id, false);
  }, [isVideo, visible, sectionVisible, isAutoplay, card.id, onPlaybackChange]);

  useEffect(() => {
    if (!isVideo || activeVideoId === null || activeVideoId === card.id) return;
    safeStop(videoRef.current);
    setIsPlaying(false);
    setWantsPlay(false);
    onPlaybackChange(card.id, false);
  }, [isVideo, activeVideoId, card.id, onPlaybackChange]);

  useEffect(() => {
    if (!canAutoplay || wantsPlay) return;
    setWantsPlay(true);
  }, [canAutoplay, wantsPlay]);

  // When a card scrolls away, a hidden tab regains focus, or playback loses
  // ownership, the source is detached. Capture the node so cleanup can pause
  // and release it even after React has removed the <video> from the DOM.
  useEffect(() => {
    if (!shouldAttachSource) return;
    const video = videoRef.current;
    return () => {
      if (!video) return;
      safeStop(video);
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        // Resource cleanup is best-effort in embedded browsers.
      }
    };
  }, [shouldAttachSource, card.videoUrl]);

  useEffect(() => () => {
    const video = videoRef.current;
    if (!video) return;
    safeStop(video);
    video.removeAttribute('src');
    try {
      video.load();
    } catch {
      // Resource cleanup is best-effort in embedded browsers.
    }
  }, []);

  const requestPlay = () => {
    if (!isVideo) return;
    setPlaybackFailed(false);
    setMediaArmed(true);
    setWantsPlay(true);
    onRequestPlayback(card.id);
  };

  const pause = () => {
    safeStop(videoRef.current);
    setIsPlaying(false);
    setWantsPlay(false);
    onPlaybackChange(card.id, false);
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (videoRef.current) videoRef.current.muted = next;
  };

  const changeVolume = (next: number) => {
    setVolume(next);
    setIsMuted(next === 0);
    if (videoRef.current) {
      videoRef.current.volume = next;
      videoRef.current.muted = next === 0;
    }
  };

  const toggleCaptions = () => {
    const next = !captionsOn;
    setCaptionsOn(next);
    const track = videoRef.current?.textTracks?.[0];
    if (track) track.mode = next ? 'showing' : 'hidden';
  };

  const toggleFullscreen = async () => {
    const target = mediaRef.current;
    const video = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    try {
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        await document.exitFullscreen?.();
      } else if (target?.requestFullscreen) {
        await target.requestFullscreen();
      } else {
        video?.webkitEnterFullscreen?.();
      }
    } catch {
      // Fullscreen can be denied by browser policy; inline playback remains.
    }
  };

  const destinationIsExternal = isExternalDestination(card.destination);
  const destinationLabel = `Open ${card.headline} promotion`;
  const destinationClass = 'absolute inset-0 z-10 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-current';
  const destinationLink = destinationIsExternal ? (
    <a href={card.destination} target="_blank" rel="noopener noreferrer" aria-label={destinationLabel} className={destinationClass}>
      <span className="sr-only">{destinationLabel}</span>
    </a>
  ) : (
    <Link href={card.destination} aria-label={destinationLabel} className={destinationClass}>
      <span className="sr-only">{destinationLabel}</span>
    </Link>
  );

  const badge = preview
    ? (isVideoCard ? 'Video preview' : 'Image preview')
    : card.type === 'image' ? 'Image offer' : card.type === 'video' ? 'Video' : 'Silent video';

  return (
    <article
      className="relative isolate h-[350px] overflow-hidden rounded-2xl border border-black/5 shadow-sm"
      style={{ backgroundColor: card.backgroundColor, color: textColor }}
      data-promo-card-type={card.type}
    >
      <div className="relative z-0 flex h-[42%] flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="max-w-[75%] text-[10px] font-black uppercase tracking-[0.16em] opacity-75">{card.intro}</p>
          <span className="pointer-events-none rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide" style={{ backgroundColor: darkText ? 'rgba(17,24,39,.09)' : 'rgba(255,255,255,.2)' }}>
            {badge}
          </span>
        </div>
        <h3 className="mt-2 max-w-[95%] text-[1.45rem] font-black leading-[1.04] tracking-tight sm:text-[1.55rem]">
          {card.headline}
        </h3>
        <div className="mt-auto flex items-end justify-between gap-2">
          {card.offer && (
            <span className="rounded-full px-2.5 py-1 text-[10px] font-extrabold" style={{ backgroundColor: darkText ? 'rgba(17,24,39,.09)' : 'rgba(255,255,255,.2)' }}>
              {card.offer}
            </span>
          )}
          <span className="pointer-events-none ml-auto text-[10px] font-black underline decoration-2 underline-offset-4">
            {card.ctaLabel} →
          </span>
        </div>
      </div>

      {/* The full-card destination link paints at z-10, so anything interactive
          inside this wrapper has to live in a stacking context above it: a z-0
          wrapper trapped the play button and the mute/captions bar underneath the
          invisible link, and clicking "Play" navigated to the campaign instead.
          The wrapper itself stays pointer-events-none so a click on the media
          still reaches the link; only the controls opt back in. */}
      <div
        ref={mediaRef}
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[58%] overflow-hidden bg-black/5"
        style={{ backgroundImage: `linear-gradient(to bottom, ${card.backgroundColor} 0%, transparent 20%)` }}
      >
        {(card.type === 'image' || preview) ? (
          // eslint-disable-next-line @next/next/no-img-element -- campaign media may be a private /uploads URL or external HTTPS URL.
          <img
            src={card.type === 'image' ? card.imageUrl : card.posterUrl}
            alt={card.imageAlt}
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <>
            {!posterFailed ? (
              // Poster paints first and remains as the visible fallback.
              // eslint-disable-next-line @next/next/no-img-element -- poster may be a private /uploads URL or external HTTPS URL.
              <img
                ref={posterRef}
                data-testid={`promo-poster-${card.id}`}
                src={card.posterUrl}
                alt={playbackFailed ? card.imageAlt : ''}
                aria-hidden={!playbackFailed}
                className={`h-full w-full object-cover transition-opacity duration-300 ${isPlaying ? 'opacity-0' : 'opacity-100'}`}
                loading="lazy"
                decoding="async"
                onLoad={() => setPosterReady(true)}
                onError={() => { setPosterFailed(true); setPosterReady(true); }}
              />
            ) : (
              <div className="flex h-full items-center justify-center px-4 text-center text-xs font-semibold" role="img" aria-label={card.imageAlt}>
                {card.imageAlt}
              </div>
            )}

            {!playbackFailed && shouldAttachSource && (
              <video
                ref={videoRef}
                data-testid={`promo-video-${card.id}`}
                className={`absolute inset-0 h-full w-full bg-black object-cover ${isPlaying ? 'opacity-100' : 'opacity-0'}`}
                src={card.videoUrl}
                poster={card.posterUrl}
                preload={isAutoplay ? 'metadata' : 'none'}
                muted={isAutoplay || isMuted}
                playsInline
                loop={card.loop}
                controls={false}
                aria-label={`${card.headline} promotional video`}
                onPlay={() => { setIsPlaying(true); onPlaybackChange(card.id, true); }}
                onPause={() => { setIsPlaying(false); onPlaybackChange(card.id, false); }}
                onEnded={() => { if (!card.loop) { setIsPlaying(false); setWantsPlay(false); onPlaybackChange(card.id, false); } }}
                onError={() => { setPlaybackFailed(true); setIsPlaying(false); setWantsPlay(false); onPlaybackChange(card.id, false); }}
              >
                {/* A native captions track is always present for assistive
                    technology. When the admin has not supplied captions it is
                    an intentionally empty WebVTT file and stays hidden. */}
                <track
                  kind="captions"
                  src={card.captionsUrl || '/media/promotional-carousel/empty.vtt'}
                  srcLang="en"
                  label={card.captionsLabel || 'Captions'}
                />
              </video>
            )}

            {playbackFailed && (
              <p className="absolute inset-x-3 bottom-14 z-20 rounded-lg bg-black/70 px-2 py-1 text-center text-[10px] font-semibold text-white" role="status">
                Video unavailable — campaign preview shown
              </p>
            )}

            {!isPlaying && (
              <button
                type="button"
                onClick={requestPlay}
                className="pointer-events-auto absolute left-1/2 top-1/2 z-20 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/92 text-slate-900 shadow-xl ring-1 ring-black/10 transition hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                aria-label={`Play ${card.headline} promotional video`}
              >
                <ControlIcon name="play" className="ml-0.5 h-6 w-6" />
              </button>
            )}

            {card.showControls && (
              <div className="pointer-events-auto absolute inset-x-2 bottom-2 z-20 flex items-center gap-1 rounded-xl bg-slate-950/78 p-1 text-white shadow-lg backdrop-blur-sm">
                <button
                  type="button"
                  onClick={isPlaying ? pause : requestPlay}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                  aria-label={`${isPlaying ? 'Pause' : 'Play'} ${card.headline} video`}
                >
                  <ControlIcon name={isPlaying ? 'pause' : 'play'} />
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                  aria-label={`${isMuted ? 'Unmute' : 'Mute'} ${card.headline} video`}
                  aria-pressed={isMuted}
                >
                  <ControlIcon name={isMuted ? 'volumeOff' : 'volume'} />
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(event) => changeVolume(Number(event.target.value))}
                  className="h-1 w-10 cursor-pointer accent-white sm:w-12"
                  aria-label={`Volume for ${card.headline} video`}
                />
                {card.captionsUrl && (
                  <button
                    type="button"
                    onClick={toggleCaptions}
                    className="ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                    aria-label={`${captionsOn ? 'Turn off' : 'Turn on'} captions for ${card.headline} video`}
                    aria-pressed={captionsOn}
                  >
                    <ControlIcon name="captions" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  className={`${card.captionsUrl ? '' : 'ml-auto'} flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white`}
                  aria-label={`View ${card.headline} video in full screen`}
                >
                  <ControlIcon name="expand" />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {!preview && destinationLink}
    </article>
  );
}

interface PromotionalCarouselProps {
  /** Sanitized `homepages.config.promotionalCarousel` from the public API. */
  config?: unknown;
  loading?: boolean;
}

export default function PromotionalCarousel({ config, loading = false }: PromotionalCarouselProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const [sectionVisible, setSectionVisible] = useState(true);
  const [documentVisible, setDocumentVisible] = useState(true);
  const [visibleIds, setVisibleIds] = useState<Set<string>>(() => new Set());
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const hasServerConfig = Boolean(
    config && typeof config === 'object' && !Array.isArray(config)
    && Array.isArray((config as { cards?: unknown }).cards),
  );
  const normalizedConfig = useMemo(() => normalizePromotionalCarousel(config), [config]);
  const carousel: PromotionalCarouselConfig = hasServerConfig ? normalizedConfig : DEFAULT_PROMOTIONAL_CAROUSEL;
  const cards = carousel.cards;
  const playbackSectionVisible = sectionVisible && documentVisible;
  const autoPlayId = useMemo(
    () => cards.find((card) => card.type === 'muted_autoplay' && visibleIds.has(card.id))?.id ?? null,
    [cards, visibleIds],
  );

  const handleRequestPlayback = useCallback((id: string) => setActiveVideoId(id), []);
  const handlePlaybackChange = useCallback((id: string, playing: boolean) => {
    setActiveVideoId((current) => (playing ? id : current === id ? null : current));
  }, []);

  useEffect(() => {
    const query = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    if (!query) return;
    const update = () => setReducedMotion(query.matches);
    update();
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', update);
      return () => query.removeEventListener('change', update);
    }
    query.addListener(update);
    return () => query.removeListener(update);
  }, []);

  useEffect(() => {
    const update = () => setDocumentVisible(typeof document === 'undefined' || !document.hidden);
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof IntersectionObserver === 'undefined') {
      setSectionVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setSectionVisible(Boolean(entry?.isIntersecting)), { threshold: 0 });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setActiveVideoId(null);
    const rail = railRef.current;
    if (!rail || typeof IntersectionObserver === 'undefined') {
      setVisibleIds(new Set(cards.map((card) => card.id)));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      setVisibleIds((current) => {
        const next = new Set(current);
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.promoCardId;
          if (!id) continue;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.3) next.add(id);
          else next.delete(id);
        }
        return next;
      });
    }, { root: rail, threshold: [0, 0.3, 0.75] });
    rail.querySelectorAll('[data-promo-card-id]').forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [cards]);

  const updateScrollState = useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    setCanScrollLeft(rail.scrollLeft > 4);
    setCanScrollRight(rail.scrollLeft + rail.clientWidth < rail.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    updateScrollState();
    rail.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateScrollState) : null;
    observer?.observe(rail);
    return () => {
      rail.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
      observer?.disconnect();
    };
  }, [cards.length, updateScrollState]);

  const scroll = (direction: -1 | 1) => {
    const rail = railRef.current;
    if (!rail) return;
    const firstCard = rail.querySelector('[data-promo-card-id]') as HTMLElement | null;
    const width = firstCard?.offsetWidth || 260;
    rail.scrollBy({ left: direction * (width + 12) * 2, behavior: reducedMotion || prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  const onNavigationKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const rail = railRef.current;
    if (!rail) return;
    const amount = Math.max(220, rail.clientWidth * 0.75);
    const behavior: ScrollBehavior = reducedMotion || prefersReducedMotion() ? 'auto' : 'smooth';
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      rail.scrollBy({ left: amount, behavior });
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      rail.scrollBy({ left: -amount, behavior });
    } else if (event.key === 'Home') {
      event.preventDefault();
      rail.scrollTo({ left: 0, behavior });
    } else if (event.key === 'End') {
      event.preventDefault();
      rail.scrollTo({ left: rail.scrollWidth, behavior });
    } else if (event.key === 'PageDown' || event.key === 'PageUp') {
      event.preventDefault();
      rail.scrollBy({ left: event.key === 'PageDown' ? rail.clientWidth : -rail.clientWidth, behavior });
    }
  };

  if (!loading && cards.length === 0) return null;

  return (
    <section
      ref={sectionRef}
      aria-labelledby="promotional-carousel-heading"
      aria-busy={loading}
      className="min-h-[420px] min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"
      data-testid="promotional-carousel"
    >
      <header className="mb-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="promotional-carousel-heading" className="text-sm font-extrabold text-slate-900">{carousel.sectionTitle}</h2>
          <p className="mt-0.5 truncate text-[10px] text-slate-500">{carousel.sectionSubtitle}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-label="Scroll promotions left"
            onClick={() => scroll(-1)}
            onKeyDown={onNavigationKeyDown}
            disabled={!canScrollLeft}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-lg text-slate-700 shadow-sm transition hover:border-primary-300 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600 disabled:opacity-35"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Scroll promotions right"
            onClick={() => scroll(1)}
            onKeyDown={onNavigationKeyDown}
            disabled={!canScrollRight}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-lg text-slate-700 shadow-sm transition hover:border-primary-300 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600 disabled:opacity-35"
          >
            ›
          </button>
        </div>
      </header>

      {loading ? (
        <div className="flex h-[350px] gap-3 overflow-hidden" role="status" aria-label="Loading promotional campaigns">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="h-full w-[78vw] max-w-[300px] shrink-0 animate-pulse rounded-2xl bg-slate-100 sm:w-[260px] lg:w-[clamp(220px,18.5vw,272px)]" />
          ))}
          <span className="sr-only">Loading promotional campaigns</span>
        </div>
      ) : (
        <div
          ref={railRef}
          role="region"
          aria-label="Promotional campaigns. Focus the arrow buttons for keyboard scrolling, or scroll horizontally with a trackpad or touch."
          className="flex min-w-0 snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:thin]"
        >
          {cards.map((card) => (
            <div
              key={card.id}
              data-promo-card-id={card.id}
              className="w-[78vw] max-w-[300px] shrink-0 snap-start sm:w-[260px] lg:w-[clamp(220px,18.5vw,272px)] xl:w-[272px] 2xl:w-[280px]"
            >
              <PromotionalCarouselCard
                card={card}
                visible={visibleIds.has(card.id)}
                sectionVisible={playbackSectionVisible}
                activeVideoId={activeVideoId}
                autoPlayId={autoPlayId}
                reducedMotion={reducedMotion}
                onRequestPlayback={handleRequestPlayback}
                onPlaybackChange={handlePlaybackChange}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
