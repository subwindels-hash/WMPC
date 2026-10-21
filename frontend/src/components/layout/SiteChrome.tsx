'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import api from '@/lib/api';
import GlobalMenu from './GlobalMenu';
import GlobalFooter from './GlobalFooter';
import AnnouncementBar from './AnnouncementBar';
import AdminAnnouncementBar from '@/components/notifications/AnnouncementBar';
import AnswersAccordion from '@/components/seo/AnswersAccordion';
import { showSiteChrome } from '@/lib/navigation';
import { WMPC_ANSWERS } from '@/lib/siteAnswers';
import B2BHeader from '@/components/b2b-home/B2BHeader';
import B2BNavigation from '@/components/b2b-home/B2BNavigation';
import MobileB2BNav from '@/components/b2b-home/MobileB2BNav';
import CartDrawer from '@/components/cart/CartDrawer';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { MarketplaceContext } from '@/components/marketplace/MarketplaceContext';
import MarketplaceFooter from '@/components/marketplace/MarketplaceFooter';
import { initCurrencyRates, loadCurrency, loadLanguage } from '@/components/sourcing-home/preferences';
import { syncPlatformDomPreferences } from '@/lib/platformTranslations';
import styles from '@/components/marketplace/marketplace.module.css';

/** One theme-aware chrome for discovery, purchasing and related public pages.
 * Auth and dashboard routes retain their existing role-protected app shells.
 * A selected non-B2B theme continues to use the original global chrome.
 */
export default function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [active, setActive] = useState(false); // B2B chrome only when B2B is active (MARKETPLACE is default)
  const [categories, setCategories] = useState<HomeCategory[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [, setPrefsTick] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    if (process.env.NODE_ENV !== 'test') {
      initCurrencyRates();
    }
    const preview = new URLSearchParams(window.location.search).get('preview');
    api.get('/storefront/homepage').then(res => {
      if (!cancelled) setActive((preview?.toUpperCase() || res.data?.data?.template || 'MARKETPLACE') === 'B2B');
    }).catch(() => { if (!cancelled) setActive(preview?.toUpperCase() === 'B2B'); });
    api.get('/products/categories').then(res => { if (!cancelled && Array.isArray(res.data?.data)) setCategories(res.data.data); }).catch(() => undefined);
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
  useEffect(() => setMenuOpen(false), [pathname]);
  const chrome = active && showSiteChrome(pathname);
  return <MarketplaceContext.Provider value={{ active, chrome }}>
    <div ref={rootRef} className={active ? styles.marketplace : undefined} data-marketplace-theme={active ? 'B2B' : undefined}>
      <AnnouncementBar />
      {active && <AdminAnnouncementBar />}
      {showSiteChrome(pathname) ? <>
        {active ? <><B2BHeader onMenuOpen={() => setMenuOpen(true)} /><B2BNavigation categories={categories} /></> : <GlobalMenu />}
        {children}
        <AnswersAccordion items={WMPC_ANSWERS} />
        {active ? <MarketplaceFooter categories={categories} /> : <GlobalFooter categories={categories} />}
        {active && <><MobileB2BNav categories={categories} menuOpen={menuOpen} onMenuClose={() => setMenuOpen(false)} /><CartDrawer /></>}
      </> : children}
    </div>
  </MarketplaceContext.Provider>;
}
