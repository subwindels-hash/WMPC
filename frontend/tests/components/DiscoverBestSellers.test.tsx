import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import DiscoverBestSellers, { selectCatalogProducts } from '@/components/marketplace-home/DiscoverBestSellers';
import type { Product } from '@/types/product.types';

// Product cards need the Redux store; these tests only exercise selection and tabs.
vi.mock('@/components/marketplace-home/FeaturedMarketplace', () => ({
  MarketplaceProductCard: ({ product }: { product: Product }) => <div>{product.name}</div>,
  ProductSkeletons: () => <div>skeletons</div>,
}));

const NOW = Date.parse('2026-10-18T00:00:00Z');
const base = (over: Partial<Product>): Product => ({
  id: 1, vendor_id: 1, name: 'P', slug: 'p', price: '1000', currency: 'NGN', status: 'PUBLISHED', stock: 5,
  tags: [], average_rating: '0', rating_count: 0, sales_count: 0, created_at: '2025-01-01T00:00:00Z', ...over,
} as Product);

const products: Product[] = [
  base({ id: 1, name: 'Low', sales_count: 2 }),
  base({ id: 2, name: 'Top', sales_count: 50 }),
  base({ id: 3, name: 'Fresh', created_at: '2026-10-10T00:00:00Z' }),
  base({ id: 4, name: 'Cut', price: '2000', display_price: 1500 }),
  base({ id: 5, name: 'Bulk', tags: ['Wholesale'] }),
  base({ id: 6, name: 'Verified', vendor: { id: 9, vendor_profile: { business_name: 'V', is_verified: true } } as never }),
];

describe('selectCatalogProducts', () => {
  it('ranks best sellers by sales count and excludes zero-sale products', () => {
    expect(selectCatalogProducts(products, 'bestSellers', NOW).map(p => p.id)).toEqual([2, 1]);
  });
  it('shows only products created within the last 30 days, newest first', () => {
    expect(selectCatalogProducts(products, 'newArrivals', NOW).map(p => p.id)).toEqual([3]);
  });
  it('finds discounted products for deals', () => {
    expect(selectCatalogProducts(products, 'deals', NOW).map(p => p.id)).toEqual([4]);
  });
  it('finds business-tagged and verified-vendor products', () => {
    expect(selectCatalogProducts(products, 'business', NOW).map(p => p.id)).toEqual([5]);
    expect(selectCatalogProducts(products, 'verified', NOW).map(p => p.id)).toEqual([6]);
  });
});

describe('DiscoverBestSellers', () => {
  it('shows the heading, view-all link and empty state for an empty selection', () => {
    render(<DiscoverBestSellers products={[]} loading={false} />);
    expect(screen.getByRole('heading', { name: 'Discover your next best seller' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View all →' }).getAttribute('href')).toBe('/products');
    expect(screen.getByText('No products in this selection yet')).toBeTruthy();
    expect(screen.getByText('explore the full catalog')).toBeTruthy();
  });
  it('switches selections when a tab is clicked', () => {
    render(<DiscoverBestSellers products={products} loading={false} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Deals' }));
    expect(screen.getByRole('tab', { name: 'Deals' }).getAttribute('aria-selected')).toBe('true');
  });
});
