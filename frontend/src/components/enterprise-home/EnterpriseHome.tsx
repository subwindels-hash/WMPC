'use client';

import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { fetchProfile } from '@/store/authSlice';
import { getAccessToken } from '@/lib/api';
import AnnouncementBar from '@/components/notifications/AnnouncementBar';
import CartDrawer from '@/components/cart/CartDrawer';
import EnterpriseHeader from './EnterpriseHeader';
import EnterpriseNavigation from './EnterpriseNavigation';
import MobileEnterpriseNav from './MobileEnterpriseNav';
import { EnterpriseHero, QuickCategories } from './EnterpriseHero';
import { FlashSale, TodaysDeals, TrendingNow } from './DealSections';
import { BestSellers, HighlyRated, NewArrivals, RecommendedSection } from './ProductRails';
import { LiveShopping, NearbyMarketplace, PopularCategoryGrid, PopularStores, VideoShopping } from './DiscoverySections';
import { CreatorSection, DigitalMarketplace, FeaturedVendors, GiftCardSection, ServicesSection } from './CommunitySections';
import { DiscoverSection, PaymentOptions, ReviewsSection, ShopSafely, ShopWithConfidence } from './TrustSections';
import AIShoppingAssistant from './AIShoppingAssistant';
import EnterpriseFooter from './EnterpriseFooter';
import { useEnterpriseHome } from './useEnterpriseHome';
import type { EnterpriseHomepageConfig } from './types';

const SECTION_FALLBACKS: Record<string, number> = {
  hero: 10, quickCategories: 20, flashSale: 30, trending: 40, popularCategories: 50, recommended: 60,
  liveShopping: 70, bestSellers: 80, newArrivals: 90, popularStores: 100, nearby: 110, services: 120,
  creators: 130, videoShopping: 140, digital: 150, featuredVendors: 160, giftCards: 170, trust: 180,
  reviews: 190, discover: 200,
};

export default function EnterpriseHome() {
  const dispatch = useDispatch();
  const auth = useSelector((state: RootState) => state.auth);
  const { data, loading } = useEnterpriseHome();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (getAccessToken() && !auth.isAuthenticated && !auth.isLoading) dispatch(fetchProfile() as never);
  }, [dispatch, auth.isAuthenticated, auth.isLoading]);

  const config = (data.homepage?.config ?? {}) as EnterpriseHomepageConfig;
  const sections = useMemo(() => new Map((config.sections ?? []).map(section => [section.key, section])), [config.sections]);
  const enabled = (key: string) => sections.get(key)?.enabled !== false;
  const order = (key: string) => sections.get(key)?.order ?? SECTION_FALLBACKS[key] ?? 1000;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f6f7fb] text-slate-900">
      <AnnouncementBar />
      <EnterpriseHeader data={data} onMenuOpen={() => setMenuOpen(true)} />
      <EnterpriseNavigation categories={data.categories} />
      <main className="mx-auto flex max-w-[1600px] flex-col gap-4 px-3 pb-24 pt-4 sm:px-5 lg:pb-12 lg:px-8">
        {enabled('hero') && <div style={{ order: order('hero') }}><EnterpriseHero config={config.hero} loading={loading} /></div>}
        {enabled('quickCategories') && <div style={{ order: order('quickCategories') }}><QuickCategories categories={data.categories} loading={loading} /></div>}
        {enabled('flashSale') && <div style={{ order: order('flashSale') }}><FlashSale products={data.products} loading={loading} /></div>}
        {enabled('trending') && <div style={{ order: order('trending') }}><TrendingNow products={data.products} searches={data.trendingSearches} loading={loading} /></div>}
        {enabled('popularCategories') && <div style={{ order: order('popularCategories') }}><PopularCategoryGrid categories={data.categories} loading={loading} /></div>}
        {enabled('recommended') && <div style={{ order: order('recommended') }}><RecommendedSection products={data.products} loading={loading} /></div>}
        {enabled('liveShopping') && <div style={{ order: order('liveShopping') }}><LiveShopping streams={data.streams} loading={loading} /></div>}
        {enabled('bestSellers') && <div style={{ order: order('bestSellers') }}><BestSellers products={data.products} loading={loading} /></div>}
        {enabled('newArrivals') && <div style={{ order: order('newArrivals') }}><NewArrivals products={data.products} loading={loading} /></div>}
        {enabled('popularStores') && <div style={{ order: order('popularStores') }}><PopularStores stores={data.stores} loading={loading} /></div>}
        {enabled('nearby') && <div style={{ order: order('nearby') }}><NearbyMarketplace stores={data.stores} locationLabel={data.locationLabel} loading={loading} /></div>}
        {enabled('services') && <div style={{ order: order('services') }}><ServicesSection services={data.services} loading={loading} /></div>}
        {enabled('creators') && <div style={{ order: order('creators') }}><CreatorSection creators={data.creators} loading={loading} /></div>}
        {enabled('videoShopping') && <div style={{ order: order('videoShopping') }}><VideoShopping streams={data.streams} products={data.products} loading={loading} /></div>}
        {enabled('digital') && <div style={{ order: order('digital') }}><DigitalMarketplace loading={loading} /></div>}
        {enabled('featuredVendors') && <div style={{ order: order('featuredVendors') }}><FeaturedVendors banners={data.banners} loading={loading} /></div>}
        {enabled('giftCards') && <div style={{ order: order('giftCards') }}><GiftCardSection /></div>}
        {enabled('trust') && <div style={{ order: order('trust') }}><ShopWithConfidence /><div className="mt-4"><ShopSafely /></div><div className="mt-4"><PaymentOptions /></div></div>}
        {enabled('reviews') && <div style={{ order: order('reviews') }}><ReviewsSection reviews={data.reviews} loading={loading} /></div>}
        {enabled('discover') && <div style={{ order: order('discover') }}><DiscoverSection items={data.discover} loading={loading} /></div>}
      </main>
      <EnterpriseFooter />
      <MobileEnterpriseNav categories={data.categories} menuOpen={menuOpen} onMenuClose={() => setMenuOpen(false)} />
      <AIShoppingAssistant />
      <CartDrawer />
    </div>
  );
}
