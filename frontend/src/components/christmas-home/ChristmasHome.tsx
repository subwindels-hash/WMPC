'use client';

import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { fetchProfile } from '@/store/authSlice';
import { fetchWishlist } from '@/store/session3Slices';
import { getAccessToken } from '@/lib/api';
import CartDrawer from '@/components/cart/CartDrawer';
import AIShoppingAssistant from '@/components/enterprise-home/AIShoppingAssistant';
import type { Product } from '@/types/product.types';

import ChristmasAnnouncementBar from './ChristmasAnnouncementBar';
import ChristmasAtmosphere from './ChristmasAtmosphere';
import ChristmasHeader from './ChristmasHeader';
import ChristmasNavigation from './ChristmasNavigation';
import ChristmasFooter from './ChristmasFooter';
import MobileChristmasNav, { ChristmasLiveToasts, MobileChristmasSearch } from './MobileChristmas';
import { ChristmasBenefits, ChristmasCountdown, ChristmasHero, ChristmasQuickCards } from './ChristmasHero';
import {
  ChristmasAIGiftFinder, ChristmasBudgets, ChristmasCategories, ChristmasCollection,
  ChristmasFlashDeals, ChristmasGiftCards, ChristmasGiftGuide, ChristmasLiveNow, PopularThisChristmas,
} from './ChristmasSections';
import {
  ChristmasCommunity, ChristmasDelivery, ChristmasNearYou, ChristmasServices, ChristmasTrust,
  CreatorChristmasPicks, FeaturedChristmasVendors,
} from './ChristmasCommunity';
import { useChristmasHome } from './useChristmasHome';
import type { ChristmasHomepageConfig } from './types';

/**
 * HOMEPAGE 6 — WMPC Merry Christmas seasonal marketplace homepage.
 *
 * Fully modular: every section below is enabled/disabled and ordered from
 * `config.sections[]` in the Homepage Manager (§50), and the whole campaign
 * is scheduled through `config.campaign` (§49). Nothing is hard-coded.
 */

const SECTION_FALLBACKS: Record<string, number> = {
  hero: 10, benefits: 20, countdown: 30, quickCards: 40, liveNow: 50, flashDeals: 60,
  topCategories: 70, popular: 80, giftGuide: 90, decor: 100, fashion: 110, food: 120,
  toys: 130, giftCards: 140, aiGiftFinder: 150, giftsByBudget: 160, featuredVendors: 170,
  shopNearYou: 180, creatorPicks: 190, community: 200, services: 210, delivery: 220, trust: 230,
};

/** Matches products to a festive collection by tags/name/type/category. */
function collect(products: Product[], keywords: string[], types?: string[]): Product[] {
  const matches = products.filter(product => {
    const haystack = `${product.name} ${product.tags?.join(' ') ?? ''} ${product.category?.name ?? ''}`.toLowerCase();
    const typeMatch = types ? types.includes(String(product.product_type || '').toUpperCase()) : false;
    return typeMatch || keywords.some(keyword => haystack.includes(keyword));
  });
  // Never render an empty rail when the catalog has stock — fall back to the feed.
  return matches.length >= 4 ? matches : [...matches, ...products.filter(product => !matches.includes(product))].slice(0, 10);
}

export default function ChristmasHome() {
  const dispatch = useDispatch();
  const auth = useSelector((state: RootState) => state.auth);
  const { data, loading } = useChristmasHome();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    if (getAccessToken() && !auth.isAuthenticated && !auth.isLoading) dispatch(fetchProfile() as never);
  }, [dispatch, auth.isAuthenticated, auth.isLoading]);

  useEffect(() => {
    if (auth.isAuthenticated) dispatch(fetchWishlist() as never);
  }, [dispatch, auth.isAuthenticated]);

  const config = (data.homepage?.config ?? {}) as ChristmasHomepageConfig;
  const campaign = config.campaign;

  const sections = useMemo(
    () => new Map((config.sections ?? []).map(section => [section.key, section])),
    [config.sections],
  );
  const enabled = (key: string) => sections.get(key)?.enabled !== false;
  const order = (key: string) => sections.get(key)?.order ?? SECTION_FALLBACKS[key] ?? 1000;

  const decor = useMemo(() => collect(data.products, ['christmas', 'tree', 'light', 'ornament', 'wreath', 'stocking', 'decor', 'table']), [data.products]);
  const fashion = useMemo(() => collect(data.products, ['sweater', 'dress', 'suit', 'shoe', 'fashion', 'outfit', 'scarf']), [data.products]);
  const food = useMemo(() => collect(data.products, ['hamper', 'chocolate', 'cookie', 'drink', 'baking', 'basket', 'snack'], ['FOOD']), [data.products]);
  const toys = useMemo(() => collect(data.products, ['toy', 'game', 'console', 'kids', 'educational', 'controller']), [data.products]);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-gradient-to-b from-[#fff7f5] via-[#fdf6ee] to-[#f4faf6] text-slate-900">
      <ChristmasAtmosphere campaign={campaign} />

      <div className="relative z-10">
        <ChristmasAnnouncementBar config={config.announcement} />
        <ChristmasHeader categories={data.categories} onMenuOpen={() => setMenuOpen(true)} onSearchOpen={() => setSearchOpen(true)} />
        <ChristmasNavigation categories={data.categories} />

        <main className="mx-auto flex max-w-[1600px] flex-col gap-5 px-3 pb-28 pt-4 sm:px-5 lg:px-8 lg:pb-14">
          {enabled('hero') && <div style={{ order: order('hero') }}><ChristmasHero config={config.hero} loading={loading} /></div>}
          {enabled('benefits') && <div style={{ order: order('benefits') }}><ChristmasBenefits /></div>}
          {enabled('countdown') && <div style={{ order: order('countdown') }}><ChristmasCountdown campaign={campaign} /></div>}
          {enabled('quickCards') && <div style={{ order: order('quickCards') }}><ChristmasQuickCards /></div>}
          {enabled('liveNow') && <div style={{ order: order('liveNow') }}><ChristmasLiveNow streams={data.streams} products={data.products} loading={loading} /></div>}
          {enabled('flashDeals') && <div style={{ order: order('flashDeals') }}><ChristmasFlashDeals products={data.products} loading={loading} /></div>}
          {enabled('topCategories') && <div style={{ order: order('topCategories') }}><ChristmasCategories categories={data.categories} loading={loading} /></div>}
          {enabled('popular') && <div style={{ order: order('popular') }}><PopularThisChristmas products={data.products} loading={loading} /></div>}
          {enabled('giftGuide') && <div style={{ order: order('giftGuide') }}><ChristmasGiftGuide /></div>}

          {enabled('decor') && (
            <div style={{ order: order('decor') }}>
              <ChristmasCollection
                title="Make Your Home Merry" icon="🎄" tone="green"
                subtitle="Christmas trees, lights, ornaments, decorations, table settings, wreaths, stockings and outdoor displays."
                chips={[['Christmas Trees', '/search?q=christmas tree'], ['Lights', '/search?q=christmas lights'], ['Ornaments', '/search?q=ornaments'], ['Wreaths', '/search?q=wreath'], ['Stockings', '/search?q=christmas stockings'], ['Table Settings', '/search?q=table setting'], ['Outdoor Decor', '/search?q=outdoor christmas decor']]}
                cta="Shop Christmas Decor" ctaHref="/search?q=christmas decorations"
                products={decor} loading={loading}
              />
            </div>
          )}
          {enabled('fashion') && (
            <div style={{ order: order('fashion') }}>
              <ChristmasCollection
                title="Holiday Fashion" icon="🎅" tone="red"
                subtitle="Christmas sweaters, party dresses, suits, shoes, accessories and children's Christmas outfits."
                chips={[['Christmas Sweaters', '/search?q=christmas sweater'], ['Dresses', '/search?q=party dress'], ['Suits', '/search?q=suit'], ['Shoes', '/search?q=shoes'], ['Accessories', '/search?q=accessories'], ["Children's Outfits", '/search?q=kids christmas outfit']]}
                cta="Shop Holiday Fashion" ctaHref="/search?q=christmas fashion"
                products={fashion} loading={loading}
              />
            </div>
          )}
          {enabled('food') && (
            <div style={{ order: order('food') }}>
              <ChristmasCollection
                title="Christmas Feast" icon="🍪" tone="gold"
                subtitle="Food, snacks, drinks, baking supplies, Christmas hampers, grocery and gift baskets."
                chips={[['Hampers', '/search?q=christmas hamper'], ['Snacks', '/search?q=snacks'], ['Drinks', '/search?q=drinks'], ['Baking Supplies', '/search?q=baking'], ['Grocery', '/search?q=grocery'], ['Gift Baskets', '/search?q=gift basket']]}
                cta="Shop Food & Grocery" ctaHref="/search?q=christmas food"
                products={food} loading={loading}
              />
            </div>
          )}
          {enabled('toys') && (
            <div style={{ order: order('toys') }}>
              <ChristmasCollection
                title="Toys & Games" icon="🎁" tone="red"
                subtitle="Toys, games, consoles, children's gifts and educational toys for every age."
                chips={[['Toys', '/search?q=toys'], ['Games', '/search?q=games'], ['Consoles', '/search?q=console'], ["Children's Gifts", '/search?q=kids gifts'], ['Educational Toys', '/search?q=educational toys']]}
                cta="Shop Toys" ctaHref="/search?q=toys and games"
                products={toys} loading={loading}
              />
            </div>
          )}

          {enabled('giftCards') && <div style={{ order: order('giftCards') }}><ChristmasGiftCards /></div>}
          {enabled('aiGiftFinder') && <div style={{ order: order('aiGiftFinder') }}><ChristmasAIGiftFinder products={data.products} /></div>}
          {enabled('giftsByBudget') && <div style={{ order: order('giftsByBudget') }}><ChristmasBudgets /></div>}
          {enabled('featuredVendors') && <div style={{ order: order('featuredVendors') }}><FeaturedChristmasVendors stores={data.stores} loading={loading} /></div>}
          {enabled('shopNearYou') && <div style={{ order: order('shopNearYou') }}><ChristmasNearYou stores={data.stores} locationLabel={data.locationLabel} loading={loading} /></div>}
          {enabled('creatorPicks') && <div style={{ order: order('creatorPicks') }}><CreatorChristmasPicks creators={data.creators} loading={loading} /></div>}
          {enabled('community') && <div style={{ order: order('community') }}><ChristmasCommunity posts={data.community} loading={loading} /></div>}
          {enabled('services') && <div style={{ order: order('services') }}><ChristmasServices services={data.services} loading={loading} /></div>}
          {enabled('delivery') && <div style={{ order: order('delivery') }}><ChristmasDelivery /></div>}
          {enabled('trust') && <div style={{ order: order('trust') }}><ChristmasTrust /></div>}
        </main>

        <ChristmasFooter campaign={campaign} />
      </div>

      <MobileChristmasNav
        categories={data.categories}
        menuOpen={menuOpen}
        onMenuClose={() => setMenuOpen(false)}
        onSearchOpen={() => setSearchOpen(true)}
      />
      {searchOpen && <MobileChristmasSearch categories={data.categories} onClose={() => setSearchOpen(false)} />}
      <ChristmasLiveToasts />
      <AIShoppingAssistant />
      <CartDrawer />
    </div>
  );
}
