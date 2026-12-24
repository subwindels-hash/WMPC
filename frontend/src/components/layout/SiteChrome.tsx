'use client';
import { categoryIcon } from '@/lib/categoryIcon';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import GlobalMenu from './GlobalMenu';
import GlobalFooter from './GlobalFooter';
import AnnouncementBar from './AnnouncementBar';
import MobileBottomNavigation from './MobileBottomNavigation';
import AdminAnnouncementBar from '@/components/notifications/AnnouncementBar';
import AnswersAccordion from '@/components/seo/AnswersAccordion';
import { showAnnouncementBar, showMobileBottomNavigation, showSiteChrome } from '@/lib/navigation';
import { openMobileMenu } from '@/lib/mobileNavigationEvents';
import { WMPC_ANSWERS } from '@/lib/siteAnswers';
import SiteStyle from '@/components/homepage-builder/SiteStyle';
import { setPublishedChrome, useChrome } from '@/components/homepage-builder/chromeStore';
import { usePageLayout } from '@/components/homepage-builder/usePageLayout';
import { HomeSlidersContext } from '@/components/sliders/HomeSliders';
import { useSliders } from '@/components/sliders/useSliders';
import B2BChrome from '@/components/b2b-home/B2BChrome.lazy';
import CartDrawer from '@/components/cart/CartDrawer';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { MarketplaceContext } from '@/components/marketplace/MarketplaceContext';
import MarketplaceFooter from '@/components/marketplace/MarketplaceFooter';
import { initCurrencyRates } from '@/components/sourcing-home/preferences';
import { syncPlatformDomPreferences } from '@/lib/platformTranslations';
import { cachedGet, PUBLIC_CACHE_TTL_MS } from '@/lib/publicDataCache';
import styles from '@/components/marketplace/marketplace.module.css';

// Loaded only for pages that have builder sections.
const PageSections = dynamic(() => import('@/components/homepage-builder/PageSections'));
const SliderView = dynamic(() => import('@/components/sliders/SliderView'));

/** One theme-aware chrome for discovery, purchasing and related public pages.
 * Auth and dashboard routes retain their existing role-protected app shells.
 * A selected non-B2B theme continues to use the original global chrome.
 */
export default function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [active, setActive] = useState(false); // B2B chrome only when B2B is active (MARKETPLACE is default)
  const [template, setTemplate] = useState('MARKETPLACE');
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
      if (!cancelled) setPublishedChrome(res.data?.data?.chrome ?? null);
      if (!cancelled) setActive((preview?.toUpperCase() || res.data?.data?.template || 'MARKETPLACE') === 'B2B');
      if (!cancelled) setTemplate(preview?.toUpperCase() || res.data?.data?.template || 'MARKETPLACE');
    }).catch(() => { if (!cancelled) setActive(preview?.toUpperCase() === 'B2B'); });
    cachedGet('/products/categories', undefined, PUBLIC_CACHE_TTL_MS.categories).then(res => { if (!cancelled && Array.isArray(res.data?.data)) setCategories(res.data.data.filter((category: any) => !category.parent_id).map((category: any) => ({ ...category, icon: categoryIcon(category.slug, category.name, category.icon) }))); }).catch(() => undefined);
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
    // No MutationObserver here: Providers runs one scoped, coalesced
    // observer over document.body, which covers this subtree. Running a
    // second full-subtree observer in parallel doubled the translation
    // walk on every mutation batch. The mount/preference full syncs above
    // remain so chrome copy is correct immediately after a switch.
    return () => {
      window.removeEventListener('wmpc:prefs-changed', onPrefsChanged);
    };
  }, [pathname]);

  const publicChrome = showSiteChrome(pathname);
  const mobileNavigation = showMobileBottomNavigation(pathname);
  const announcements = showAnnouncementBar(pathname);
  const chrome = active && publicChrome;
  // The published site style. Vendor storefronts keep their vendor's own look.
  const theme = useChrome()?.theme;
  const styled = publicChrome && !/^\/(s|stores)\//.test(pathname ?? '');

  // Website builder additions for this page. The wrapper is always present so
  // the page is not remounted when they arrive.
  const { layout, preview } = usePageLayout(pathname);
  const settings = layout?.page;
  const replaced = settings?.mode === 'replace';
  // A replaced page has no <main> of its own left, so the builder supplies it.
  const Content = replaced ? 'main' : 'div';
  // Sliders assigned in the Slider Manager. They sit around the page, never in its layout.
  const sliders = useSliders(pathname);
  const slot = (position: 'top' | 'bottom') => sliders.filter((s) => s.position === position)
    .map((s, i) => <div key={s.key} data-slider-slot={position} className="px-3 sm:px-5 xl:px-8"><SliderView slider={s} eager={position === 'top' && i === 0} /></div>);
  // The Marketplace homepage places its own top sliders under its search header.
  const homeOwnsTop = pathname === '/' && template === 'MARKETPLACE';
  const content = <Content data-wmpc-content style={settings?.background ? { backgroundColor: settings.background } : { display: replaced ? 'block' : 'contents' }}>
    {!homeOwnsTop && slot('top')}
    {layout && <PageSections layout={layout} placement="before" preview={preview} />}
    {replaced ? null : <HomeSlidersContext.Provider value={homeOwnsTop ? slot('top') : null}>{children}</HomeSlidersContext.Provider>}
    {layout && <PageSections layout={layout} placement="after" preview={preview} />}
    {slot('bottom')}
  </Content>;

  return <MarketplaceContext.Provider value={{ active, chrome }}>
    <div ref={rootRef} className={active ? styles.marketplace : undefined} data-marketplace-theme={active ? 'B2B' : undefined} data-wmpc-site={styled ? '' : undefined}>
      {styled && <SiteStyle theme={theme} />}
      {announcements && <AnnouncementBar />}
      {active && <AdminAnnouncementBar />}
      {publicChrome ? <>
        {settings?.hideHeader ? null : active ? <B2BChrome onMenuOpen={openMobileMenu} categories={categories} /> : <GlobalMenu />}
        {content}
        <AnswersAccordion items={WMPC_ANSWERS} />
        {settings?.hideFooter ? null : active ? <MarketplaceFooter categories={categories} shortLabels={pathname === '/'} /> : <GlobalFooter categories={categories} shortLabels={pathname === '/'} />}
      </> : mobileNavigation ? (
        // Chrome-free routes have no public footer, whose existing bottom
        // clearance otherwise keeps closing content above the fixed bar.
        <div className="pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0 [@media(hover:hover)_and_(pointer:fine)]:pb-0">{content}</div>
      ) : content}
      {mobileNavigation && <MobileBottomNavigation />}
      {/* One shared drawer serves every shell alongside the global mobile bar. */}
      <CartDrawer />
    </div>
  </MarketplaceContext.Provider>;
}
