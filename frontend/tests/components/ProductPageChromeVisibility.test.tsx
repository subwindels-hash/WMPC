import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SiteChrome from '@/components/layout/SiteChrome';
import api from '@/lib/api';

// SiteChrome is the one shell that mounts the announcement bar and the mobile
// bottom navigation, so the visibility rules are asserted through it with the
// heavy children stubbed, exactly as B2BAnnouncementPlacement.test.tsx does.
const state = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => state.pathname, useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/api', () => ({ default: { get: vi.fn() } }));
vi.mock('@/components/b2b-home/B2BHeader', () => ({ default: () => <header aria-label="Marketplace header" /> }));
vi.mock('@/components/b2b-home/B2BNavigation', () => ({ default: () => <nav aria-label="Primary marketplace navigation" /> }));
vi.mock('@/components/b2b-home/MobileB2BNav', () => ({ default: () => null }));
vi.mock('@/components/layout/MobileBottomNavigation', () => ({ default: () => <nav data-testid="customer-mobile-navigation" aria-label="Mobile primary navigation" /> }));
vi.mock('@/components/cart/CartDrawer', () => ({ default: () => <div data-testid="shared-cart-drawer" /> }));
vi.mock('@/components/marketplace/MarketplaceFooter', () => ({ default: () => null }));
vi.mock('@/components/layout/GlobalMenu', () => ({ default: () => <nav aria-label="Original menu" /> }));
vi.mock('@/components/layout/GlobalFooter', () => ({ default: () => null }));
vi.mock('@/components/notifications/AnnouncementBar', () => ({ default: () => <aside aria-label="Admin announcements" /> }));

beforeEach(() => { state.pathname = '/'; vi.mocked(api.get).mockReset(); });

function renderChrome(pathname: string) {
  state.pathname = pathname;
  return render(<SiteChrome><main>Page content</main></SiteChrome>);
}

const PRODUCT_PAGES = ['/products/13', '/services/7', '/auctions/1', '/pharmacy/medicines/5'];
const ANNOUNCED_PAGES = ['/', '/products', '/services', '/auctions', '/gift-cards', '/help'];

describe('announcement bar on product detail pages', () => {
  it.each(PRODUCT_PAGES)('is hidden on %s while the page itself still renders', (pathname) => {
    renderChrome(pathname);
    expect(screen.queryByRole('region', { name: 'Site announcements' })).not.toBeInTheDocument();
    expect(screen.getByText('Page content')).toBeInTheDocument();
    // The mobile bar is a navigation aid, not an announcement: it stays.
    expect(screen.getByTestId('customer-mobile-navigation')).toBeInTheDocument();
  });

  it.each(ANNOUNCED_PAGES)('remains on %s', (pathname) => {
    renderChrome(pathname);
    expect(screen.getByRole('region', { name: 'Site announcements' })).toBeInTheDocument();
  });
});
