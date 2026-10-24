import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import MarketplaceHome from '@/components/marketplace-home/MarketplaceHome';

const mockHome = vi.hoisted(() => ({
  data: {
    announcements: [],
    categories: [],
    homepage: null,
    products: [],
    streams: [],
    vendors: [],
    walletBalance: null,
  },
}));

vi.mock('@/components/notifications/AnnouncementBar', () => ({ default: () => null }));
vi.mock('@/components/cart/CartDrawer', () => ({ default: () => null }));
vi.mock('next/link', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/useMarketplaceHome', () => ({
  useMarketplaceHome: () => ({ data: mockHome.data, loading: false }),
}));
vi.mock('@/components/marketplace-home/MarketplaceHeader', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/MarketplaceHero', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/MobileMarketplaceNav', () => ({
  default: () => null,
  MobileCategoryScroller: () => null,
}));
vi.mock('@/components/marketplace-home/TrustAndCategories', () => ({
  PopularCategories: () => null,
  TrustServiceBar: () => null,
}));
vi.mock('@/components/marketplace-home/FeaturedMarketplace', () => ({
  AnnouncementsPanel: () => <aside data-testid="announcements-panel" />,
  FeaturedProducts: () => null,
}));
vi.mock('@/components/marketplace-home/PromotionsAndVendors', () => ({
  PromotionalCards: () => null,
  TopRatedVendors: () => null,
}));
vi.mock('@/components/food/FoodQuickOrder', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/NigeriaServices', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/UpcomingEventsTickets', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/RfqRequest', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/ProfessionalServices', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/DiscoverBestSellers', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/TopSellingProducts', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/MoreProducts', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/GiftCardBrands', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/BrowsingHistoryRecommendations', () => ({ default: () => null }));
vi.mock('@/components/marketplace-home/ProductPickForYou', () => ({ default: () => null }));

describe('marketplace announcement sizing', () => {
  it('uses a 35%-narrower announcement track beside subscriptions on tablet and restores full width at xl', () => {
    render(<MarketplaceHome />);

    const announcement = screen.getByTestId('announcements-panel');
    const layout = announcement.parentElement;

    expect(layout).not.toBeNull();
    expect(layout).toHaveClass('md:grid-cols-[minmax(0,27fr)_minmax(0,13fr)]');
    expect(layout).toHaveClass('xl:grid-cols-1');
    expect(layout).toHaveTextContent('Vendor subscriptions');
  });
});
