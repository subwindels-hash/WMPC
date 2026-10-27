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
beforeEach(() => {
  mocks.get.mockReset(); mocks.put.mockReset();
  mocks.get.mockResolvedValue({ data: { data: [{ id: 8, name: 'Published test listing', status: 'ACTIVE', stock: 10, price: '100', currency: 'USD' }], meta: { pagination: { total: 41, totalPages: 3 } } } });
});

describe('vendor catalog within the unchanged API contract', () => {
  it('uses the authenticated numeric vendor ID and automatically loads the next page on scroll', async () => {
    mocks.get.mockImplementation((_url: string, config?: { params?: { page?: number } }) => {
      const reqPage = config?.params?.page ?? 1;
      const item = reqPage === 2
        ? { id: 12, name: 'Second page vendor listing', status: 'ACTIVE', stock: 5, price: '150', currency: 'USD' }
        : { id: 8, name: 'Published test listing', status: 'ACTIVE', stock: 10, price: '100', currency: 'USD' };
      return Promise.resolve({ data: { data: [item], meta: { pagination: { total: 41, totalPages: 3 } } } });
    });
    renderCatalog(); await screen.findByText('Published test listing');
    expect(mocks.get).toHaveBeenCalledWith('/products', expect.objectContaining({ params: expect.objectContaining({ vendorId: 7, limit: 20, page: 1 }) }));
    expect(screen.getByText(/Draft and review-state inventory requires an approved/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /load more|next|previous/i })).not.toBeInTheDocument();
    fireEvent.scroll(window);
    expect(await screen.findByText('Second page vendor listing', undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText('Published test listing')).toBeInTheDocument();
    await waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith('/products', expect.objectContaining({ params: expect.objectContaining({ vendorId: 7, page: 2 }) })));
    // The default 5s test budget is not enough for scroll -> fetch -> render when
    // the whole suite runs in parallel (observed timeouts on a green tree).
  }, 20_000);
  it('does not offer a publish override for suspended or review-state records', async () => {
    mocks.get.mockResolvedValue({ data: { data: [{ id: 9, name: 'Suspended test listing', status: 'SUSPENDED', stock: 0, price: '100' }] } });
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
