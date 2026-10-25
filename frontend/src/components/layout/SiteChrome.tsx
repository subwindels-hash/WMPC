'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import GlobalMenu from './GlobalMenu';
import GlobalFooter from './GlobalFooter';
import AnnouncementBar from './AnnouncementBar';
import MobileBottomNavigation from './MobileBottomNavigation';
import AdminAnnouncementBar from '@/components/notifications/AnnouncementBar';
import AnswersAccordion from '@/components/seo/AnswersAccordion';
import { showMobileBottomNavigation, showSiteChrome } from '@/lib/navigation';
import { openMobileMenu } from '@/lib/mobileNavigationEvents';
import { WMPC_ANSWERS } from '@/lib/siteAnswers';
import B2BChrome from '@/components/b2b-home/B2BChrome.lazy';
import CartDrawer from '@/components/cart/CartDrawer';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { MarketplaceContext } from '@/components/marketplace/MarketplaceContext';
import MarketplaceFooter from '@/components/marketplace/MarketplaceFooter';
import { initCurrencyRates, loadCurrency, loadLanguage } from '@/components/sourcing-home/preferences';
import { syncPlatformDomPreferences } from '@/lib/platformTranslations';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import styles from '@/components/marketplace/marketplace.module.css';

/** One theme-aware chrome for discovery, purchasing and related public pages.
 * Auth and dashboard routes retain their existing role-protected app shells.
 * A selected non-B2B theme continues to use the original global chrome.
 */
export default function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [active, setActive] = useState(false); // B2B chrome only when B2B is active (MARKETPLACE is default)
  const [categories, setCategories] = useState<HomeCategory[]>([]);
  const [, setPrefsTick] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    if (process.env.NODE_ENV !== 'test') {
      initCurrencyRates();
    }
    const preview = new URLSearchParams(window.location.search).get('preview');
    // De-duplicated against HomepageRenderer and the active homepage
    // template's own hook — all three share one in-flight request and a
    // short-TTL client cache instead of firing three identical calls.
    cachedGet('/storefront/homepage', undefined, PUBLIC_CACHE_TTL_MS.homepage).then(res => {
      if (!cancelled) setActive((preview?.toUpperCase() || res.data?.data?.template || 'MARKETPLACE') === 'B2B');
    }).catch(() => { if (!cancelled) setActive(preview?.toUpperCase() === 'B2B'); });
    cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories).then(res => { if (!cancelled && Array.isArray(res.data?.data)) setCategories(res.data.data); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    syncPlatformDomPreferences(rootRef.current);
    function onPrefsChanged() {
      setPrefsTick((t) => t + 1);
      syncPlatformDomPreferences(rootRef.current);
      requestAnimationFrame(() => syncPlatformDomPreferences(rootRef.current));
    }
    window.addEventListener('wmpc:prefs-changed', onPrefsChanged);
    let observer: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined' && rootRef.current) {
      let syncing = false;
      observer = new MutationObserver(() => {
        if (syncing) return;
        if (loadLanguage() === 'en' && loadCurrency() === 'NGN') return;
        syncing = true;
        try {
          syncPlatformDomPreferences(rootRef.current);
        } finally {
          syncing = false;
        }
      });
      observer.observe(rootRef.current, { childList: true, subtree: true, characterData: true });
    }
    return () => {
      window.removeEventListener('wmpc:prefs-changed', onPrefsChanged);
      observer?.disconnect();
    };
  }, [pathname]);

  const publicChrome = showSiteChrome(pathname);
  const mobileNavigation = showMobileBottomNavigation(pathname);
  const chrome = active && publicChrome;

  return <MarketplaceContext.Provider value={{ active, chrome }}>
    <div ref={rootRef} className={active ? styles.marketplace : undefined} data-marketplace-theme={active ? 'B2B' : undefined}>
      <AnnouncementBar />
      {active && <AdminAnnouncementBar />}
      {publicChrome ? <>
        {active ? <B2BChrome onMenuOpen={openMobileMenu} categories={categories} /> : <GlobalMenu />}
        {children}
        <AnswersAccordion items={WMPC_ANSWERS} />
        {active ? <MarketplaceFooter categories={categories} /> : <GlobalFooter categories={categories} />}
      </> : mobileNavigation ? (
        // Chrome-free routes have no public footer, whose existing bottom
        // clearance otherwise keeps closing content above the fixed bar.
        <div className="pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
      ) : children}
      {mobileNavigation && <MobileBottomNavigation />}
      {/* One shared drawer serves every shell alongside the global mobile bar. */}
      <CartDrawer />
    </div>
  </MarketplaceContext.Provider>;
}
