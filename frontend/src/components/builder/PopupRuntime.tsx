'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useEscapeToClose } from '@/hooks/useEscapeToClose';
import BuilderRenderer from './BuilderRenderer';
import type { RenderedDocument } from '@/lib/builder/types';

// ============================================================
// Popup runtime (spec §11).
//
// The ONLY client component on a published storefront page. It receives
// popups the server already filtered by display conditions — an ineligible
// popup never reaches the browser — and is responsible purely for the
// trigger and frequency behaviour, which by definition must run locally:
//
//   page_load · delay · scroll % · exit intent · element click
//   always | once per session | once per day | once ever
//
// Frequency state lives in the visitor's own storage, so no tracking cookie
// and no server round trip are involved.
// ============================================================

export interface PopupPayload {
  id: number;
  title: string;
  settings: {
    trigger: 'page_load' | 'delay' | 'scroll' | 'exit_intent' | 'click';
    delaySeconds: number;
    scrollPercent: number;
    clickSelector: string | null;
    frequency: 'always' | 'once_per_session' | 'once_per_day' | 'once_ever';
    position: 'center' | 'top' | 'bottom' | 'corner';
    size: 'sm' | 'md' | 'lg';
  };
  tree: RenderedDocument['tree'];
  data: Record<string, unknown>;
}

const SEEN_KEY = 'wmpc_popup_seen';
const SESSION_KEY = 'wmpc_popup_session';

function readSeen(): Record<string, number> {
  try { return JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? '{}'); } catch { return {}; }
}
function readSession(): Record<string, boolean> {
  try { return JSON.parse(window.sessionStorage.getItem(SESSION_KEY) ?? '{}'); } catch { return {}; }
}

/** Mirrors backend popupAllowedByFrequency — kept in step by the shared vocabulary. */
function allowed(popup: PopupPayload): boolean {
  const seen = readSeen()[String(popup.id)];
  const session = readSession()[String(popup.id)] === true;
  switch (popup.settings.frequency) {
    case 'always': return true;
    case 'once_per_day': return !seen || Date.now() - seen >= 24 * 60 * 60 * 1000;
    case 'once_ever': return !seen;
    case 'once_per_session':
    default: return !session;
  }
}

const POSITION_CLASS: Record<string, string> = {
  center: 'items-center justify-center',
  top: 'items-start justify-center pt-10',
  bottom: 'items-end justify-center pb-10',
  corner: 'items-end justify-end p-6',
};
const SIZE_CLASS: Record<string, string> = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' };

export default function PopupRuntime({ popups }: { popups: PopupPayload[] }) {
  const [active, setActive] = useState<PopupPayload | null>(null);

  // The popup dismisses on backdrop click. Escape gives keyboard users the
  // same exit, which is the precondition for treating the backdrop as
  // decoration rather than a control.
  const dismiss = useCallback(() => setActive(null), []);
  useEscapeToClose(Boolean(active), dismiss);
  const eligible = useMemo(() => popups ?? [], [popups]);

  const show = useCallback((popup: PopupPayload) => {
    setActive((current) => {
      if (current) return current; // never stack popups on top of each other
      try {
        const seen = readSeen();
        seen[String(popup.id)] = Date.now();
        window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
        const session = readSession();
        session[String(popup.id)] = true;
        window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } catch { /* private mode — the popup still shows, it just repeats */ }
      return popup;
    });
  }, []);

  useEffect(() => {
    if (eligible.length === 0) return;
    const cleanups: Array<() => void> = [];

    for (const popup of eligible) {
      if (!allowed(popup)) continue;
      const { trigger, delaySeconds, scrollPercent, clickSelector } = popup.settings;

      if (trigger === 'page_load') {
        const timer = window.setTimeout(() => show(popup), 300);
        cleanups.push(() => window.clearTimeout(timer));
      } else if (trigger === 'delay') {
        const timer = window.setTimeout(() => show(popup), Math.max(0, delaySeconds) * 1000);
        cleanups.push(() => window.clearTimeout(timer));
      } else if (trigger === 'scroll') {
        const onScroll = () => {
          const scrolled = window.scrollY / Math.max(1, document.body.scrollHeight - window.innerHeight);
          if (scrolled * 100 >= scrollPercent) { show(popup); window.removeEventListener('scroll', onScroll); }
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        cleanups.push(() => window.removeEventListener('scroll', onScroll));
      } else if (trigger === 'exit_intent') {
        const onLeave = (event: MouseEvent) => {
          // Pointer leaving through the TOP of the viewport is the signal;
          // sideways movement is not an exit.
          if (event.clientY <= 0) { show(popup); document.removeEventListener('mouseout', onLeave); }
        };
        document.addEventListener('mouseout', onLeave);
        cleanups.push(() => document.removeEventListener('mouseout', onLeave));
      } else if (trigger === 'click' && clickSelector) {
        const onClick = (event: MouseEvent) => {
          const target = event.target as HTMLElement | null;
          if (target?.closest(clickSelector)) show(popup);
        };
        document.addEventListener('click', onClick);
        cleanups.push(() => document.removeEventListener('click', onClick));
      }
    }
    return () => cleanups.forEach((cleanup) => cleanup());
  }, [eligible, show]);

  // Escape closes, matching every other dialog on the platform.
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setActive(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  if (!active) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex bg-black/50 ${POSITION_CLASS[active.settings.position] ?? POSITION_CLASS.center}`}
      role="presentation"
      onClick={(event) => { if (event.target === event.currentTarget) setActive(null); }}
    >
      <div
        className={`relative w-full ${SIZE_CLASS[active.settings.size] ?? SIZE_CLASS.md} rounded-2xl bg-white p-6 shadow-xl`}
        role="dialog"
        aria-modal="true"
        aria-label={active.title}
      >
        <button
          type="button"
          onClick={() => setActive(null)}
          aria-label="Close"
          className="absolute right-3 top-3 rounded-full px-2 py-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
        >
          ✕
        </button>
        <BuilderRenderer
          document={{
            id: active.id, kind: 'POPUP', slug: `popup-${active.id}`, title: active.title,
            seo: {}, settings: {}, tree: active.tree, data: active.data, theme: null,
          }}
          scopeId={`wb-popup-${active.id}`}
        />
      </div>
    </div>
  );
}
