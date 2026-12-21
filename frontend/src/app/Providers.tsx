'use client';

import { Provider } from 'react-redux';
import { store } from '@/store';
import { Toaster } from 'react-hot-toast';
import { useEffect } from 'react';
import dynamic from 'next/dynamic';
import GlobalAiAgentChat from '@/components/aiAgent/GlobalAiAgentChatLazy';
import CompareTrayLazy from '@/components/products/CompareTrayLazy';
import SiteChrome from '@/components/layout/SiteChrome';
import DeferredMount from '@/components/layout/DeferredMount';
import AuthSession from '@/components/auth/AuthSession';
import CartSession from '@/components/cart/CartSession';
import { applyDetectedPreferences, initCurrencyRates, loadLanguage } from '@/components/sourcing-home/preferences';
import LocalePreferences from '@/components/i18n/LocalePreferences';
import LocalizationProvider, { type ServerContextPayload } from '@/components/localization/LocalizationProvider';
import { detectMarketCountry } from '@/lib/marketPreferences';
import { ensurePlatformTranslations, observePreferenceMutations, syncPlatformDomPreferences } from '@/lib/platformTranslations';
import AppStartup from '@/components/layout/AppStartup';
import VisitorConsentNotice from '@/components/visitorIntelligence/VisitorConsentNotice';

// ── Startup-critical vs. startup-optional ───────────────────────────────────
// Everything below this line is OFF the first-paint critical path. Each
// surface is (a) split into its own chunk by `next/dynamic` so it is absent
// from the route's First Load JS, and (b) gated behind `DeferredMount`, which
// waits for the window `load` event + an idle callback so its download never
// competes with the LCP image, fonts and route JS. All four marketing/analytics
// tags are inert until an admin enables them and consent is granted, the
// realtime socket only needs to beat the next notification (not the first
// paint), and the visitor tracker is consent-gated — so deferring them cannot
// change what any visitor sees on first load.
const MetaPixel = dynamic(() => import('@/components/marketing/MetaPixel'), { ssr: false });
const GoogleAds = dynamic(() => import('@/components/marketing/GoogleAds'), { ssr: false });
const TikTokPixel = dynamic(() => import('@/components/marketing/TikTokPixel'), { ssr: false });
const GoogleAnalytics = dynamic(() => import('@/components/analytics/GoogleAnalytics'), { ssr: false });
const VisitorTracker = dynamic(() => import('@/components/visitorIntelligence/VisitorTracker'), { ssr: false });
// Socket + reconcile (profile/orders/wallet/notifications) also waits for
// load: it must not open connections or fire four API calls while the LCP
// image is still downloading. AuthSession (kept eager) already restores the
// signed-in UI, so nothing visible waits on this.
const RealtimeSync = dynamic(() => import('@/components/realtime/RealtimeSync'), { ssr: false });

/**
 * Session 5 — client providers wrapper.
 * Keeps the Redux store + Toaster (which must be client components) out of the
 * root layout so the root layout can be a Server Component and export the
 * Next.js Metadata API (SEO, Step 46). Also registers the PWA service worker.
 */
export default function Providers({
  children,
  initialLocalization = null,
}: {
  children: React.ReactNode;
  /** Localization context resolved on the server for this request. */
  initialLocalization?: ServerContextPayload | null;
}) {
  // Deterministic E2E hydration marker. Client interactivity (controlled
  // inputs, event handlers) exists only after this tree hydrates; the E2E
  // suite waits on `html[data-hydrated="true"]` before interacting so a fast
  // script can never type into the server-rendered input and have React reset
  // it during hydration (see e2e/fixtures.ts waitForHydration).
  useEffect(() => {
    document.documentElement.setAttribute('data-hydrated', 'true');
    return () => document.documentElement.removeAttribute('data-hydrated');
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration is best-effort; never block on it.
    });
  }, []);

  // First visit: adopt the browser's preferred language and currency. A manual
  // choice stored by the shopper (or by LocalePreferences) always wins, so this
  // only fills the gaps. Runs before the DOM sync below so the first paint of
  // translated copy already uses the detected language.
  useEffect(() => {
    if (process.env.NODE_ENV === 'test') return;
    applyDetectedPreferences();
    initCurrencyRates();
    void detectMarketCountry();
  }, []);

  useEffect(() => {
    syncPlatformDomPreferences(document.body);
    let syncing = false;
    const runSync = () => {
      if (syncing) return;
      syncing = true;
      try {
        syncPlatformDomPreferences(document.body);
      } finally {
        syncing = false;
      }
    };
    // Translation tables ship as per-language chunks. Fetch the active
    // language's data (a no-op for English, the default) and re-sync once it
    // registers so translated copy replaces the English originals.
    const syncWithTranslations = () => {
      void ensurePlatformTranslations(loadLanguage()).then(() => {
        runSync();
        requestAnimationFrame(runSync);
      });
    };
    syncWithTranslations();
    const onPrefs = () => {
      runSync();
      requestAnimationFrame(runSync);
      syncWithTranslations();
    };
    window.addEventListener('wmpc:prefs-changed', onPrefs);
    // Ongoing renders (navigation, live updates, typing) are kept in sync by
    // a subtree-scoped, frame-coalesced observer instead of a full-body
    // re-walk per mutation batch; full passes above remain for the actual
    // preference switch itself.
    const stopObserving = document.body ? observePreferenceMutations(document.body) : () => undefined;
    return () => {
      window.removeEventListener('wmpc:prefs-changed', onPrefs);
      stopObserving();
    };
  }, []);

  return (
    <Provider store={store}>
      {/*
        Automatic country/currency localization. Wraps the whole tree so every
        price on every surface (cards, detail, cart, checkout) resolves through
        one batched server conversion and one rate snapshot.
      */}
      <LocalizationProvider initialContext={initialLocalization}>
        <DeferredMount>
          <RealtimeSync />
        </DeferredMount>
        <AuthSession />
        <CartSession />
        <AppStartup>
          <SiteChrome>{children}</SiteChrome>
        </AppStartup>
        {/* Anonymous visitor intelligence: no-op when tracking/consent says no. */}
        <DeferredMount>
          <VisitorTracker />
        </DeferredMount>
        <VisitorConsentNotice />
        <LocalePreferences />
        <CompareTrayLazy />
        <GlobalAiAgentChat />
        {/* Inert until an admin enables the Meta Pixel; then consent-gated. */}
        <DeferredMount>
          <MetaPixel />
          {/* Independent Google tag: disabled by default and consent-gated. */}
          <GoogleAds />
          {/* Inert until an admin enables the TikTok Pixel; then consent-gated. */}
          <TikTokPixel />
          {/* Inert until an admin switches Google Analytics on; then consent-gated, and never on excluded pages. */}
          <GoogleAnalytics />
        </DeferredMount>
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 4000,
            style: {
              borderRadius: '8px',
              padding: '12px 16px',
            },
          }}
        />
      </LocalizationProvider>
    </Provider>
  );
}
