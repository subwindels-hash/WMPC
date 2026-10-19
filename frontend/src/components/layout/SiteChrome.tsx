'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import api from '@/lib/api';
import GlobalMenu from './GlobalMenu';
import GlobalFooter from './GlobalFooter';
import AnnouncementBar from './AnnouncementBar';
import AdminAnnouncementBar from '@/components/notifications/AnnouncementBar';
import { showSiteChrome } from '@/lib/navigation';
import B2BHeader from '@/components/b2b-home/B2BHeader';
import B2BNavigation from '@/components/b2b-home/B2BNavigation';
import MobileB2BNav from '@/components/b2b-home/MobileB2BNav';
import CartDrawer from '@/components/cart/CartDrawer';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { MarketplaceContext } from '@/components/marketplace/MarketplaceContext';
import MarketplaceFooter from '@/components/marketplace/MarketplaceFooter';
import styles from '@/components/marketplace/marketplace.module.css';

/** One theme-aware chrome for discovery, purchasing and related public pages.
 * Auth and dashboard routes retain their existing role-protected app shells.
 * A selected non-B2B theme continues to use the original global chrome.
 * Classic Storefront is the platform default, so the global chrome is also
 * the offline/unavailable-config fallback.
 */
export default function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [active, setActive] = useState(false); // Classic default: B2B chrome only when B2B is active
  const [categories, setCategories] = useState<HomeCategory[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const preview = new URLSearchParams(window.location.search).get('preview');
    api.get('/storefront/homepage').then(res => {
      if (!cancelled) setActive((preview?.toUpperCase() || res.data?.data?.template || 'CLASSIC') === 'B2B');
    }).catch(() => { if (!cancelled) setActive(preview?.toUpperCase() === 'B2B'); });
    api.get('/products/categories').then(res => { if (!cancelled && Array.isArray(res.data?.data)) setCategories(res.data.data); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  useEffect(() => setMenuOpen(false), [pathname]);
  const chrome = active && showSiteChrome(pathname);
  return <MarketplaceContext.Provider value={{ active, chrome }}>
    <div className={active ? styles.marketplace : undefined} data-marketplace-theme={active ? 'B2B' : undefined}>
      <AnnouncementBar />
      {active && <AdminAnnouncementBar />}
      {showSiteChrome(pathname) ? <>
        {active ? <><B2BHeader onMenuOpen={() => setMenuOpen(true)} /><B2BNavigation categories={categories} /></> : <GlobalMenu />}
        {children}
        {active ? <MarketplaceFooter /> : <GlobalFooter />}
        {active && <><MobileB2BNav categories={categories} menuOpen={menuOpen} onMenuClose={() => setMenuOpen(false)} /><CartDrawer /></>}
      </> : children}
    </div>
  </MarketplaceContext.Provider>;
}
