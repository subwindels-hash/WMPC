'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import AnnouncementBar from '@/components/notifications/AnnouncementBar';
import MarketplaceHeader from './MarketplaceHeader';
import MarketplaceHero from './MarketplaceHero';
import { MobileCategoryScroller } from './MobileMarketplaceNav';
import { PopularCategories, TrustServiceBar } from './TrustAndCategories';
import { AnnouncementsPanel, FeaturedProducts } from './FeaturedMarketplace';
import { PromotionalCards, TopRatedVendors } from './PromotionsAndVendors';
import FoodDepartmentCard from './FoodDepartmentCard';
import FoodQuickOrder from '@/components/food/FoodQuickOrder';
import OtherServices from './OtherServices';
import UpcomingEventsTickets from './UpcomingEventsTickets';
import RfqRequest from './RfqRequest';
import ProfessionalServices from './ProfessionalServices';
import DiscoverBestSellers from './DiscoverBestSellers';
import TopSellingProducts from './TopSellingProducts';
import MoreProducts from './MoreProducts';
import PromotionalCarousel from './PromotionalCarousel';
import PromoShoppingCarousel from './PromoShoppingCarousel';
import { PROMO_SHOPPING_DEFAULT_COPY } from './promoCarousel';
import GiftCardBrands from './GiftCardBrands';
import BrowsingHistoryRecommendations from './BrowsingHistoryRecommendations';
import ProductPickForYou from './ProductPickForYou';
import ProductCategoriesShowcase from './ProductCategoriesShowcase';
import { useMarketplaceHome } from './useMarketplaceHome';
import type { HomeCategory, MarketplaceHomepageConfig } from './types';

function MobileSubscriptionPromo() {
  return <section style={{ background: "linear-gradient(135deg,#8c6908 0%,#b8860b 14%,#d4af37 32%,#f7e084 52%,#d4af37 74%,#b8860b 88%,#7a5a06 100%)" }} className="relative overflow-hidden rounded-xl border border-[#b8860b]/60 p-5 text-[#2b1f06] shadow-lg shadow-amber-900/20 xl:hidden"><p className="text-[9px] font-black uppercase tracking-widest text-[#3b2a05]">Vendor subscriptions</p><h2 className="mt-2 text-2xl font-black leading-tight">Support. Save. Succeed.</h2><p className="mt-2 max-w-xs text-xs leading-5 text-[#3b2a05]">Subscribe to your favorite vendors and unlock exclusive products, discounts and community perks.</p><Link href="/subscriptions" className="mt-4 inline-flex rounded-lg bg-[#2b1f06] px-4 py-2 text-[10px] font-bold text-[#f7e084] hover:bg-[#3b2a05]">Explore Subscriptions</Link><span className="absolute -bottom-4 right-4 text-8xl text-[#2b1f06]/20">♛</span></section>;
}

export default function MarketplaceHome({ initialCategories = [] }: { initialCategories?: HomeCategory[] }) {
  const { data, loading } = useMarketplaceHome(initialCategories);

  const config = (data.homepage?.config ?? {}) as MarketplaceHomepageConfig;
  const sections = useMemo(() => new Map((config.sections ?? []).map(section => [section.key, section])), [config.sections]);
  const enabled = (key: string) => sections.get(key)?.enabled !== false;
  const order = (key: string, fallback: number) => sections.get(key)?.order ?? fallback;

  return <div className="min-h-screen overflow-x-hidden bg-[#f7f7fb] text-slate-900">
    <AnnouncementBar/>
    <MarketplaceHeader categories={data.categories} walletBalance={data.walletBalance}/>
    <MobileCategoryScroller categories={data.categories}/>
    <main className="mx-auto flex max-w-[1540px] flex-col gap-3 px-3 pb-24 pt-3 sm:px-5 xl:pb-10 xl:px-8">
      <Link href="/software-licensing" className="group flex flex-col justify-between gap-3 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-950 to-indigo-900 px-5 py-4 text-white shadow-sm sm:flex-row sm:items-center sm:px-7">
        <span><span className="block text-[10px] font-bold uppercase tracking-[.18em] text-violet-200">WMPC Software Licensing</span><span className="mt-1 block text-lg font-extrabold">Discover licensed digital software</span><span className="mt-1 block text-sm text-violet-100">Shop software, manage your licenses, or verify a key.</span></span>
        <span className="inline-flex w-fit items-center rounded-lg bg-white px-4 py-2 text-sm font-bold text-violet-950 transition group-hover:bg-violet-100">Explore licensing →</span>
      </Link>
      {enabled('hero') ? <div style={{ order: order('hero', 10) }}><MarketplaceHero categories={data.categories} streams={data.streams} streamsUnavailable={data.streamsUnavailable} vendors={data.vendors} config={config.hero} loading={loading} between={<OtherServices/>}/>{/* 13/40 is 65% of the former half-width; xl restores a full-width stack. */}<div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,27fr)_minmax(0,13fr)] xl:grid-cols-1"><MobileSubscriptionPromo/>{enabled('announcements') && <AnnouncementsPanel announcements={data.announcements} loading={loading}/>}</div></div> : (
        /* Keep this core navigation visible even when the hero is disabled. */
        <div style={{ order: 11 }}><OtherServices/></div>
      )}
      {/* Department separation (2026-10-31): the homepage product sections show
          general marketplace products only. Food listings live on the Food
          Vendors page — the quick order rail below lists food vendors (not food
          products) from the dedicated /food/vendors endpoint, and the Food
          Vendors department card sits below Gift cards. */}
      {/* Popular Categories and Promotions in motion share an order slot; the
          quick food order rail leads that slot, so section ordering keeps it
          above Popular Categories and above Promotions in motion. Product
          discovery follows afterward. */}
      <div className="flex min-w-0 flex-col gap-3" style={{ order: order('popularCategories', 30) }}>
        {enabled('foodVendors') && <FoodQuickOrder limit={4}/>}
        {enabled('popularCategories') && <PopularCategories categories={data.categories} loading={loading && data.categories.length === 0}/>}
        {enabled('promoCarousel') && <PromotionalCarousel config={config.promotionalCarousel} loading={loading}/>}
      </div>
      {enabled('topSellingProducts') && (
        <div className="min-w-0" style={{ order: order('topSellingProducts', 32) }}>
          <TopSellingProducts/>
        </div>
      )}
      {enabled('discoverBestSellers') && (
        <div className="min-w-0" style={{ order: order('discoverBestSellers', 35) }}>
          <DiscoverBestSellers products={data.products} loading={loading}/>
        </div>
      )}
      {enabled('featuredProducts') && <div className="min-w-0" style={{ order: order('featuredProducts', 40) }}><FeaturedProducts products={data.products} loading={loading}/></div>}
      {enabled('productPickForYou') && <div style={{ order: order('productPickForYou', order('moreProducts', 45) - 1) }}><ProductPickForYou products={data.products} loading={loading}/></div>}
      {enabled('categoryShowcase') && <div style={{ order: order('categoryShowcase', order('productPickForYou', order('moreProducts', 45) - 1)) }}><ProductCategoriesShowcase categories={data.categories} products={data.products} config={config.categoryShowcase} loading={loading}/></div>}
      <div className="flex min-w-0 flex-col gap-3" style={{ order: order('moreProducts', 45) }}>
        {enabled('moreProducts') && <MoreProducts products={data.products} loading={loading}/>}
        {/* Shopping promotions sit directly under More products to explore;
            keep the independent carousel switch and links intact. */}
        {enabled('promoShoppingCarousel') && (
          <PromoShoppingCarousel
            title={config.promoShoppingCarousel?.title || PROMO_SHOPPING_DEFAULT_COPY.title}
            subtitle={config.promoShoppingCarousel?.subtitle || PROMO_SHOPPING_DEFAULT_COPY.subtitle}
            imageFit={config.promoShoppingCarousel?.imageFit}
          />
        )}
        {enabled('giftCards') && <GiftCardBrands/>}
        {/* Food Vendors department card: entry point into the dedicated food
            department, placed directly below Gift cards. */}
        {enabled('foodVendors') && <FoodDepartmentCard/>}
        <BrowsingHistoryRecommendations/>
      </div>
      {enabled('promotions') && <div style={{ order: order('promotions', 50) }}><PromotionalCards/></div>}
      {enabled('upcomingEvents') && <div style={{ order: order('upcomingEvents', 65) }}><UpcomingEventsTickets/></div>}
      {enabled('rfqRequest') && <div style={{ order: order('rfqRequest', 66) }}><RfqRequest/></div>}
      {enabled('professionalServices') && <div style={{ order: order('professionalServices', 67) }}><ProfessionalServices/></div>}
      {/* Top Rated Vendors is pinned to the end of the page, directly above the footer. */}
      {enabled('topVendors') && <div style={{ order: 1000 }}><TopRatedVendors vendors={data.vendors} loading={loading}/></div>}
      {/* Trust bar is pinned last, directly above the footer. */}
      {enabled('trust') && <div style={{ order: 1100 }}><TrustServiceBar/></div>}
    </main>
  </div>;
}
