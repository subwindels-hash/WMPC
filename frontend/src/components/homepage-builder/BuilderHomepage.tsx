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
import HomeSliders from '@/components/sliders/HomeSliders';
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
import { sectionClasses, sectionInline } from './sectionStyle';

export { inkFor, sectionClasses } from './sectionStyle';
import { setPreviewChrome } from './chromeStore';
import SiteStyle from './SiteStyle';
import { BUILTIN_LABELS, type PublishedLayout } from './types';

export default function BuilderHomepage({ layout, initialCategories = [], preview = false }: { layout: PublishedLayout; initialCategories?: HomeCategory[]; preview?: boolean }) {
  const { data, loading } = useMarketplaceHome(initialCategories);
  const config = (data.homepage?.config ?? {}) as MarketplaceHomepageConfig;

  // The public page takes these from the published settings in SiteChrome.
  useEffect(() => {
    if (!preview || !layout.footer) return;
    setPreviewChrome({ header: layout.header, footer: layout.footer, theme: layout.theme });
    return () => setPreviewChrome(null);
  }, [preview, layout.header, layout.footer, layout.theme]);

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

  return <div data-wmpc-site={preview ? '' : undefined} className="min-h-screen overflow-x-hidden bg-[#f7f7fb] text-slate-900">
    {/* The public page is styled by the site chrome. */}
    {preview && <SiteStyle theme={layout.theme} />}
    <style>{'@keyframes wmpc-rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}'}</style>
    <AnnouncementBar />
    {preview && <GlobalMenu />}
    <MarketplaceHeader categories={data.categories} walletBalance={data.walletBalance} overrides={layout.header} />
    <HomeSliders />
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
