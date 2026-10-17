import { fireEvent, render as rtlRender, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import { store } from '@/store';
import type { Product } from '@/types/product.types';
import B2BProductDiscovery from '@/components/b2b-home/B2BProductDiscovery';
import B2BSourcingHub from '@/components/b2b-home/B2BSourcingHub';
import { B2BHero } from '@/components/b2b-home/B2BHero';
import { B2BSearch } from '@/components/b2b-home/B2BHeader';

function render(ui: React.ReactElement) { return rtlRender(ui, { wrapper: ({ children }) => <Provider store={store}>{children}</Provider> }); }

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('next/image', () => ({ default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }));
vi.mock('@/components/enterprise-home/ProductRails', () => ({
  productHref: (p: Product) => `/products/${p.id}`,
  productImage: (p: Product) => p.images?.images?.[0],
  productPrice: (p: Product) => p.display_price ?? Number(p.price),
}));

const products: Product[] = [
  { id: 1, name: 'Cotton tote bags', price: '2000', stock: 40, sales_count: 10, created_at: '2026-10-01', vendor: { vendor_profile: { business_name: 'Tote Factory', is_verified: true } } },
  { id: 2, name: 'Steel water bottles', price: '5000', display_price: 3500, stock: 20, sales_count: 30, created_at: '2026-10-15', vendor: { vendor_profile: { business_name: 'Bottle Works' } } },
] as Product[];

describe('B2B wholesale redesign', () => {
  it('filters by real vendor verification and discounted prices', () => {
    render(<B2BProductDiscovery products={products} loading={false} />);
    expect(screen.getByText('Cotton tote bags')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Deals' }));
    expect(screen.queryByText('Cotton tote bags')).not.toBeInTheDocument();
    expect(screen.getByText('Steel water bottles')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Verified vendors' }));
    expect(screen.getByText('Cotton tote bags')).toBeInTheDocument();
    expect(screen.queryByText('Steel water bottles')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verified vendors' })).toHaveAttribute('aria-pressed', 'true');
  });

  it.each(['Best sellers', 'New arrivals'])('sorts products with the %s filter', filter => {
    render(<B2BProductDiscovery products={products} loading={false} />);
    fireEvent.click(screen.getByRole('button', { name: filter }));
    const cards = within(screen.getByRole('region', { name: 'Discover products for your business' })).getAllByRole('heading', { level: 3 });
    expect(cards.map(card => card.textContent)).toEqual(['Steel water bottles', 'Cotton tote bags']);
  });

  it('renders useful loading and empty states', () => {
    const { rerender } = render(<B2BProductDiscovery products={[]} loading />);
    expect(screen.getByRole('status', { name: 'Loading products' })).toBeInTheDocument();
    rerender(<B2BProductDiscovery products={products.slice(0, 1)} loading={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Deals' }));
    expect(screen.getByText('No products in this selection yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show all products' }));
    expect(screen.getByText('Cotton tote bags')).toBeInTheDocument();
  });

  it('connects categories and buyer actions to existing routes', () => {
    render(<Provider store={store}><B2BSourcingHub categories={[{ id: 4, name: 'Fashion', slug: 'fashion' }, { id: 2, name: 'Home & Kitchen', slug: 'home' }]} loading={false} /></Provider>);
    expect(screen.getByRole('link', { name: 'Fashion' })).toHaveAttribute('href', '/products?categoryId=4');
    expect(screen.getByRole('link', { name: 'Home & Kitchen' })).toHaveAttribute('href', '/products?categoryId=2');
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /Custom sourcing/ })).toHaveAttribute('href', '/b2b');
  });

  it('preserves campaign scheduling and carousel navigation', () => {
    render(<B2BHero config={{ slides: [
      { heading: 'Disabled promotion', active: false },
      { heading: 'Expired promotion', endAt: '2000-01-01' },
      { heading: 'Future promotion', startAt: '2099-01-01' },
      { heading: 'Live promotion', ctaUrl: '/products' },
      { heading: 'Another promotion', ctaUrl: '/store' },
    ] }} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Live promotion');
    fireEvent.click(screen.getByRole('button', { name: 'Next campaign' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Another promotion');
    expect(screen.queryByText('Expired promotion')).not.toBeInTheDocument();
  });

  it('does not replace disabled campaigns with made-up offers', () => {
    render(<B2BHero config={{ slides: [{ heading: 'Disabled campaign', active: false }] }} />);
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('does not append default promotions to an administrator-configured campaign', () => {
    render(<B2BHero config={{ heading: 'Admin campaign', ctaUrl: '/products' }} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Admin campaign');
    fireEvent.click(screen.getByRole('button', { name: 'Next campaign' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Admin campaign');
  });

  it('removes the Products and AI Search tabs while preserving search and media controls', () => {
    render(<B2BSearch />);
    expect(screen.queryByRole('tablist', { name: 'Search modes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Products' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'AI Search' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search by image' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search by voice' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Search the marketplace' }), { target: { value: 'cotton tote bags' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(push).toHaveBeenLastCalledWith('/search?q=cotton+tote+bags');
  });
  it('places all Nigeria service icons directly below the two sourcing cards', () => {
    render(<B2BSourcingHub categories={[]} loading={false} />);
    const nigeria = screen.getByRole('region', { name: 'Nigeria services' });
    expect(nigeria.previousElementSibling).toContainElement(screen.getByRole('heading', { name: 'Product sourcing' }));
    expect(nigeria.previousElementSibling).toContainElement(screen.getByRole('heading', { name: 'Custom sourcing' }));
    expect(nigeria).toContainElement(screen.getByRole('link', { name: 'Airtime' }));
    expect(nigeria).toContainElement(screen.getByRole('link', { name: 'Usage' }));
  });

});
