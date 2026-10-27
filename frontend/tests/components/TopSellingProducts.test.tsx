import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import TopSellingProducts, {
  fetchTopSellingProducts,
  TopSellingProductItem,
  type TopSellingProduct,
} from '@/components/marketplace-home/TopSellingProducts';
import TopSellingCatalog from '@/components/marketplace/TopSellingCatalog';
import { analyze } from '../a11y/harness';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import type { ReactElement } from 'react';
import productReactionsReducer from '@/store/productReactionsSlice';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }), usePathname: () => '/products/top-selling',
  useSearchParams: () => new URLSearchParams(),
}));

function render(ui: ReactElement) {
  const store = configureStore({ reducer: {
    auth: (state = { user: null, isAuthenticated: false, isLoading: false }) => state,
    productReactions: productReactionsReducer,
  } });
  return rtlRender(ui, { wrapper: ({ children }) => <Provider store={store}>{children}</Provider> });
}


function makeProduct(overrides: Partial<TopSellingProduct> & { id: number }): TopSellingProduct {
  return {
    name: `Product ${overrides.id}`,
    slug: `product-${overrides.id}`,
    price: '10000',
    stock: 5,
    sales_count: 0,
    images: null,
    vendor_id: 1,
    reactions: { product_id: overrides.id, like_count: 0, unlike_count: 0, user_reaction: null, viewer_id: null },
    ...overrides,
  } as unknown as TopSellingProduct;
}

const ranked = [
  makeProduct({
    id: 7,
    name: 'Broiler Chicks Premium',
    price: '25000',
    display_price: 20000,
    stock: 12,
    rank: 1,
    units_sold: 42,
    images: { images: ['https://cdn.example.com/chicks.png'] },
  }),
  makeProduct({
    id: 9,
    name: 'Layer Feed 25kg',
    price: '18000',
    stock: 0,
    rank: 2,
    units_sold: 17,
  }),
];

function resolveRanked(items: TopSellingProduct[] = ranked, total = items.length) {
  return { data: { success: true, data: items, meta: { total } } } as never;
}

describe('TopSellingProducts — homepage rail', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches the ranked best sellers and renders heading, Show all, prices, discount and sold counts', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue(resolveRanked());
    render(<TopSellingProducts />);

    expect(screen.getByRole('heading', { name: 'Top selling products' })).toBeVisible();

    await screen.findByRole('link', { name: /Broiler Chicks Premium/ });
    expect(get).toHaveBeenCalledWith('/storefront/top-selling', { params: { limit: 12 } });

    // Show all opens the real best-sellers listing page, never '#'.
    expect(screen.getByRole('link', { name: /Show all/i })).toHaveAttribute('href', '/products/top-selling');

    // Rank 1: discounted price, struck-through original and discount percent.
    const first = screen.getByRole('link', { name: /Broiler Chicks Premium/ });
    expect(first).toHaveAttribute('href', '/products/7');
    expect(first).toHaveTextContent(formatNaira(20000));
    expect(first).toHaveTextContent(formatNaira(25000));
    expect(first).toHaveTextContent('-20%');
    expect(first).toHaveTextContent('42 sold');
    expect(first).toHaveTextContent('#1');

    // Rank 2: full price, no discount chrome, out-of-stock chip.
    const second = screen.getByRole('link', { name: /Layer Feed 25kg/ });
    expect(second).toHaveAttribute('href', '/products/9');
    expect(second).toHaveTextContent(formatNaira(18000));
    expect(second).toHaveTextContent('OUT OF STOCK');
    expect(second).not.toHaveTextContent('%');
  });

  it('shows a loading state before the ranked sales arrive', async () => {
    let release: (value: unknown) => void = () => {};
    const pending = new Promise(resolve => { release = resolve; });
    vi.spyOn(api, 'get').mockReturnValue(pending as never);
    render(<TopSellingProducts />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading top selling products');
    release(resolveRanked());
    await screen.findByRole('link', { name: /Broiler Chicks Premium/ });
  });

  it('handles the no-sales-yet empty state with a catalog link', async () => {
    vi.spyOn(api, 'get').mockResolvedValue(resolveRanked([], 0));
    render(<TopSellingProducts />);

    expect(await screen.findByText('No top sellers yet')).toBeVisible();
    expect(screen.getByRole('link', { name: /Browse the full catalog/ })).toHaveAttribute('href', '/products');
  });

  it('surfaces failures and recovers via Try again', async () => {
    const get = vi.spyOn(api, 'get')
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(resolveRanked());
    render(<TopSellingProducts />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('We could not load top selling products');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('link', { name: /Broiler Chicks Premium/ });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('refreshes in place when an order/inventory realtime revision lands', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue(resolveRanked());
    render(<TopSellingProducts />);
    await screen.findByRole('link', { name: /Broiler Chicks Premium/ });
    expect(get).toHaveBeenCalledTimes(1);

    fireEvent(window, new CustomEvent('wmpc:realtime', { detail: { eventType: 'order.created' } }));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('has no WCAG A/AA accessibility violations', async () => {
    const { container } = render(<TopSellingProductItem product={ranked[0]} />);
    expect(await analyze(container)).toEqual([]);
  });
});

describe('TopSellingProducts — homepage placement', () => {
  const read = (file: string) => fs.readFileSync(path.resolve(file), 'utf8');

  it('keeps promotions directly below Popular categories, followed by top selling and Discover best sellers', () => {
    const home = read('src/components/marketplace-home/MarketplaceHome.tsx');
    const popularIdx = home.indexOf('<PopularCategories');
    const promoIdx = home.indexOf('<PromotionalCarousel');
    const topSellingIdx = home.indexOf('<TopSellingProducts');
    const discoverIdx = home.indexOf('<DiscoverBestSellers');
    expect(popularIdx).toBeGreaterThan(-1);
    expect(promoIdx).toBeGreaterThan(popularIdx);
    expect(topSellingIdx).toBeGreaterThan(promoIdx);
    expect(discoverIdx).toBeGreaterThan(topSellingIdx);
    // Default order: popular + promo 30 → top selling 32 → discovery 35.
    expect(home).toContain("order('popularCategories', 30)");
    expect(home).toContain("order('topSellingProducts', 32)");
  });

  it('gates the section on the topSellingProducts config key and exposes a super-admin label', () => {
    const home = read('src/components/marketplace-home/MarketplaceHome.tsx');
    expect(home).toContain("enabled('topSellingProducts')");
    const manager = read('src/components/storefront/HomepageManager.tsx');
    expect(manager).toContain("topSellingProducts: 'Top selling products'");
  });

  it('serves the section from a public ranked-sales endpoint', () => {
    const routes = read('../backend/src/routes/storefront.routes.ts');
    expect(routes).toContain("router.get('/top-selling', optionalAuthenticate, storefrontController.getTopSellingProducts)");
    const service = read('../backend/src/services/storefront.service.ts');
    // Real sales only: paid/fulfilled order lifecycle, never carts/cancelled/refunded.
    expect(service).toContain("in: ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED']");
    expect(service).toContain('orderItem.groupBy');
  });

  it('has a real Show-all listing page under the catalog route conventions', () => {
    const page = read('src/app/products/top-selling/page.tsx');
    expect(page).toContain('<PublicFeaturePage');
    expect(page).toContain('<TopSellingCatalog');
    expect(page).toContain("path: '/products/top-selling'");
  });
});

describe('fetchTopSellingProducts — response unwrapping', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('unwraps items and meta.total', async () => {
    vi.spyOn(api, 'get').mockResolvedValue(resolveRanked(ranked, 57));
    await expect(fetchTopSellingProducts({ limit: 2, offset: 0 })).resolves.toEqual({ items: ranked, total: 57 });
  });

  it('tolerates a missing meta and non-array payloads', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { success: true, data: ranked } } as never);
    await expect(fetchTopSellingProducts()).resolves.toEqual({ items: ranked, total: 2 });

    vi.spyOn(api, 'get').mockResolvedValue({ data: { success: true, data: null } } as never);
    await expect(fetchTopSellingProducts()).resolves.toEqual({ items: [], total: 0 });
  });
});

describe('TopSellingCatalog — /products/top-selling listing', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('lists ranked rows and loads more, preserving rank order and de-duplicating', async () => {
    const get = vi.spyOn(api, 'get')
      .mockResolvedValueOnce(resolveRanked(ranked, 3))
      .mockResolvedValueOnce(resolveRanked([ranked[1], makeProduct({ id: 11, name: 'Day-Old Chicks', rank: 3, units_sold: 9 })], 3));
    render(<TopSellingCatalog />);

    expect(await screen.findByRole('link', { name: /Broiler Chicks Premium/ })).toBeVisible();
    expect(get).toHaveBeenLastCalledWith('/storefront/top-selling', { params: { limit: 24, offset: 0 } });
    expect(screen.getByText(/Showing/)).toHaveTextContent('2');

    fireEvent.click(screen.getByRole('button', { name: 'Load more products' }));
    await screen.findByRole('link', { name: /Day-Old Chicks/ });

    // Page 2 repeated rank 2 — it must not render twice.
    expect(screen.getAllByRole('link', { name: /Layer Feed 25kg/ })).toHaveLength(1);
    expect(screen.getByText(/Showing/)).toHaveTextContent('3');
    expect(screen.queryByRole('button', { name: 'Load more products' })).not.toBeInTheDocument();
  });

  it('handles empty and error states with recovery', async () => {
    vi.spyOn(api, 'get').mockResolvedValueOnce(resolveRanked([], 0));
    const { unmount } = render(<TopSellingCatalog />);
    expect(await screen.findByText('No top sellers yet')).toBeVisible();
    expect(screen.getByRole('link', { name: /browse the full catalog/ })).toHaveAttribute('href', '/products');
    unmount();
    vi.restoreAllMocks();

    const get = vi.spyOn(api, 'get')
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(resolveRanked());
    render(<TopSellingCatalog />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('We could not load top selling products');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('link', { name: /Broiler Chicks Premium/ });
    expect(get).toHaveBeenCalledTimes(2);
  });
});
