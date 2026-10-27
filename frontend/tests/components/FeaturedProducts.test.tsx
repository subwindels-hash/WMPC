import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { FeaturedProducts } from '@/components/marketplace-home/FeaturedMarketplace';
import { expectNoAxeViolations } from '../a11y/harness';
import type { Product } from '@/types/product.types';
import productReactions from '@/store/productReactionsSlice';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/api', () => ({ default: { get: vi.fn().mockResolvedValue({ data: { data: [] } }) } }));

function createTestStore() {
  return configureStore({
    reducer: {
      auth: () => ({ isAuthenticated: false, user: null }),
      cart: () => ({ items: [] }),
      productReactions,
    },
  });
}

function renderWithStore(ui: React.ReactElement) {
  return render(<Provider store={createTestStore()}>{ui}</Provider>);
}

const makeProduct = (id: number): Product =>
  ({
    id,
    vendor_id: 1,
    reactions: { product_id: id, like_count: 0, unlike_count: 0, user_reaction: null, viewer_id: null },
    name: `Featured Product ${id}`,
    slug: `featured-product-${id}`,
    price: '15000',
    currency: 'NGN',
    status: 'PUBLISHED',
    stock: 10,
    tags: [],
    average_rating: '4.5',
    rating_count: 12,
    sales_count: 30,
    created_at: '2026-10-01T00:00:00Z',
    vendor: { id: 1, vendor_profile: { business_name: 'WMPC Store', is_verified: true } },
  }) as unknown as Product;

describe('FeaturedProducts', () => {
  it('shows the heading, View All link, and empty state when there are no products', () => {
    renderWithStore(<FeaturedProducts products={[]} loading={false} />);
    expect(screen.getByRole('heading', { name: 'Featured Products' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View All' }).getAttribute('href')).toBe('/products');
    expect(screen.getByText('No featured products yet')).toBeTruthy();
  });

  it('renders products in a two-line horizontally scrollable rail and allows moving left and right', () => {
    const products = Array.from({ length: 28 }, (_, i) => makeProduct(i + 1));
    renderWithStore(<FeaturedProducts products={products} loading={false} />);

    const rail = screen.getByTestId('featured-products-rail');
    expect(rail).toHaveClass('overflow-x-auto');
    expect(rail).toHaveClass('grid-rows-2');
    expect(rail).toHaveClass('grid-flow-col');
    expect(rail).toHaveClass('lg:auto-cols-[calc((100%_-_2.5rem)/6)]');

    // Caps at 24 featured products across the two lines
    expect(rail.children).toHaveLength(24);

    const scrollBy = vi.fn();
    Object.defineProperty(rail, 'scrollBy', { value: scrollBy, configurable: true });

    const leftBtn = screen.getByRole('button', { name: 'Scroll featured products left' });
    const rightBtn = screen.getByRole('button', { name: 'Scroll featured products right' });

    fireEvent.click(rightBtn);
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 320, behavior: 'smooth' });

    fireEvent.click(leftBtn);
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -320, behavior: 'smooth' });
  });

  it('places FeaturedProducts as a full-width section outside the PopularCategories sidebar grid', () => {
    const home = fs.readFileSync(
      path.resolve('src/components/marketplace-home/MarketplaceHome.tsx'),
      'utf8',
    );
    const discoverIdx = home.indexOf('<DiscoverBestSellers');
    const featuredIdx = home.indexOf('<FeaturedProducts');
    const pickIdx = home.indexOf('<ProductPickForYou');
    expect(discoverIdx).toBeGreaterThan(-1);
    expect(featuredIdx).toBeGreaterThan(discoverIdx);
    expect(pickIdx).toBeGreaterThan(featuredIdx);
  });

  it('has no WCAG A/AA accessibility violations', async () => {
    const products = Array.from({ length: 6 }, (_, i) => makeProduct(i + 1));
    await expectNoAxeViolations(
      <Provider store={createTestStore()}>
        <FeaturedProducts products={products} loading={false} />
      </Provider>,
    );
  });
});
