'use client';

import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { fetchProfile } from '@/store/authSlice';
import { getAccessToken } from '@/lib/api';
import AnnouncementBar from '@/components/notifications/AnnouncementBar';
import CartDrawer from '@/components/cart/CartDrawer';
import CommerceHeader from './CommerceHeader';
import CommerceNavigation from './CommerceNavigation';
import MobileCommerceNav from './MobileCommerceNav';
import { CommerceCategoryGrid, CommerceHero, QuickCategoryCards } from './CommerceHero';
import { CommerceBestSellers, CommerceNewArrivals, CommerceTrending, ContinueShopping, BuyAgain, FlashDeals, RecommendedSection } from './CommerceRails';
import { TodaysDeals } from '@/components/enterprise-home/DealSections';
import { LiveTabsSection, VendorStories } from './LiveAndStories';
import { CommerceAgriculture, CommerceDigital, CommerceFood, CommerceServices } from './MarketplacesSections';
import { ShopLocal, VendorSpotlight } from './LocalAndVendors';
import { AIShoppingSection } from './AIShoppingSection';
import { CommerceDelivery, CommercePayments, CommerceTrust } from './CommerceTrust';
import { CreatorSection } from '@/components/enterprise-home/CommunitySections';
import { GiftCardSection } from '@/components/enterprise-home/CommunitySections';
import CommerceFooter from './CommerceFooter';
import AIShoppingAssistant from '@/components/enterprise-home/AIShoppingAssistant';
import { useCommerceHome } from './useCommerceHome';
import type { CommerceHomepageConfig } from './types';

const SECTION_FALLBACKS: Record<string, number> = {
  hero: 10, quickCards: 20, liveNow: 30, flashDeals: 40, todaysDeals: 50, shopByCategory: 60,
  bestSellers: 70, trending: 80, recommended: 90, continueShopping: 100, buyAgain: 110,
  featuredVendors: 120, shopLocal: 130, stories: 140, creatorShopping: 150, aiShopping: 160,
  services: 170, digital: 180, food: 190, agriculture: 200, giftCards: 210, trust: 220, delivery: 230,
};

export default function CommerceHome() {
  const dispatch = useDispatch();
  const auth = useSelector((state: RootState) => state.auth);
  const { data, loading } = useCommerceHome();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (getAccessToken() && !auth.isAuthenticated && !auth.isLoading) dispatch(fetchProfile() as never);
  }, [dispatch, auth.isAuthenticated, auth.isLoading]);

  const config = (data.homepage?.config ?? {}) as CommerceHomepageConfig;
  const sections = useMemo(() => new Map((config.sections ?? []).map(section => [section.key, section])), [config.sections]);
  const enabled = (key: string) => sections.get(key)?.enabled !== false;
  const order = (key: string) => sections.get(key)?.order ?? SECTION_FALLBACKS[key] ?? 1000;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f6f7fb] text-slate-900">
      <AnnouncementBar />
      <CommerceHeader data={data} onMenuOpen={() => setMenuOpen(true)} />
      <CommerceNavigation categories={data.categories} />
      <main className="mx-auto flex max-w-[1600px] flex-col gap-4 px-3 pb-24 pt-4 sm:px-5 lg:pb-12 lg:px-8">
        {enabled('hero') && <div style={{ order: order('hero') }}><CommerceHero config={config.hero} loading={loading} /></div>}
        {enabled('quickCards') && <div style={{ order: order('quickCards') }}><QuickCategoryCards /></div>}
        {enabled('liveNow') && <div style={{ order: order('liveNow') }}><LiveTabsSection streams={data.streams} loading={loading} /></div>}
        {enabled('flashDeals') && <div style={{ order: order('flashDeals') }}><FlashDeals products={data.products} loading={loading} /></div>}
        {enabled('todaysDeals') && <div style={{ order: order('todaysDeals') }}><TodaysDeals products={data.products} loading={loading} /></div>}
        {enabled('shopByCategory') && <div style={{ order: order('shopByCategory') }}><CommerceCategoryGrid categories={data.categories} loading={loading} /></div>}
        {enabled('bestSellers') && <div style={{ order: order('bestSellers') }}><CommerceBestSellers products={data.products} loading={loading} /></div>}
        {enabled('trending') && <div style={{ order: order('trending') }}><CommerceTrending products={data.products} searches={data.trendingSearches} loading={loading} /></div>}
        {enabled('recommended') && <div style={{ order: order('recommended') }}><RecommendedSection products={data.products} loading={loading} /></div>}
        {enabled('continueShopping') && <div style={{ order: order('continueShopping') }}><ContinueShopping items={data.recentlyViewed} loading={loading} /></div>}
        {enabled('buyAgain') && <div style={{ order: order('buyAgain') }}><BuyAgain items={data.buyAgain} loading={loading} /></div>}
        {enabled('featuredVendors') && <div style={{ order: order('featuredVendors') }}><VendorSpotlight stores={data.stores} banners={data.banners ?? []} loading={loading} /></div>}
        {enabled('shopLocal') && <div style={{ order: order('shopLocal') }}><ShopLocal stores={data.stores} locationLabel={data.locationLabel} loading={loading} /></div>}
        {enabled('stories') && <div style={{ order: order('stories') }}><VendorStories stories={data.stories} loading={loading} /></div>}
        {enabled('creatorShopping') && <div style={{ order: order('creatorShopping') }}><CreatorSection creators={data.creators} loading={loading} /></div>}
        {enabled('aiShopping') && <div style={{ order: order('aiShopping') }}><AIShoppingSection products={data.products} /></div>}
        {enabled('services') && <div style={{ order: order('services') }}><CommerceServices services={data.services} loading={loading} /></div>}
        {enabled('digital') && <div style={{ order: order('digital') }}><CommerceDigital loading={loading} /></div>}
        {enabled('food') && <div style={{ order: order('food') }}><CommerceFood products={data.products} loading={loading} /></div>}
        {enabled('agriculture') && <div style={{ order: order('agriculture') }}><CommerceAgriculture products={data.products} loading={loading} /></div>}
        {enabled('giftCards') && <div style={{ order: order('giftCards') }}><GiftCardSection /></div>}
        {enabled('trust') && <div style={{ order: order('trust') }}><CommerceTrust /><div className="mt-4"><CommercePayments /></div></div>}
        {enabled('delivery') && <div style={{ order: order('delivery') }}><CommerceDelivery /></div>}
      </main>
      <CommerceFooter />
      <MobileCommerceNav categories={data.categories} menuOpen={menuOpen} onMenuClose={() => setMenuOpen(false)} />
      <AIShoppingAssistant />
      <CartDrawer />
    </div>
  );
}
