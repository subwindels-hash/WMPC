'use client';

import { Provider } from 'react-redux';
import { store } from '@/store';
import { Toaster } from 'react-hot-toast';
import { useEffect } from 'react';
import GlobalAiAgentChat from '@/components/aiAgent/GlobalAiAgentChat';
import SiteChrome from '@/components/layout/SiteChrome';
import AuthSession from '@/components/auth/AuthSession';
import CartSession from '@/components/cart/CartSession';
import { applyDetectedPreferences, initCurrencyRates, loadCurrency, loadLanguage } from '@/components/sourcing-home/preferences';
import LocalePreferences from '@/components/i18n/LocalePreferences';
import { syncPlatformDomPreferences } from '@/lib/platformTranslations';
import RealtimeSync from '@/components/realtime/RealtimeSync';
import AppStartup from '@/components/layout/AppStartup';

/**
 * Session 5 — client providers wrapper.
 * Keeps the Redux store + Toaster (which must be client components) out of the
 * root layout so the root layout can be a Server Component and export the
 * Next.js Metadata API (SEO, Step 46). Also registers the PWA service worker.
 */
export default function Providers({ children }: { children: React.ReactNode }) {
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
    const onPrefs = () => {
      runSync();
      requestAnimationFrame(runSync);
    };
    window.addEventListener('wmpc:prefs-changed', onPrefs);
    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined' && document.body) {
      observer = new MutationObserver(() => {
        if (loadLanguage() === 'en' && loadCurrency() === 'NGN') return;
        runSync();
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    return () => {
      window.removeEventListener('wmpc:prefs-changed', onPrefs);
      observer?.disconnect();
    };
  }, []);

  return (
    <Provider store={store}>
      <RealtimeSync />
      <AuthSession />
      <CartSession />
      <AppStartup>
        <SiteChrome>{children}</SiteChrome>
      </AppStartup>
      <LocalePreferences />
      <GlobalAiAgentChat />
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
    </Provider>
  );
}
