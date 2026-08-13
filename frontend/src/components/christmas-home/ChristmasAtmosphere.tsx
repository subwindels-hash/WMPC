'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ChristmasCampaignConfig } from './types';
import { decorationsEnabled } from './campaign';

/**
 * §43 — Christmas floating elements.
 *
 * Purely decorative, `pointer-events-none`, `aria-hidden`, rendered behind
 * every interactive surface (z-0) so it can never block product browsing,
 * search, clicking or reading. Fully disabled when the visitor prefers
 * reduced motion or when an admin turns decorations off.
 */

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);
  return reduced;
}

interface Flake { left: number; delay: number; duration: number; size: number; opacity: number; drift: number }

export default function ChristmasAtmosphere({ campaign }: { campaign?: ChristmasCampaignConfig }) {
  const reducedMotion = usePrefersReducedMotion();
  const decorations = decorationsEnabled(campaign);
  const dense = decorations.intensity === 'medium';

  const flakes = useMemo<Flake[]>(() => {
    const count = dense ? 34 : 22;
    return Array.from({ length: count }).map((_, index) => {
      const seed = (index * 9301 + 49297) % 233280 / 233280;
      const seed2 = (index * 4177 + 15731) % 233280 / 233280;
      return {
        left: Math.round(seed * 1000) / 10,
        delay: Math.round(seed2 * 180) / 10,
        duration: 14 + Math.round(seed * 140) / 10,
        size: 2 + Math.round(seed2 * 40) / 10,
        opacity: 0.25 + Math.round(seed * 45) / 100,
        drift: Math.round((seed2 - 0.5) * 120),
      };
    });
  }, [dense]);

  const sparkles = useMemo(
    () => Array.from({ length: dense ? 14 : 9 }).map((_, index) => {
      const seed = (index * 7717 + 3251) % 100 / 100;
      const seed2 = (index * 3517 + 911) % 100 / 100;
      return { left: Math.round(seed * 96) + 2, top: Math.round(seed2 * 92) + 3, delay: Math.round(seed2 * 60) / 10 };
    }),
    [dense],
  );

  if (reducedMotion || (!decorations.snow && !decorations.sparkles)) {
    // Reduced motion / decorations off: keep a completely static, calm page.
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true" data-testid="christmas-atmosphere">
      <style jsx global>{`
        @keyframes wmpc-snowfall {
          0% { transform: translate3d(0, -8vh, 0); opacity: 0; }
          8% { opacity: var(--flake-opacity, 0.5); }
          92% { opacity: var(--flake-opacity, 0.5); }
          100% { transform: translate3d(var(--flake-drift, 0px), 108vh, 0); opacity: 0; }
        }
        @keyframes wmpc-twinkle {
          0%, 100% { opacity: 0.15; transform: scale(0.85); }
          50% { opacity: 0.75; transform: scale(1.1); }
        }
        @media (prefers-reduced-motion: reduce) {
          .wmpc-snowflake, .wmpc-sparkle { animation: none !important; opacity: 0 !important; }
        }
      `}</style>
      {decorations.snow && flakes.map((flake, index) => (
        <span
          key={`flake-${index}`}
          className="wmpc-snowflake absolute top-0 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.85)] will-change-transform"
          style={{
            left: `${flake.left}%`,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            ['--flake-opacity' as string]: String(flake.opacity),
            ['--flake-drift' as string]: `${flake.drift}px`,
            animation: `wmpc-snowfall ${flake.duration}s linear ${flake.delay}s infinite`,
          }}
        />
      ))}
      {decorations.sparkles && sparkles.map((sparkle, index) => (
        <span
          key={`sparkle-${index}`}
          className="wmpc-sparkle absolute text-[10px] text-amber-300/70"
          style={{ left: `${sparkle.left}%`, top: `${sparkle.top}%`, animation: `wmpc-twinkle 4.5s ease-in-out ${sparkle.delay}s infinite` }}
        >
          ✦
        </span>
      ))}
    </div>
  );
}

/** Decorative Christmas string-lights strip used along section edges. */
export function ChristmasLights({ className = '' }: { className?: string }) {
  const bulbs = ['#ffd166', '#e63946', '#2a9d5c', '#f1faee', '#ffb703'];
  return (
    <div className={`pointer-events-none flex items-start justify-between overflow-hidden ${className}`} aria-hidden="true">
      {Array.from({ length: 28 }).map((_, index) => (
        <span key={index} className="flex flex-col items-center">
          <span className="h-2 w-px bg-white/25" />
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: bulbs[index % bulbs.length], boxShadow: `0 0 6px ${bulbs[index % bulbs.length]}` }}
          />
        </span>
      ))}
    </div>
  );
}
