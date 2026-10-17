import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { store } from '@/store';
import B2BHome from '@/components/b2b-home/B2BHome';

const state = vi.hoisted(() => ({ retry: vi.fn(), error: 'The product catalog is temporarily unavailable. No listings have been substituted.' as string | null, dealsEnabled: true, dealsOrder: 25, rfqEnabled: false, appsEnabled: false, appsOrder: 250, liveEnabled: false, heroEnabled: true, foodEnabled: false, wholesaleEnabled: false, eventsEnabled: false, wholesaleOrder: 110 }));
vi.mock('@/components/b2b-home/B2BEventsSection', () => ({ default: () => <section aria-label="Upcoming events & tickets">Events and tickets</section> }));
vi.mock('@/components/food/FoodQuickOrder', () => ({ default: () => <section aria-label="Food quick order">Food vendors</section> }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/components/marketplace/MarketplaceContext', () => ({ useMarketplace: () => ({ active: true, chrome: true }) }));
vi.mock('@/components/b2b-home/B2BSourcingHub', () => ({ default: () => <section aria-label="Sourcing hub">Source products for your business.</section> }));
vi.mock('@/components/b2b-home/useB2BHome', () => ({ useB2BHome: () => ({ loading: false, error: state.error, retry: state.retry, data: {
  products: [], categories: [], streams: [], trendingSearches: [], locationLabel: '',
  homepage: { config: { sections: ['events', 'foodVendors', 'hero', 'quickLinks', 'trending', 'flashDeals', 'liveShopping', 'categoriesForYou', 'topDeals', 'newArrivals', 'verifiedVendors', 'manufacturers', 'wholesale', 'rfq', 'shopWithPhoto', 'aiAssistant', 'voiceShopping', 'shopNearYou', 'shopNigeria', 'bestSellers', 'inspiration', 'liveNow', 'services', 'recommended', 'frequentlySearched', 'trust', 'appPromo'].map(key => ({ key, enabled: (key === 'events' && state.eventsEnabled) || (key === 'wholesale' && state.wholesaleEnabled) || (key === 'foodVendors' && state.foodEnabled) || (key === 'hero' && state.heroEnabled) || (key === 'liveShopping' && state.liveEnabled) || key === 'trending' || (key === 'topDeals' && state.dealsEnabled) || (key === 'rfq' && state.rfqEnabled) || (key === 'appPromo' && state.appsEnabled), order: key === 'wholesale' ? state.wholesaleOrder : key === 'topDeals' ? state.dealsOrder : key === 'appPromo' ? state.appsOrder : 10 })) } },
} }) }));

beforeEach(() => { state.retry.mockReset(); state.error = 'The product catalog is temporarily unavailable. No listings have been substituted.'; state.dealsEnabled = true; state.dealsOrder = 25; state.rfqEnabled = false; state.appsEnabled = false; state.appsOrder = 250; state.liveEnabled = false; state.heroEnabled = true; state.foodEnabled = false; state.wholesaleEnabled = false; state.eventsEnabled = false; state.wholesaleOrder = 110; });

describe('homepage catalog-notice placement', () => {
  it('places the notice directly below Browse published deals, outside discovery', () => {
    render(<B2BHome />);
    const deals = screen.getByRole('link', { name: 'Browse published deals →' });
    const notice = screen.getByRole('alert');
    expect(deals).toHaveAttribute('href', '/deals');
    expect(deals.nextElementSibling).toBe(notice);
    expect(screen.getByRole('region', { name: 'Discover products for your business' })).not.toContainElement(notice);
    fireEvent.click(screen.getByRole('button', { name: 'Retry catalog' }));
    expect(state.retry).toHaveBeenCalledTimes(1);
  });
  it('keeps the notice attached when the administrator reorders published deals', () => {
    state.dealsOrder = 5; render(<B2BHome />);
    const deals = screen.getByRole('link', { name: 'Browse published deals →' });
    expect(deals.nextElementSibling).toBe(screen.getByRole('alert'));
    expect(deals.parentElement?.parentElement).toHaveStyle({ order: 5 });
  });
  it('retains a retryable notice if published deals are disabled by the administrator', () => {
    state.dealsEnabled = false; render(<B2BHome />);
    expect(screen.queryByRole('link', { name: 'Browse published deals →' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Retry catalog' }));
    expect(state.retry).toHaveBeenCalledTimes(1);
  });
  it('shows no unavailable notice on a successful load', () => {
    state.error = null; render(<B2BHome />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Retry catalog' })).not.toBeInTheDocument();
  });
});


describe('homepage custom-sourcing placement', () => {
  it('moves the full RFQ section directly below the apps and integrations link', () => {
    state.rfqEnabled = true; state.appsEnabled = true;
    render(<Provider store={store}><B2BHome /></Provider>);
    const apps = screen.getByRole('link', { name: 'Explore WMPC apps and integrations →' });
    expect(apps).toHaveAttribute('href', '/app-store');
    expect(apps.nextElementSibling).toContainElement(screen.getByRole('heading', { name: 'Need Something Custom?' }));
    expect(screen.getAllByRole('heading', { name: 'Need Something Custom?' })).toHaveLength(1);
  });
  it('keeps RFQ with the apps module when that module is reordered', () => {
    state.rfqEnabled = true; state.appsEnabled = true; state.appsOrder = 5;
    render(<Provider store={store}><B2BHome /></Provider>);
    const apps = screen.getByRole('link', { name: 'Explore WMPC apps and integrations →' });
    expect(apps.parentElement?.parentElement).toHaveStyle({ order: 5 });
    expect(apps.nextElementSibling).toContainElement(screen.getByRole('heading', { name: 'Need Something Custom?' }));
  });
  it('preserves the independent RFQ visibility toggle', () => {
    state.appsEnabled = true;
    render(<Provider store={store}><B2BHome /></Provider>);
    expect(screen.getByRole('link', { name: 'Explore WMPC apps and integrations →' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Need Something Custom?' })).not.toBeInTheDocument();
  });
  it('retains RFQ if the apps module is disabled', () => {
    state.rfqEnabled = true;
    render(<Provider store={store}><B2BHome /></Provider>);
    expect(screen.queryByRole('link', { name: 'Explore WMPC apps and integrations →' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'Need Something Custom?' })).toHaveLength(1);
  });
});


describe('homepage live section placement', () => {
  it('renders the live section directly below the slider/sourcing hub, even without streams', () => {
    state.liveEnabled = true; render(<Provider store={store}><B2BHome /></Provider>);
    const hub = screen.getByRole('region', { name: 'Sourcing hub' });
    const live = screen.getByRole('region', { name: 'Live shopping' });
    expect(hub.nextElementSibling).toBe(live);
    expect(screen.getAllByRole('region', { name: 'Live shopping' })).toHaveLength(1);
  });
  it('honors the live-section visibility toggle', () => {
    render(<B2BHome />);
    expect(screen.queryByRole('region', { name: 'Live shopping' })).not.toBeInTheDocument();
  });
  it('retains a single live section if the hero is disabled', () => {
    state.liveEnabled = true; state.heroEnabled = false;
    render(<Provider store={store}><B2BHome /></Provider>);
    expect(screen.queryByRole('region', { name: 'Sourcing hub' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('region', { name: 'Live shopping' })).toHaveLength(1);
  });
});


describe('compact food quick-order placement', () => {
  it('sits directly below the live section and appears only once', () => {
    state.liveEnabled = true; state.foodEnabled = true;
    render(<Provider store={store}><B2BHome /></Provider>);
    expect(screen.getByRole('region', { name: 'Live shopping' }).nextElementSibling).toBe(screen.getByRole('region', { name: 'Food quick order' }));
    expect(screen.getAllByRole('region', { name: 'Food quick order' })).toHaveLength(1);
  });
  it('keeps food below live when the hero is disabled', () => {
    state.liveEnabled = true; state.heroEnabled = false; state.foodEnabled = true;
    render(<Provider store={store}><B2BHome /></Provider>);
    expect(screen.getByRole('region', { name: 'Live shopping' }).nextElementSibling).toBe(screen.getByRole('region', { name: 'Food quick order' }));
  });
  it('retains food as a standalone section if live is disabled', () => {
    state.foodEnabled = true;
    render(<B2BHome />);
    expect(screen.getAllByRole('region', { name: 'Food quick order' })).toHaveLength(1);
  });
  it('honors the existing food-vendor visibility setting', () => {
    state.liveEnabled = true;
    render(<Provider store={store}><B2BHome /></Provider>);
    expect(screen.queryByRole('region', { name: 'Food quick order' })).not.toBeInTheDocument();
  });
});


describe('upcoming events below larger-purchase planning', () => {
  it('places events directly below the sourcing workspace section once', () => {
    state.wholesaleEnabled = true; state.eventsEnabled = true;
    render(<B2BHome />);
    const workspace = screen.getByRole('link', { name: 'Open sourcing workspace →' });
    expect(workspace).toHaveAttribute('href', '/b2b');
    expect(workspace.closest('section')?.nextElementSibling).toBe(screen.getByRole('region', { name: 'Upcoming events & tickets' }));
    expect(screen.getAllByRole('region', { name: 'Upcoming events & tickets' })).toHaveLength(1);
  });
  it('keeps events attached when the planning section is reordered', () => {
    state.wholesaleEnabled = true; state.eventsEnabled = true; state.wholesaleOrder = 5;
    render(<B2BHome />);
    expect(screen.getByRole('region', { name: 'Upcoming events & tickets' }).parentElement?.parentElement).toHaveStyle({ order: 5 });
  });
  it('retains standalone events if the planning section is disabled', () => {
    state.eventsEnabled = true;
    render(<B2BHome />);
    expect(screen.queryByText('Planning a larger purchase?')).not.toBeInTheDocument();
    expect(screen.getAllByRole('region', { name: 'Upcoming events & tickets' })).toHaveLength(1);
  });
  it('honors the independent events visibility setting', () => {
    state.wholesaleEnabled = true;
    render(<B2BHome />);
    expect(screen.getByText('Planning a larger purchase?')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Upcoming events & tickets' })).not.toBeInTheDocument();
  });
});
