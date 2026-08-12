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
import { FlashDeals, RecommendedSection, CommerceTrending, CommerceNewArrivals } from '@/components/commerce-home/CommerceRails';
import { ShopLocal } from '@/components/commerce-home/LocalAndVendors';
import { CreatorSection } from '@/components/enterprise-home/CommunitySections';
import SourcingHeader from './SourcingHeader';
import SourcingNavigation from './SourcingNavigation';
import SourcingHero, { AccountPanel, PromoBannerStrip, QuickServices } from './SourcingHero';
import { DealsByCategory, GlobalSourcing, Manufacturers, SellerCTA, VerifiedSellers, WholesaleDirect } from './SourcingSections';
import MobileSourcingNav from './MobileSourcingNav';
import SourcingFooter from './SourcingFooter';
import { useSourcingHome } from './useSourcingHome';
import type { SourcingHomepageConfig } from './types';

const SECTION_FALLBACKS: Record<string, number> = {
  quickServices: 10, flashSale: 20, liveNow: 30, trending: 40, wholesale: 50, manufacturers: 60,
  verifiedSellers: 70, newArrivals: 80, dealsByCategory: 90, recommended: 100, nearby: 110,
  globalSourcing: 120, creators: 130, sellerCta: 140, promoBanner: 150,
};

export default function SourcingHome() {
  const dispatch = useDispatch();
  const auth = useSelector((state: RootState) => state.auth);
  const { data, loading } = useSourcingHome();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (getAccessToken() && !auth.isAuthenticated && !auth.isLoading) dispatch(fetchProfile() as never);
  }, [dispatch, auth.isAuthenticated, auth.isLoading]);

  const config = (data.homepage?.config ?? {}) as SourcingHomepageConfig;
  const sections = useMemo(() => new Map((config.sections ?? []).map(section => [section.key, section])), [config.sections]);
  const enabled = (key: string) => sections.get(key)?.enabled !== false;
  const order = (key: string) => sections.get(key)?.order ?? SECTION_FALLBACKS[key] ?? 1000;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f6f7fb] text-slate-900">
      <AnnouncementBar />
      <SourcingHeader onMenuOpen={() => setMenuOpen(true)} />
      <SourcingNavigation />
      <main className="mx-auto flex max-w-[1600px] flex-col gap-4 px-3 pb-24 pt-4 sm:px-5 lg:pb-12 lg:px-8">
        <div style={{ order: 5 }}>
          <SourcingHero config={config.hero} walletBalance={data.walletBalance} loading={loading} />
          <div className="mt-3 xl:hidden"><AccountPanel walletBalance={data.walletBalance} /></div>
        </div>
        {enabled('quickServices') && <div style={{ order: order('quickServices') }}><QuickServices /></div>}
        {enabled('flashSale') && <div style={{ order: order('flashSale') }}><FlashDeals products={data.products} loading={loading} /></div>}
        {enabled('liveNow') && <div style={{ order: order('liveNow') }}><LiveTabsSection streams={data.streams} loading={loading} /></div>}
        {enabled('trending') && <div style={{ order: order('trending') }}><CommerceTrending products={data.products} searches={data.trendingSearches} loading={loading} /></div>}
        {enabled('wholesale') && <div style={{ order: order('wholesale') }}><WholesaleDirect offers={data.wholesale} loading={loading} /></div>}
        {enabled('manufacturers') && <div style={{ order: order('manufacturers') }}><Manufacturers manufacturers={data.manufacturers} loading={loading} /></div>}
        {enabled('verifiedSellers') && <div style={{ order: order('verifiedSellers') }}><VerifiedSellers vendors={data.vendors} loading={loading} /></div>}
        {enabled('newArrivals') && <div style={{ order: order('newArrivals') }}><CommerceNewArrivals products={data.products} loading={loading} /></div>}
        {enabled('dealsByCategory') && <div style={{ order: order('dealsByCategory') }}><DealsByCategory products={data.products} loading={loading} /></div>}
        {enabled('recommended') && <div style={{ order: order('recommended') }}><RecommendedSection products={data.products} loading={loading} /></div>}
        {enabled('nearby') && <div style={{ order: order('nearby') }}><ShopLocal stores={data.vendors.map(vendor => ({ id: vendor.id, name: vendor.name, logo: vendor.logo ?? null, initials: vendor.initials, rating: vendor.rating, reviews: vendor.reviews, products: Math.max(1, Math.round(vendor.reviews / 4)), location: data.locationLabel.split(',')[0]?.trim() ? `${data.locationLabel.split(',')[0]?.trim()} area` : 'Online store', distanceKm: vendor.id > 0 ? null : undefined, eta: undefined, openNow: true, verified: true }))} locationLabel={data.locationLabel} loading={loading} /></div>}
        {enabled('globalSourcing') && <div style={{ order: order('globalSourcing') }}><GlobalSourcing markets={data.markets} loading={loading} /></div>}
        {enabled('creators') && <div style={{ order: order('creators') }}><CreatorSection creators={data.creators} loading={loading} /></div>}
        {enabled('sellerCta') && <div style={{ order: order('sellerCta') }}><SellerCTA /></div>}
        {enabled('promoBanner') && <div style={{ order: order('promoBanner') }}><PromoBannerStrip /></div>}
      </main>
      <SourcingFooter />
      <MobileSourcingNav categories={data.categories} menuOpen={menuOpen} onMenuClose={() => setMenuOpen(false)} />
      <AIShoppingAssistant />
      <CartDrawer />
    </div>
  );
}
