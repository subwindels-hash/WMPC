'use client';

/**
 * Draws a saved slider. The live site and the editor preview use this one
 * component, so what is previewed is what gets published. Passing `device`
 * fixes the desktop, tablet or mobile values regardless of the window size.
 */
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import type { Device } from '@/components/homepage-builder/types';
import type { PerDevice, Point, PublicSlider } from './types';

type PublicSlide = PublicSlider['slides'][number];
export type MoveBlock = (slideId: string, block: 'text' | 'button', to: Point) => void;

const FONTS = { '': undefined, system: 'system-ui, sans-serif', serif: 'Georgia, "Times New Roman", serif', mono: 'ui-monospace, monospace' } as const;
const HEADING_SIZE: PerDevice<string> = { desktop: '2.5rem', tablet: '2rem', mobile: '1.5rem' };

/** Values that differ by screen size, chosen by CSS so server HTML is already right. */
function byScreen(name: string, values: PerDevice<string | number>, device?: Device) {
  const pick = (d: Device) => values[device ?? d];
  return { [`--${name}-d`]: pick('desktop'), [`--${name}-t`]: pick('tablet'), [`--${name}-m`]: pick('mobile') } as CSSProperties;
}
const map = <T, R>(v: PerDevice<T>, fn: (value: T) => R): PerDevice<R> => ({ desktop: fn(v.desktop), tablet: fn(v.tablet), mobile: fn(v.mobile) });

// Written out in full so the class names exist at build time.
const ROOT_VARS = '[--h:var(--h-m)] md:[--h:var(--h-t)] xl:[--h:var(--h-d)] [--pv:var(--pv-m)] md:[--pv:var(--pv-t)] xl:[--pv:var(--pv-d)] [--hs:var(--hs-m)] md:[--hs:var(--hs-t)] xl:[--hs:var(--hs-d)]';
const TEXT_VARS = '[--x:var(--x-m)] md:[--x:var(--x-t)] xl:[--x:var(--x-d)] [--y:var(--y-m)] md:[--y:var(--y-t)] xl:[--y:var(--y-d)] [--w:var(--w-m)] md:[--w:var(--w-t)] xl:[--w:var(--w-d)]';
const FOCUS_VARS = '[--fx:var(--fx-m)] md:[--fx:var(--fx-t)] xl:[--fx:var(--fx-d)] [--fy:var(--fy-m)] md:[--fy:var(--fy-t)] xl:[--fy:var(--fy-d)]';

const MOTION = `
@keyframes wmpc-slide-fade { from { opacity: 0 } }
@keyframes wmpc-slide-rise { from { opacity: 0; translate: 0 18px } }
@keyframes wmpc-slide-zoom { from { opacity: 0; scale: .92 } }
@media (prefers-reduced-motion: reduce) { [data-slider] * { animation: none !important; transition: none !important } }`;

const place = (position: PerDevice<Point>, device?: Device) => ({
  ...byScreen('x', map(position, (p) => `${p.x}%`), device),
  ...byScreen('y', map(position, (p) => `${p.y}%`), device),
});
/** Keeps the block inside the slide at every position from 0% to 100%. */
const PLACED: CSSProperties = { position: 'absolute', left: 'var(--x)', top: 'var(--y)', transform: 'translate(calc(var(--x) * -1), calc(var(--y) * -1))' };

function useDevice(forced?: Device) {
  const [device, setDevice] = useState<Device>('desktop');
  useEffect(() => {
    if (forced || !window.matchMedia) return;
    const wide = window.matchMedia('(min-width: 1280px)');
    const medium = window.matchMedia('(min-width: 768px)');
    const read = () => setDevice(wide.matches ? 'desktop' : medium.matches ? 'tablet' : 'mobile');
    read();
    wide.addEventListener?.('change', read);
    medium.addEventListener?.('change', read);
    return () => { wide.removeEventListener?.('change', read); medium.removeEventListener?.('change', read); };
  }, [forced]);
  return forced ?? device;
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function overlayStyle({ type, color, opacity, angle }: PublicSlide['overlay']): CSSProperties | null {
  if (type === 'none' || !opacity) return null;
  const alpha = Math.round((opacity / 100) * 255).toString(16).padStart(2, '0');
  const solid = `${color || '#000000'}${alpha}`;
  return { background: type === 'solid' ? solid : `linear-gradient(${angle}deg, ${solid}, ${color || '#000000'}00)` };
}

function SlideBody({ slide, device, current, eager, animation, onMove }: {
  slide: PublicSlide; device?: Device; current: boolean; eager: boolean; animation: string; onMove?: MoveBlock;
}) {
  const media: CSSProperties = { objectFit: slide.fit, objectPosition: 'var(--fx) var(--fy)' };
  const focus = { ...byScreen('fx', map(slide.focus, (p) => `${p.x}%`), device), ...byScreen('fy', map(slide.focus, (p) => `${p.y}%`), device) };
  const picture = device === 'mobile' && slide.mobileImageUrl ? slide.mobileImageUrl : slide.imageUrl || slide.mobileImageUrl;
  const overlay = overlayStyle(slide.overlay);
  const items = slide.align === 'center' ? 'center' : slide.align === 'right' ? 'flex-end' : 'flex-start';
  const move = current ? animation : undefined;

  function drag(block: 'text' | 'button') {
    if (!onMove) return undefined;
    return (start: ReactPointerEvent<HTMLDivElement>) => {
      const el = start.currentTarget;
      const area = el.parentElement!.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      const offset = { x: start.clientX - box.left, y: start.clientY - box.top };
      start.preventDefault();
      start.stopPropagation();
      const percent = (at: number, free: number) => (free > 0 ? Math.round(Math.min(1, Math.max(0, at / free)) * 100) : 0);
      const follow = (e: PointerEvent) => onMove(slide.id, block, {
        x: percent(e.clientX - area.left - offset.x, area.width - box.width),
        y: percent(e.clientY - area.top - offset.y, area.height - box.height),
      });
      const stop = () => { window.removeEventListener('pointermove', follow); window.removeEventListener('pointerup', stop); };
      window.addEventListener('pointermove', follow);
      window.addEventListener('pointerup', stop);
    };
  }
  const draggable = onMove ? ' cursor-move touch-none outline-dashed outline-1 outline-white/70' : '';

  const button = slide.buttonLabel
    ? <Link href={slide.url || '#'} tabIndex={current ? undefined : -1} onClick={onMove ? (e) => e.preventDefault() : undefined}
        className="inline-flex rounded-lg px-5 py-2.5 text-sm font-bold hover:brightness-110" style={{ backgroundColor: slide.buttonColor, color: slide.buttonTextColor }}>{slide.buttonLabel}</Link>
    : null;

  return <div className={`relative h-full w-full overflow-hidden ${FOCUS_VARS}`} style={{ ...focus, backgroundColor: slide.background || '#1e293b', fontFamily: FONTS[slide.font] }}>
    {slide.videoUrl && !reducedMotion()
      ? current && <video key={slide.videoUrl} className="absolute inset-0 h-full w-full" style={media} src={slide.videoUrl} poster={picture || undefined} muted autoPlay loop playsInline aria-label={slide.alt || undefined} />
      // Editor images can be any https address, so they bypass the image optimiser.
      : picture && <picture>
        {!device && slide.mobileImageUrl && <source media="(max-width: 767px)" srcSet={slide.mobileImageUrl} />}
        <img src={picture} alt={slide.alt} loading={eager ? 'eager' : 'lazy'} draggable={false} className="absolute inset-0 h-full w-full" style={media} />
      </picture>}
    {overlay && <div className="pointer-events-none absolute inset-0" style={overlay} />}
    {!slide.buttonLabel && slide.url && !onMove && <Link href={slide.url} tabIndex={current ? undefined : -1} className="absolute inset-0 z-10" aria-label={slide.heading || slide.alt || 'Open'} />}
    {/* The bottom margin keeps text clear of the dots. */}
    <div className="absolute inset-x-4 bottom-10 top-4 md:inset-x-12">
      <div className={`${TEXT_VARS}${draggable}`} style={{ ...PLACED, ...place(slide.textPosition, device), ...byScreen('w', map(slide.textWidth, (w) => `${w}%`), device), width: 'var(--w)', textAlign: slide.align }} onPointerDown={drag('text')} data-block="text">
        <div key={String(current)} className="flex flex-col gap-2" style={{ alignItems: items, animation: move }}>
          {slide.eyebrow && <p className="text-xs font-black uppercase tracking-widest" style={{ color: slide.textColor }}>{slide.eyebrow}</p>}
          {slide.heading && <h2 className="font-black leading-tight" style={{ color: slide.headingColor, fontSize: 'var(--hs)' }}>{slide.heading}</h2>}
          {slide.description && <p className="whitespace-pre-line text-sm md:text-base" style={{ color: slide.textColor }}>{slide.description}</p>}
          {!slide.buttonPosition && button && <div className="relative z-20 mt-1">{button}</div>}
        </div>
      </div>
      {slide.buttonPosition && button && <div className={`z-20 ${TEXT_VARS}${draggable}`} style={{ ...PLACED, ...place(slide.buttonPosition, device), animation: move }} onPointerDown={drag('button')} data-block="button">{button}</div>}
    </div>
  </div>;
}

export default function SliderView({ slider, device, show, onMove, eager = false }: {
  slider: PublicSlider; device?: Device;
  /** The editor keeps the slide being edited in view. */
  show?: string;
  onMove?: MoveBlock; eager?: boolean;
}) {
  const { display } = slider;
  const screen = useDevice(device);
  const [now, setNow] = useState<number | null>(null);
  const [position, setPosition] = useState(0);
  const [animate, setAnimate] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [stopped, setStopped] = useState(false);
  const swipe = useRef<number | null>(null);
  const swiped = useRef(false);

  // Ends a campaign for a page that has been left open. Server and first
  // browser render show everything the server sent, so they match.
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);
  const slides = now === null ? slider.slides
    : slider.slides.filter((s) => (!s.startsAt || Date.parse(s.startsAt) <= now) && (!s.endsAt || Date.parse(s.endsAt) > now));

  const count = slides.length;
  const perView = Math.min(display.perView[screen], count || 1);
  const fade = display.transition === 'fade' && perView === 1;
  const moving = count > perView;
  // A looping strip carries copies of its first slides so it never rewinds.
  const clones = !fade && display.loop && moving ? perView : 0;
  const stops = display.loop ? count : Math.max(1, count - perView + 1);
  const index = count ? ((position % stops) + stops) % stops : 0;

  function go(step: number) {
    if (!moving) return;
    setAnimate(true);
    if (!display.loop) return setPosition((p) => Math.min(stops - 1, Math.max(0, p + step)));
    if (fade) return setPosition((p) => (p + step + count) % count);
    if (step < 0 && position <= 0) {
      // Jump to the copy at the end without animating, then step back from it.
      setAnimate(false);
      setPosition(count);
      requestAnimationFrame(() => requestAnimationFrame(() => { setAnimate(true); setPosition(count - 1); }));
      return;
    }
    setPosition((p) => Math.min(p + step, count));
  }

  useEffect(() => {
    if (!clones || position < count) return;
    const timer = setTimeout(() => { setAnimate(false); setPosition(0); }, display.speed + 20);
    return () => clearTimeout(timer);
  }, [clones, position, count, display.speed]);

  useEffect(() => {
    const at = show ? slides.findIndex((s) => s.id === show) : -1;
    if (at >= 0) { setAnimate(false); setPosition(at); }
    // Only a change of selection should move the preview, not every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);

  const running = display.autoplay && moving && !stopped && !onMove && !(display.pauseOnHover && hovered);
  useEffect(() => {
    if (!running || reducedMotion()) return;
    const timer = setTimeout(() => {
      if (!display.loop && index >= stops - 1) { setAnimate(true); setPosition(0); } else go(1);
    }, display.seconds * 1000);
    return () => clearTimeout(timer);
    // `go` reads the same values listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, position, display.seconds, display.loop, index, stops]);

  if (!count) return null;
  const animation = display.animation === 'none' ? 'none' : `wmpc-slide-${display.animation} ${Math.max(display.speed, 300)}ms ease both`;
  const hidden = device ? '' : [display.hideOn.mobile && 'max-md:hidden', display.hideOn.tablet && 'md:max-xl:hidden', display.hideOn.desktop && 'xl:hidden'].filter(Boolean).join(' ');
  const track = [...slides, ...slides.slice(0, clones)];
  const at = fade ? index : Math.min(position, display.loop ? count : stops - 1);
  const rootStyle = {
    ...byScreen('h', map(display.height, (h) => `${h}px`), device),
    ...byScreen('pv', map(display.perView, (n) => Math.min(n, count)), device),
    ...byScreen('hs', HEADING_SIZE, device),
    '--gap': `${display.gap}px`, height: 'var(--h)', maxWidth: display.maxWidth || undefined,
    marginBlock: display.spacing, borderRadius: display.radius,
  } as CSSProperties;

  return <div data-slider={slider.key} className={`group relative mx-auto w-full overflow-hidden ${ROOT_VARS} ${hidden}`} style={rootStyle}
    role="region" aria-roledescription="carousel" aria-label={slider.name}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocus={() => setHovered(true)} onBlur={() => setHovered(false)}
    onPointerDown={(e) => { swipe.current = display.swipe && !onMove ? e.clientX : null; swiped.current = false; }}
    onPointerUp={(e) => {
      if (swipe.current === null) return;
      const moved = e.clientX - swipe.current;
      swipe.current = null;
      if (Math.abs(moved) > 40) { swiped.current = true; go(moved < 0 ? 1 : -1); }
    }}
    // A swipe that ends on a link must not also follow it.
    onClickCapture={(e) => { if (swiped.current) { e.preventDefault(); e.stopPropagation(); swiped.current = false; } }}>
    <style>{MOTION}</style>
    <div className={fade ? 'grid h-full' : 'flex h-full'} style={fade ? { touchAction: 'pan-y' } : {
      gap: 'var(--gap)', touchAction: 'pan-y',
      transform: `translateX(calc((100% + var(--gap)) / var(--pv) * ${-at}))`,
      transition: animate ? `transform ${display.speed}ms ease` : 'none',
    }}>
      {track.map((slide, i) => {
        const current = fade ? i === index : i >= at && i < at + perView;
        return <div key={`${slide.id}-${i}`} data-slide={slide.id} aria-hidden={!current || undefined} className="h-full min-w-0 overflow-hidden" style={fade
          ? { gridArea: '1 / 1', opacity: current ? 1 : 0, visibility: current ? 'visible' : 'hidden', transition: `opacity ${display.speed}ms ease, visibility ${display.speed}ms` }
          : { flex: '0 0 calc((100% - (var(--pv) - 1) * var(--gap)) / var(--pv))', borderRadius: display.radius }}>
          <SlideBody slide={slide} device={device} current={current} eager={eager && i === 0} animation={animation} onMove={onMove} />
        </div>;
      })}
    </div>
    {moving && display.arrows && ([[-1, 'Previous slide', '‹', 'left-2'], [1, 'Next slide', '›', 'right-2']] as const).map(([step, label, glyph, side]) => (
      <button key={label} type="button" aria-label={label} disabled={!display.loop && (step < 0 ? index === 0 : index >= stops - 1)} onClick={() => go(step)}
        className={`absolute top-1/2 z-30 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-2xl leading-none text-white hover:bg-black/70 disabled:opacity-30 ${side}`}>{glyph}</button>
    ))}
    {moving && (display.dots || display.autoplay) && <div className="absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2">
      {display.dots && Array.from({ length: stops }, (_, i) => <button key={i} type="button" aria-label={`Show slide ${i + 1}`} aria-current={i === index} onClick={() => { setAnimate(true); setPosition(i); }}
        className={`h-2.5 w-2.5 rounded-full ${i === index ? 'bg-white' : 'bg-white/45'}`} />)}
      {display.autoplay && <button type="button" aria-label={stopped ? 'Play slides' : 'Pause slides'} onClick={() => setStopped(!stopped)} className="ml-1 rounded-full bg-black/45 px-2 text-[10px] font-bold leading-5 text-white">{stopped ? '▶' : '❚❚'}</button>}
    </div>}
  </div>;
}
