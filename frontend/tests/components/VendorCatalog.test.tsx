import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import VendorProductsPage from '@/app/vendor/products/page';

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => '/vendor/products', useParams: () => ({ id: '8' }) }));
vi.mock('@/lib/api', () => ({ default: mocks }));
function renderCatalog() {
  const store = configureStore({ reducer: { auth: () => ({ user: { id: 7, roleName: 'VENDOR' }, isAuthenticated: true, isLoading: false, hasInitialized: true }) } });
  return render(<Provider store={store}><VendorProductsPage /></Provider>);
}
// Complete VendorProductRow shape (lib/vendorProducts.ts); the page calls toLocaleString on views/sales.
const vendorRow = (overrides: Record<string, unknown>) => ({
  slug: 'test-listing', sku: null, image: null, category: null, productType: 'PHYSICAL', saleMode: 'FIXED',
  salePrice: null, isFeatured: false, qualityScore: 0, views: 0, sales: 0, rating: 0, ratingCount: 0,
  reserved: 0, lowStock: false, scheduledAt: null, updatedAt: '2026-11-01T00:00:00Z', createdAt: '2026-10-01T00:00:00Z',
  currency: 'USD', ...overrides,
});
// Full VendorStats payload for GET /vendor-products/stats (see lib/vendorProducts.ts).
const vendorStats = { total: 1, published: 1, pendingApproval: 0, drafts: 0, rejected: 0, scheduled: 0, archived: 0, suspended: 0, outOfStock: 0, lowStock: 0, totalViews: 0, totalUnitsSold: 0 };
const listPayload = (items: unknown[]) => ({ data: { data: items, meta: { pagination: { total: 41, totalPages: 3 } } } });
// Route by endpoint so the stats call never receives the product list.
function serve(list: (params?: Record<string, unknown>) => unknown) {
  return (url: string, config?: { params?: Record<string, unknown> }) => {
    if (url === '/vendor-products/stats') return Promise.resolve({ data: { data: vendorStats } });
    if (url === '/vendor-products/drafts') return Promise.resolve({ data: { data: [] } });
    return Promise.resolve(list(config?.params));
  };
}
beforeEach(() => {
  mocks.get.mockReset(); mocks.put.mockReset();
  mocks.get.mockImplementation(serve(() => listPayload([vendorRow({ id: 8, name: 'Published test listing', status: 'ACTIVE', stock: 10, price: '100' })])));
});

describe('vendor catalog within the unchanged API contract', () => {
  it('uses the vendor product engine (/vendor-products) and loads the next page on scroll', async () => {
    mocks.get.mockImplementation(serve((params) => {
      const reqPage = (params?.page as number | undefined) ?? 1;
      const item = reqPage === 2
        ? vendorRow({ id: 12, name: 'Second page vendor listing', status: 'ACTIVE', stock: 5, price: '150' })
        : vendorRow({ id: 8, name: 'Published test listing', status: 'ACTIVE', stock: 10, price: '100' });
      return listPayload([item]);
    }));
    renderCatalog(); await screen.findByText('Published test listing');
    // Owner decision: keep the /vendor-products engine. The server scopes rows to the signed-in vendor.
    expect(mocks.get).toHaveBeenCalledWith('/vendor-products', expect.objectContaining({ params: expect.objectContaining({ limit: 20, page: 1 }) }));
    expect(screen.getByText(/Draft and review-state inventory requires an approved/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /load more|next|previous/i })).not.toBeInTheDocument();
    fireEvent.scroll(window);
    expect(await screen.findByText('Second page vendor listing', undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText('Published test listing')).toBeInTheDocument();
    await waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith('/vendor-products', expect.objectContaining({ params: expect.objectContaining({ page: 2 }) })));
    // The default 5s test budget is not enough for scroll -> fetch -> render when
    // the whole suite runs in parallel (observed timeouts on a green tree).
  }, 20_000);
  it('does not offer a publish override for suspended or review-state records', async () => {
    mocks.get.mockImplementation(serve(() => listPayload([vendorRow({ id: 9, name: 'Suspended test listing', status: 'SUSPENDED', stock: 0, price: '100' })])));
    renderCatalog(); await screen.findByText('Suspended test listing');
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Set draft' })).not.toBeInTheDocument();
  });
  it('does not report a failed status update as saved', async () => {
    mocks.put.mockRejectedValue(new Error('denied'));
    renderCatalog(); await screen.findByText('Published test listing');
    fireEvent.click(screen.getByRole('button', { name: 'Set draft' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not saved');
    expect(mocks.put).toHaveBeenCalledWith('/products/8', { status: 'DRAFT' });
  });
});
