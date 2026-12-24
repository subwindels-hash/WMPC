'use client';

/**
 * Renders a Homepage Builder layout. Existing marketplace widgets keep their
 * own data and components; custom sections use the data the API resolved.
 * The public page and the editor preview both render through this component.
 */
import { useEffect } from 'react';
import AnnouncementBar from '@/components/notifications/AnnouncementBar';
import FoodQuickOrder from '@/components/food/FoodQuickOrder';
import MarketplaceHeader from '@/components/marketplace-home/MarketplaceHeader';
import MarketplaceHero from '@/components/marketplace-home/MarketplaceHero';
import { MobileCategoryScroller } from '@/components/marketplace-home/MobileMarketplaceNav';
import { PopularCategories, TrustServiceBar } from '@/components/marketplace-home/TrustAndCategories';
import { AnnouncementsPanel, FeaturedProducts } from '@/components/marketplace-home/FeaturedMarketplace';
import { PromotionalCards, TopRatedVendors } from '@/components/marketplace-home/PromotionsAndVendors';
import FoodDepartmentCard from '@/components/marketplace-home/FoodDepartmentCard';
import OtherServices from '@/components/marketplace-home/OtherServices';
import UpcomingEventsTickets from '@/components/marketplace-home/UpcomingEventsTickets';
import RfqRequest from '@/components/marketplace-home/RfqRequest';
import ProfessionalServices from '@/components/marketplace-home/ProfessionalServices';
import DiscoverBestSellers from '@/components/marketplace-home/DiscoverBestSellers';
import TopSellingProducts from '@/components/marketplace-home/TopSellingProducts';
import MoreProducts from '@/components/marketplace-home/MoreProducts';
import PromotionalCarousel from '@/components/marketplace-home/PromotionalCarousel';
import PromoShoppingCarousel from '@/components/marketplace-home/PromoShoppingCarousel';
import { PROMO_SHOPPING_DEFAULT_COPY } from '@/components/marketplace-home/promoCarousel';
import GiftCardBrands from '@/components/marketplace-home/GiftCardBrands';
import BrowsingHistoryRecommendations from '@/components/marketplace-home/BrowsingHistoryRecommendations';
import ProductPickForYou from '@/components/marketplace-home/ProductPickForYou';
import ProductCategoriesShowcase from '@/components/marketplace-home/ProductCategoriesShowcase';
import { useMarketplaceHome } from '@/components/marketplace-home/useMarketplaceHome';
import type { HomeCategory, MarketplaceHomepageConfig } from '@/components/marketplace-home/types';
import GlobalMenu from '@/components/layout/GlobalMenu';
import GlobalFooter from '@/components/layout/GlobalFooter';
import CustomSection from './CustomSection';
import { setPreviewChrome } from './chromeStore';
import { BUILTIN_LABELS, type PublishedLayout, type Section } from './types';

const THEMES: Record<Section['style']['theme'], string> = {
  default: '', white: 'bg-white', silver: 'bg-[#eef0f3]', gold: 'bg-[#fbf3d6]', dark: 'bg-[#111827] text-white',
};
const PADDING = { none: '', sm: 'p-3', md: 'p-4 md:p-6', lg: 'p-6 md:p-12' };
const HIDE = { mobile: 'max-md:hidden', tablet: 'md:max-xl:hidden', desktop: 'xl:hidden' } as const;

/** Black or white, whichever reads better on a custom background. */
export function inkFor(hex: string): string {
  const channel = (from: number) => {
    const v = parseInt(hex.slice(from, from + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.179 ? '#0f172a' : '#ffffff';
}

export function sectionClasses(section: Section): string {
  const { style, hideOn } = section;
  const framed = style.theme !== 'default' || style.background || style.backgroundImage;
  return [
    'relative min-w-0 overflow-hidden empty:hidden',
    framed ? 'rounded-xl' : '',
    THEMES[style.theme],
    PADDING[style.padding],
    style.align === 'center' ? 'text-center' : '',
    style.border ? 'rounded-xl border border-[#b8860b]/50' : '',
    style.animate ? 'motion-safe:animate-[wmpc-rise_.6s_ease-out]' : '',
    ...(Object.keys(HIDE) as Array<keyof typeof HIDE>).map((device) => (hideOn[device] ? HIDE[device] : '')),
  ].filter(Boolean).join(' ');
}

function sectionInline(section: Section): React.CSSProperties {
  const { background, backgroundImage } = section.style;
  return {
    ...(background ? { backgroundColor: background, color: inkFor(background) } : {}),
    // A scrim keeps text readable on any photograph.
    ...(backgroundImage ? { backgroundImage: `linear-gradient(rgba(0,0,0,.5),rgba(0,0,0,.5)),url("${backgroundImage}")`, backgroundSize: 'cover', backgroundPosition: 'center', color: '#ffffff' } : {}),
  };
}

export default function BuilderHomepage({ layout, initialCategories = [], preview = false }: { layout: PublishedLayout; initialCategories?: HomeCategory[]; preview?: boolean }) {
  const { data, loading } = useMarketplaceHome(initialCategories);
  const config = (data.homepage?.config ?? {}) as MarketplaceHomepageConfig;

  // The public page takes these from the published settings in SiteChrome.
  useEffect(() => {
    if (!preview || !layout.footer) return;
    setPreviewChrome({ header: layout.header, footer: layout.footer });
    return () => setPreviewChrome(null);
  }, [preview, layout.header, layout.footer]);

  const builtin = (type: string): React.ReactNode => {
    switch (type) {
      case 'hero': return <MarketplaceHero categories={data.categories} streams={data.streams} streamsUnavailable={data.streamsUnavailable} vendors={data.vendors} config={config.hero} loading={loading} between={<OtherServices />} />;
      case 'announcements': return <AnnouncementsPanel announcements={data.announcements} loading={loading} />;
      case 'foodQuickOrder': return <FoodQuickOrder limit={4} />;
      case 'popularCategories': return <PopularCategories categories={data.categories} loading={loading && data.categories.length === 0} />;
      case 'promoCarousel': return <PromotionalCarousel config={config.promotionalCarousel} loading={loading} />;
      case 'topSellingProducts': return <TopSellingProducts />;
      case 'discoverBestSellers': return <DiscoverBestSellers products={data.products} loading={loading} />;
      case 'featuredProducts': return <FeaturedProducts products={data.products} loading={loading} />;
      case 'productPickForYou': return <ProductPickForYou products={data.products} loading={loading} />;
      case 'categoryShowcase': return <ProductCategoriesShowcase categories={data.categories} products={data.products} config={config.categoryShowcase} loading={loading} />;
      case 'moreProducts': return <MoreProducts products={data.products} loading={loading} />;
      case 'promoShoppingCarousel': return <PromoShoppingCarousel title={config.promoShoppingCarousel?.title || PROMO_SHOPPING_DEFAULT_COPY.title} subtitle={config.promoShoppingCarousel?.subtitle || PROMO_SHOPPING_DEFAULT_COPY.subtitle} imageFit={config.promoShoppingCarousel?.imageFit} />;
      case 'giftCards': return <GiftCardBrands />;
      case 'foodDepartment': return <FoodDepartmentCard />;
      case 'browsingHistory': return <BrowsingHistoryRecommendations />;
      case 'promotions': return <PromotionalCards />;
      case 'upcomingEvents': return <UpcomingEventsTickets />;
      case 'rfqRequest': return <RfqRequest />;
      case 'professionalServices': return <ProfessionalServices />;
      case 'topVendors': return <TopRatedVendors vendors={data.vendors} loading={loading} />;
      case 'trust': return <TrustServiceBar />;
      default: return null;
    }
  };

  return <div className="min-h-screen overflow-x-hidden bg-[#f7f7fb] text-slate-900">
    <style>{'@keyframes wmpc-rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}'}</style>
    <AnnouncementBar />
    {preview && <GlobalMenu />}
    <MarketplaceHeader categories={data.categories} walletBalance={data.walletBalance} overrides={layout.header} />
    <MobileCategoryScroller categories={data.categories} />
    <main className="mx-auto flex max-w-[1540px] flex-col gap-3 px-3 pb-24 pt-3 sm:px-5 xl:px-8 xl:pb-10">
      {layout.sections.filter((section) => !section.hidden).map((section) => (
        <div key={section.id} data-section={section.type} className={sectionClasses(section)} style={sectionInline(section)}>
          {section.type in BUILTIN_LABELS
            ? builtin(section.type)
            : <CustomSection section={section} rows={layout.data[section.id]} preview={preview} />}
        </div>
      ))}
    </main>
    {/* The public page gets the menu and footer from the site chrome; the preview has none. */}
    {preview && <GlobalFooter categories={data.categories} />}
  </div>;
}
