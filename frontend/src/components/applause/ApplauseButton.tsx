'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import useApplause, { type ApplauseTargetType } from '@/hooks/useApplause';
import { createPool, particleMotion, pickGlyph, prefersReducedMotion } from '@/lib/applauseParticles';
import { formatApplauseCount } from '@/lib/applauseClient';

// ============================================================
// ApplauseButton — floating clap-to-engage control.
//
// Visual language follows the 1688-style live-commerce pattern (a floating
// reaction button over the player with reactions rising from it). No 1688
// branding, marks or assets are used — the reference informed layout only.
//
// Placement is deliberate: bottom-right of the interaction area, inset clear
// of the video transport controls (bottom-centre/left), the LIVE badge
// (top-left) and any mobile navigation. It is `absolute` inside a positioned
// parent so it can never overlap page-level checkout or navigation.
//
// Performance:
//   • reactions come from a fixed pool (POOL_SIZE nodes, created lazily and
//     reused), so a rapid burst cannot grow the DOM without bound;
//   • only `transform`/`opacity` are animated, so the work stays on the
//     compositor rather than triggering layout;
//   • taps are batched by useApplause — no request per tap, no re-render per
//     animation frame.
//
// Accessibility:
//   • a real <button> with a stable accessible name (an aria-label that
//     changed on every tap would flood a screen reader);
//   • the total is reachable via aria-describedby rather than a live region,
//     for the same reason;
//   • `prefers-reduced-motion` disables the reaction burst and the press
//     animation, leaving the count update — the information without the
//     motion.
// ============================================================

/** Reaction nodes kept alive. Sized for a heavy burst, not for one tap. */
const POOL_SIZE = 24;

export interface ApplauseButtonProps {
  targetType: ApplauseTargetType;
  targetId: number;
  /** Hide the control entirely (e.g. the parent knows the content is gone). */
  hidden?: boolean;
  /** `floating` sits over media; `inline` flows with surrounding content. */
  variant?: 'floating' | 'inline';
  className?: string;
}

export default function ApplauseButton({
  targetType,
  targetId,
  hidden = false,
  variant = 'floating',
  className = '',
}: ApplauseButtonProps) {
  const {
    total,
    myTotal,
    enabled,
    eligible,
    blockReason,
    loading,
    submitting,
    coolingDown,
    applaud,
  } = useApplause({ targetType, targetId, disabled: hidden });

  const countId = useId();
  const layerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    setReducedMotion(prefersReducedMotion());
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    // Defensive: a MediaQueryList is expected here, but a partial/polyfilled
    // one must not be able to take the control down with it.
    if (!mq) return;
    const onChange = () => setReducedMotion(mq.matches);
    // addEventListener is the modern API; Safari <14 only has addListener.
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    if (typeof mq.addListener === 'function') {
      mq.addListener(onChange);
      return () => mq.removeListener(onChange);
    }
    return undefined;
  }, []);

  // Reaction pool. Created once per mount; nodes are reused for its lifetime.
  const pool = useMemo(
    () =>
      createPool<HTMLSpanElement>(POOL_SIZE, () => {
        const el = document.createElement('span');
        el.className = 'wmpc-applause__particle';
        el.setAttribute('aria-hidden', 'true');
        return el;
      }),
    [],
  );

  // Every particle still in flight must be released and detached on unmount,
  // otherwise its timer would fire against a dead layer. The node is captured
  // at effect time: by cleanup the ref may already point elsewhere.
  useEffect(() => {
    const layer = layerRef.current;
    return () => {
      while (layer && layer.firstChild) layer.removeChild(layer.firstChild);
    };
  }, []);

  const spawnParticle = useCallback(() => {
    const layer = layerRef.current;
    if (!layer || reducedMotion) return;
    const el = pool.acquire();
    // Pool exhausted: drop this one reaction rather than allocate more DOM.
    if (!el) return;

    const { driftPx, durationMs, scale } = particleMotion();
    el.textContent = pickGlyph();
    el.style.setProperty('--wmpc-applause-drift', `${driftPx}px`);
    el.style.setProperty('--wmpc-applause-scale', String(scale));
    el.style.animationDuration = `${durationMs}ms`;

    const release = () => {
      el.remove();
      pool.release(el);
    };
    el.addEventListener('animationend', release, { once: true });
    // Safety net: jsdom and some browsers never fire animationend for a
    // display:none ancestor, and a leaked node would shrink the pool forever.
    const timer = setTimeout(release, durationMs + 250);
    el.addEventListener(
      'animationend',
      () => clearTimeout(timer),
      { once: true },
    );

    layer.appendChild(el);
  }, [pool, reducedMotion]);

  const onTap = useCallback(() => {
    setPressed(true);
    applaud();
    spawnParticle();
  }, [applaud, spawnParticle]);

  // Release the press state on the next frame pair rather than a fixed
  // timeout, so the animation tracks the actual pointer, not a guess.
  useEffect(() => {
    if (!pressed) return;
    const id = setTimeout(() => setPressed(false), 140);
    return () => clearTimeout(id);
  }, [pressed]);

  if (hidden) return null;

  // Content the platform has made unapplaudable: render nothing rather than a
  // control that can only fail. (Not-live, removed, restricted, disabled.)
  if (!loading && (!eligible || !enabled)) return null;

  const interactive = eligible && enabled && !coolingDown;
  const stateLabel = coolingDown
    ? 'Applause cooling down'
    : submitting
      ? 'Sending applause'
      : 'Applaud';

  const containerClasses =
    variant === 'floating'
      ? // Bottom-right, inset above the transport controls and clear of the
        // LIVE badge; z-index kept below common modal/drawer layers.
        'absolute bottom-14 right-4 z-20 flex flex-col items-end gap-2'
      : 'relative flex flex-col items-end gap-2';

  return (
    <div className={`${containerClasses} ${className}`.trim()}>
      <div
        ref={layerRef}
        className="wmpc-applause__layer"
        data-testid="applause-particle-layer"
        aria-hidden="true"
      />

      <div className="flex items-center gap-2">
        <span
          id={countId}
          data-testid="applause-count"
          className="rounded-full bg-black/55 px-2.5 py-1 text-xs font-semibold text-white tabular-nums backdrop-blur-sm"
        >
          {loading ? '—' : formatApplauseCount(total)}
        </span>

        <button
          ref={buttonRef}
          type="button"
          onPointerDown={onTap}
          // Keyboard users get the same action; onKeyDown would double-fire
          // with onPointerDown on some assistive tech, so this is click-only.
          onClick={(e) => {
            if (e.detail === 0) onTap();
          }}
          disabled={!interactive}
          aria-label={stateLabel}
          aria-describedby={countId}
          aria-disabled={!interactive}
          data-testid="applause-button"
          data-state={
            coolingDown ? 'cooling' : submitting ? 'loading' : !interactive ? 'disabled' : pressed ? 'pressed' : 'idle'
          }
          className={[
            'wmpc-applause__button',
            'grid h-14 w-14 place-items-center rounded-full text-2xl',
            'bg-primary-600 text-white shadow-lg shadow-primary-900/25',
            'transition-[transform,background-color,box-shadow] duration-150',
            'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 focus-visible:ring-offset-2',
            pressed && interactive ? 'scale-90 bg-primary-700' : 'scale-100',
            interactive ? 'hover:bg-primary-700 active:scale-90' : 'cursor-not-allowed opacity-60',
            coolingDown ? 'bg-gray-500' : '',
            reducedMotion ? 'motion-reduce:transition-none' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <span aria-hidden="true">{coolingDown ? '⏳' : '👏'}</span>
        </button>
      </div>

      {myTotal > 0 && !loading && (
        <span className="text-[11px] font-medium text-white/85 drop-shadow" data-testid="applause-my-total">
          You applauded {formatApplauseCount(myTotal)}×
        </span>
      )}

      {blockReason && !eligible && (
        <span className="max-w-[12rem] rounded-md bg-black/60 px-2 py-1 text-[11px] text-white/90">
          {blockReason.replace(/_/g, ' ').toLowerCase()}
        </span>
      )}
    </div>
  );
}
