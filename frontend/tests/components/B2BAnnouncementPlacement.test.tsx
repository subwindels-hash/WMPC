import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SiteChrome from '@/components/layout/SiteChrome';
import api from '@/lib/api';

const state = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => state.pathname, useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/api', () => ({ default: { get: vi.fn() } }));
vi.mock('@/components/b2b-home/B2BHeader', () => ({ default: () => <header aria-label="Marketplace header" /> }));
vi.mock('@/components/b2b-home/B2BNavigation', () => ({ default: () => <nav aria-label="Primary marketplace navigation" /> }));
vi.mock('@/components/b2b-home/MobileB2BNav', () => ({ default: () => null }));
vi.mock('@/components/layout/MobileBottomNavigation', () => ({ default: () => <nav data-testid="customer-mobile-navigation" /> }));
vi.mock('@/components/cart/CartDrawer', () => ({ default: () => <div data-testid="shared-cart-drawer" /> }));
vi.mock('@/components/marketplace/MarketplaceFooter', () => ({ default: () => null }));
vi.mock('@/components/layout/GlobalMenu', () => ({ default: () => <nav aria-label="Original menu" /> }));
vi.mock('@/components/layout/GlobalFooter', () => ({ default: () => null }));
vi.mock('@/components/notifications/AnnouncementBar', () => ({ default: () => <aside aria-label="Admin announcements" /> }));

beforeEach(() => { state.pathname = '/'; vi.mocked(api.get).mockReset(); });

describe('announcement bar above marketplace menu', () => {
  it('shows one neutral site announcement bar before the shared B2B header and menu when B2B is active', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: { template: 'B2B' } } });
    render(<SiteChrome><main>Home content</main></SiteChrome>);
    const bar = screen.getByRole('region', { name: 'Site announcements' });
    const header = await screen.findByRole('banner', { name: 'Marketplace header' });
    expect(bar.compareDocumentPosition(header) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(header.nextElementSibling).toBe(screen.getByRole('navigation', { name: 'Primary marketplace navigation' }));
    expect(screen.getAllByRole('region', { name: 'Site announcements' })).toHaveLength(1);
    expect(screen.getByRole('complementary', { name: 'Admin announcements' })).toBeInTheDocument();
    expect(bar).not.toHaveTextContent(/free delivery|guaranteed|discount/i);
    await waitFor(() => expect(api.get).toHaveBeenCalled());
  });
  it('falls back to the global menu when the homepage API is offline (MARKETPLACE default)', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('offline'));
    render(<SiteChrome><main>Home content</main></SiteChrome>);
    const bar = screen.getByRole('region', { name: 'Site announcements' });
    const menu = await screen.findByRole('navigation', { name: 'Original menu' });
    expect(bar.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('banner', { name: 'Marketplace header' })).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: 'Admin announcements' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('region', { name: 'Site announcements' })).toHaveLength(1);
  });
  it('retains a single announcement bar when another theme is selected', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: { template: 'MARKETPLACE' } } });
    render(<SiteChrome><main>Home content</main></SiteChrome>);
    await screen.findByRole('navigation', { name: 'Original menu' });
    expect(screen.getAllByRole('region', { name: 'Site announcements' })).toHaveLength(1);
    expect(screen.queryByRole('complementary', { name: 'Admin announcements' })).not.toBeInTheDocument();
  });

  it('keeps the shared cart and global mobile navigation available in role shells', () => {
    state.pathname = '/dashboard/vendor';
    vi.mocked(api.get).mockRejectedValue(new Error('offline'));
    render(<SiteChrome><main>Vendor workspace</main></SiteChrome>);
    expect(screen.getByTestId('shared-cart-drawer')).toBeInTheDocument();
    expect(screen.getByTestId('customer-mobile-navigation')).toBeInTheDocument();
  });
});
