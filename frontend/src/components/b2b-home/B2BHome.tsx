'use client';

import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { fetchProfile } from '@/store/authSlice';
import { getAccessToken } from '@/lib/api';
import AnnouncementBar from '@/components/notifications/AnnouncementBar';
import CartDrawer from '@/components/cart/CartDrawer';
import AIShoppingAssistant from '@/components/enterprise-home/AIShoppingAssistant';
import { LiveTabsSection } from '@/components/commerce-home/LiveAndStories';
import { FlashDeals, RecommendedSection, CommerceTrending, CommerceNewArrivals, CommerceBestSellers } from '@/components/commerce-home/CommerceRails';
import { ShopLocal } from '@/components/commerce-home/LocalAndVendors';
import { CreatorSection, ServicesSection } from '@/components/enterprise-home/CommunitySections';
import { CommerceTrust, CommerceDelivery } from '@/components/commerce-home/CommerceTrust';
import { VerifiedSellers, Manufacturers, WholesaleDirect } from '@/components/sourcing-home/SourcingSections';
import B2BHeader from './B2BHeader';
import B2BNavigation from './B2BNavigation';
import { B2BHero, CategoriesForYou, QuickLinks } from './B2BHero';
import { AppPromo, FrequentlySearched, Inspiration, RfqSection, ShopNigeria, ShopWithPhoto, VoiceShopping } from './B2BSections';
import { DEMO_INSPIRATION } from './demoData';
import MobileB2BNav from './MobileB2BNav';
import B2BFooter from './B2BFooter';
import { useB2BHome } from './useB2BHome';
import type { B2BHomepageConfig } from './types';

const SECTION_FALLBACKS: Record<string, number> = {
  hero: 10, quickLinks: 20, flashDeals: 30, liveShopping: 40, categoriesForYou: 50, trending: 60,
  topDeals: 70, newArrivals: 80, verifiedVendors: 90, manufacturers: 100, wholesale: 110, rfq: 120,
  shopWithPhoto: 130, aiAssistant: 140, voiceShopping: 150, shopNearYou: 160, shopNigeria: 170,
  bestSellers: 180, inspiration: 190, liveNow: 200, services: 210, recommended: 220,
  frequentlySearched: 230, trust: 240, appPromo: 250,
};

export default function B2BHome() {
  const dispatch = useDispatch();
  const auth = useSelector((state: RootState) => state.auth);
  const { data, loading } = useB2BHome();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (getAccessToken() && !auth.isAuthenticated && !auth.isLoading) dispatch(fetchProfile() as never);
  }, [dispatch, auth.isAuthenticated, auth.isLoading]);

  const config = (data.homepage?.config ?? {}) as B2BHomepageConfig;
  const sections = useMemo(() => new Map((config.sections ?? []).map(section => [section.key, section])), [config.sections]);
  const enabled = (key: string) => sections.get(key)?.enabled !== false;
  const order = (key: string) => sections.get(key)?.order ?? SECTION_FALLBACKS[key] ?? 1000;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f6f7fb] text-slate-900">
      <AnnouncementBar />
      <B2BHeader onMenuOpen={() => setMenuOpen(true)} />
      <B2BNavigation categories={data.categories} />
      <main className="mx-auto flex max-w-[1600px] flex-col gap-4 px-3 pb-24 pt-4 sm:px-5 lg:pb-12 lg:px-8">
        {enabled('hero') && <div style={{ order: order('hero') }}><B2BHero config={config.hero} loading={loading} /></div>}
        {enabled('quickLinks') && <div style={{ order: order('quickLinks') }}><QuickLinks /></div>}
        {enabled('flashDeals') && <div style={{ order: order('flashDeals') }}><FlashDeals products={data.products} loading={loading} /></div>}
        {enabled('liveShopping') && <div style={{ order: order('liveShopping') }}><LiveTabsSection streams={data.streams} loading={loading} /></div>}
        {enabled('categoriesForYou') && <div style={{ order: order('categoriesForYou') }}><CategoriesForYou categories={data.categories} loading={loading} /></div>}
        {enabled('trending') && <div style={{ order: order('trending') }}><CommerceTrending products={data.products} searches={data.trendingSearches.slice(0, 6)} loading={loading} /></div>}
        {enabled('topDeals') && <div style={{ order: order('topDeals') }}><CommerceBestSellers products={data.products} loading={loading} /></div>}
        {enabled('newArrivals') && <div style={{ order: order('newArrivals') }}><CommerceNewArrivals products={data.products} loading={loading} /></div>}
        {enabled('verifiedVendors') && <div style={{ order: order('verifiedVendors') }}><VerifiedSellers vendors={data.vendors} loading={loading} /></div>}
        {enabled('manufacturers') && <div style={{ order: order('manufacturers') }}><Manufacturers manufacturers={data.manufacturers} loading={loading} /></div>}
        {enabled('wholesale') && <div style={{ order: order('wholesale') }}><WholesaleDirect offers={data.wholesale} loading={loading} /></div>}
        {enabled('rfq') && <div style={{ order: order('rfq') }}><RfqSection locationLabel={data.locationLabel} /></div>}
        {enabled('shopWithPhoto') && <div style={{ order: order('shopWithPhoto') }}><ShopWithPhoto /></div>}
        {enabled('voiceShopping') && <div style={{ order: order('voiceShopping') }}><VoiceShopping /></div>}
        {enabled('shopNearYou') && <div style={{ order: order('shopNearYou') }}><ShopLocal stores={data.vendors.map(vendor => ({ id: vendor.id, name: vendor.name, logo: vendor.logo ?? null, initials: vendor.initials, rating: vendor.rating, reviews: vendor.reviews, products: Math.max(1, Math.round(vendor.reviews / 4)), location: data.locationLabel.split(',')[0]?.trim() ? `${data.locationLabel.split(',')[0]?.trim()} area` : 'Online store', distanceKm: vendor.id > 0 ? null : undefined, eta: undefined, openNow: true, verified: true }))} locationLabel={data.locationLabel} loading={loading} /></div>}
        {enabled('shopNigeria') && <div style={{ order: order('shopNigeria') }}><ShopNigeria locationLabel={data.locationLabel} /></div>}
        {enabled('bestSellers') && <div style={{ order: order('bestSellers') }}><CommerceBestSellers products={data.products} loading={loading} /></div>}
        {enabled('inspiration') && <div style={{ order: order('inspiration') }}><Inspiration items={DEMO_INSPIRATION} loading={loading} /></div>}
        {enabled('liveNow') && <div style={{ order: order('liveNow') }}><LiveTabsSection streams={data.streams} loading={loading} /></div>}
        {enabled('services') && <div style={{ order: order('services') }}><ServicesSection services={data.services} loading={loading} /></div>}
        {enabled('recommended') && <div style={{ order: order('recommended') }}><RecommendedSection products={data.products} loading={loading} /></div>}
        {enabled('frequentlySearched') && <div style={{ order: order('frequentlySearched') }}><FrequentlySearched searches={data.trendingSearches} loading={loading} /></div>}
        {enabled('trust') && <div style={{ order: order('trust') }}><CommerceTrust /><div className="mt-4"><CommerceDelivery /></div></div>}
        {enabled('appPromo') && <div style={{ order: order('appPromo') }}><AppPromo /></div>}
      </main>
      <B2BFooter />
      <MobileB2BNav categories={data.categories} menuOpen={menuOpen} onMenuClose={() => setMenuOpen(false)} />
      <AIShoppingAssistant />
      <CartDrawer />
    </div>
  );
}
