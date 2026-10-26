'use client';

/**
 * Lightweight launcher for the WMPC AI Agent.
 *
 * The full chat (`GlobalAiAgentChat`) pulls in the conversation UI, page
 * discovery data and — for signed-in shoppers — fires session/history API
 * requests on mount. Mounting that on every page made shoppers who never
 * open the assistant pay its download, parse and network cost up front.
 *
 * This wrapper renders the identical floating launcher, warms the real
 * chunk during idle time (download + parse only), and mounts the real
 * widget on first interaction:
 *   • launcher click → mount, then open;
 *   • `wmpc:ai-assist` (mobile bottom navigation, search page) → mount,
 *     then replay the original event so toggle/query behaviour is exact.
 * Once mounted, the real component replaces the placeholder in place.
 */
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { AI_ASSISTANT_EVENT } from '@/lib/mobileNavigationEvents';
import { showMobileBottomNavigation } from '@/lib/navigation';

type AgentModule = typeof import('./GlobalAiAgentChat');

let modulePromise: Promise<AgentModule> | null = null;

function loadAgentModule(): Promise<AgentModule> {
  if (!modulePromise) {
    modulePromise = import(/* webpackChunkName: "ai-agent-chat" */ './GlobalAiAgentChat').catch((error) => {
      modulePromise = null; // allow a later interaction to retry
      throw error;
    });
  }
  return modulePromise;
}

export default function GlobalAiAgentChatLazy() {
  const pathname = usePathname() || '/';
  const cartOpen = useSelector((state: RootState) => state.cart.open);
  const [AgentChat, setAgentChat] = useState<ComponentType | null>(null);
  const pendingDetail = useRef<unknown>(undefined);
  const openOnMount = useRef(false);
  const focusLauncherOnMount = useRef(false);

  const activate = useCallback(async (focusLauncher: boolean) => {
    if (focusLauncher) focusLauncherOnMount.current = true;
    try {
      const mod = await loadAgentModule();
      setAgentChat(() => mod.default);
    } catch {
      /* chunk failed to load (offline); the launcher stays and retries on tap */
    }
  }, []);

  // Warm the chunk once the browser is idle so a later tap is instant.
  // Importing does not mount the widget: no render, no API requests.
  useEffect(() => {
    let idleHandle: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (typeof window.requestIdleCallback === 'function') {
      idleHandle = window.requestIdleCallback(() => { void loadAgentModule().catch(() => undefined); }, { timeout: 6000 });
    } else {
      timer = setTimeout(() => { void loadAgentModule().catch(() => undefined); }, 4000);
    }
    return () => {
      if (idleHandle !== undefined && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      }
      if (timer !== undefined) clearTimeout(timer);
    };
  }, []);

  // External open requests (mobile navigation, search suggestions): mount
  // the widget, then replay so its own handler applies the exact semantics.
  useEffect(() => {
    if (AgentChat) return;
    const onAiAssist = (event: Event) => {
      pendingDetail.current = (event as CustomEvent).detail;
      openOnMount.current = false; // the replayed event carries the intent
      void activate(false);
    };
    window.addEventListener(AI_ASSISTANT_EVENT, onAiAssist);
    return () => window.removeEventListener(AI_ASSISTANT_EVENT, onAiAssist);
  }, [AgentChat, activate]);

  // The widget registers its own `wmpc:ai-assist` listener in an effect that
  // runs before this parent effect (child effects commit first), so by the
  // time we replay here it is guaranteed to receive the event.
  useEffect(() => {
    if (!AgentChat) return;
    if (pendingDetail.current !== undefined) {
      const detail = pendingDetail.current;
      pendingDetail.current = undefined;
      window.dispatchEvent(new CustomEvent(AI_ASSISTANT_EVENT, { detail }));
    } else if (openOnMount.current) {
      openOnMount.current = false;
      window.dispatchEvent(new CustomEvent(AI_ASSISTANT_EVENT, { detail: {} }));
    }
    if (focusLauncherOnMount.current) {
      focusLauncherOnMount.current = false;
      document.querySelector<HTMLElement>('[data-wmpc-chat-launcher]')?.focus();
    }
  }, [AgentChat]);

  if (AgentChat) return <AgentChat />;
  if (cartOpen) return null;

  return (
    <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-[100] sm:right-6 lg:bottom-6 lg:right-6">
      <button
        type="button"
        onClick={() => {
          openOnMount.current = true;
          void activate(true);
        }}
        onPointerEnter={() => { void loadAgentModule().catch(() => undefined); }}
        onFocus={() => { void loadAgentModule().catch(() => undefined); }}
        aria-label="Open WMPC AI Agent"
        aria-expanded={false}
        aria-haspopup="dialog"
        title="Ask WMPC AI"
        data-wmpc-chat-launcher=""
        className={`ml-auto ${showMobileBottomNavigation(pathname) ? 'hidden md:flex' : 'flex'} items-center gap-2 rounded-full border border-[#9CA3AF] wmpc-metallic-silver p-2.5 pr-4 text-[#131A22] shadow-xl shadow-slate-900/20 transition hover:scale-105 hover:brightness-105 md:h-16 md:w-16 md:items-center md:justify-center md:gap-0 md:rounded-full md:border-[3px] md:border-white md:p-0 md:shadow-[0_10px_25px_-5px_rgba(15,23,42,0.45),0_8px_16px_-8px_rgba(15,23,42,0.35)] md:ring-1 md:ring-slate-900/10 md:hover:scale-[1.06] md:focus-visible:outline-none md:focus-visible:ring-4 md:focus-visible:ring-primary-500/60 md:focus-visible:ring-offset-2`}
      >
        <Image
          src="/brand/wmpc-ai-agent.png"
          alt=""
          width={42}
          height={42}
          className="rounded-full border border-white/80 md:h-full md:w-full md:border-0"
        />
        <span className="text-xs font-bold text-[#131A22] md:hidden">Ask WMPC AI</span>
      </button>
    </div>
  );
}
