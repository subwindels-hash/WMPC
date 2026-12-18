import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product } from '@/types/product.types';
import ProductCatalog from '@/components/marketplace/ProductCatalog';
import InfiniteProductFeed from '@/components/products/InfiniteProductFeed';
import AiSearchAssistant from '@/components/search/AiSearchAssistant';
import { appendUniqueProducts } from '@/hooks/useInfiniteScroll';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), push: vi.fn(), query: 'q=bolts&page=2&sort=price_asc', pathname: '/products' }));
vi.mock('@/lib/api', () => ({ default: { get: mocks.get, post: mocks.post } }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(mocks.query), useRouter: () => ({ push: mocks.push }), usePathname: () => mocks.pathname }));
vi.mock('@/lib/cartStorage', () => ({ loadCustomerLocation: () => null }));
vi.mock('@/components/products/ProductGrid', () => ({ default: ({ products, emptyMessage, onProductClick }: { products: Product[]; emptyMessage: string; onProductClick?: (product: Product, position: number) => void }) => <div>{products.length ? products.map((product, index) => <button key={product.id} onClick={() => onProductClick?.(product, index + 1)}>{product.name}</button>) : emptyMessage}</div> }));

beforeEach(() => {
  mocks.query = 'q=bolts&page=2&sort=price_asc'; mocks.pathname = '/products'; mocks.get.mockReset(); mocks.push.mockReset(); mocks.post.mockReset(); mocks.post.mockResolvedValue({ data: {} });
  mocks.get.mockImplementation((url: string) => Promise.resolve(url === '/products/categories' ? { data: { data: [{ id: 4, name: 'Hardware' }] } } : { data: { data: [{ id: 9, name: 'Catalog test record' }], meta: { pagination: { total: 61, totalPages: 3 } } } }));
});

afterEach(() => { vi.unstubAllGlobals(); });

describe('integrated server-filtered catalog', () => {
  it('requests server filters, displays authoritative totals, and infinitely loads the next page on scroll without pagination buttons', async () => {
    const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    bounds.mockReturnValue({ top: 2000, bottom: 2016, left: 0, right: 100, width: 100, height: 16, x: 0, y: 2000, toJSON: () => ({}) } as DOMRect);
    mocks.get.mockImplementation((url: string, config?: { params?: { page?: number } }) => {
      if (url === '/products/categories') return Promise.resolve({ data: { data: [{ id: 4, name: 'Hardware' }] } });
      const reqPage = config?.params?.page ?? 2;
      const item = reqPage === 3 ? { id: 10, name: 'Scrolled page 3 record' } : { id: 9, name: 'Catalog test record' };
      return Promise.resolve({ data: { data: [item], meta: { pagination: { total: 61, totalPages: 3 } } } });
    });
    render(<ProductCatalog />);
    expect(await screen.findByText('Catalog test record')).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith('/search', expect.objectContaining({ params: expect.objectContaining({ q: 'bolts', page: 2, sort: 'price_asc', limit: 24 }) }));
    expect(screen.getByText('61 results')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /load more|next|previous/i })).not.toBeInTheDocument();
    bounds.mockReturnValue({ top: 1000, bottom: 1016, left: 0, right: 100, width: 100, height: 16, x: 0, y: 1000, toJSON: () => ({}) } as DOMRect);
    fireEvent.scroll(window);
    // findBy* defaults to a 1s deadline, which the scroll -> fetch -> render chain
    // can exceed when the whole suite runs in parallel. Generous timeout, same
    // assertion.
    expect(await screen.findByText('Scrolled page 3 record', undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText('Catalog test record')).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith('/search', expect.objectContaining({ params: expect.objectContaining({ q: 'bolts', page: 3, sort: 'price_asc', limit: 24 }) }));
    // The default 5s test budget is not enough for scroll -> fetch -> render when
    // the whole suite runs in parallel (observed timeouts on a green tree).
  }, 20_000);
  it('resets the page and keeps filters in the URL on sort change', async () => {
    render(<ProductCatalog />); await screen.findByText('Catalog test record');
    fireEvent.change(screen.getByRole('combobox', { name: 'Sort products' }), { target: { value: 'rating' } });
    expect(mocks.push).toHaveBeenLastCalledWith('/products?q=bolts&sort=rating', { scroll: false });
  });
  it('forces supplier scope and preserves it when filters are cleared', async () => {
    mocks.pathname = '/stores/7'; mocks.query = 'vendorId=999&categoryId=4';
    render(<ProductCatalog vendorId={7} />); await screen.findByText('Catalog test record');
    expect(mocks.get).toHaveBeenCalledWith('/search', expect.objectContaining({ params: expect.objectContaining({ vendorId: 7, categoryId: 4 }) }));
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/stores/7');
  });
  it('distinguishes a failed catalog from an empty catalog and retries', async () => {
    let failed = true;
    mocks.get.mockImplementation((url: string) => url === '/search' && failed ? Promise.reject(new Error('offline')) : Promise.resolve({ data: { data: [], meta: { pagination: { total: 0, totalPages: 0 } } } }));
    render(<ProductCatalog />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Your filters have been kept');
    expect(screen.queryByText('No products match these filters')).not.toBeInTheDocument();
    failed = false; fireEvent.click(screen.getByRole('button', { name: 'Retry catalog' }));
    expect(await screen.findByText('No products match these filters')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
  it('renders saved visual matches on the public product catalog route without running a text search', async () => {
    mocks.query = 'image=1';
    sessionStorage.setItem('wmpc:imageMatches', JSON.stringify([{ product: { id: 101, name: 'Visual match result' }, similarity: 92 }]));

    render(<ProductCatalog />);

    expect(await screen.findByText('Visual match result')).toBeInTheDocument();
    expect(screen.getByText('Visual matches')).toBeInTheDocument();
    expect(mocks.get).not.toHaveBeenCalledWith('/search', expect.anything());
  });

  it('does not inject unscoped visual matches into a supplier store', async () => {
    mocks.pathname = '/stores/7'; mocks.query = 'image=1';
    sessionStorage.setItem('wmpc:imageMatches', JSON.stringify([{ product: { id: 100, name: 'Other supplier record' } }]));
    render(<ProductCatalog vendorId={7} />);
    await screen.findByText('Catalog test record');
    expect(screen.queryByText('Other supplier record')).not.toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith('/search', expect.objectContaining({ params: expect.objectContaining({ vendorId: 7 }) }));
  });
  it('starts with collapsed filters on mobile so results remain in reach', async () => {
    const width = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    try {
      const { container } = render(<ProductCatalog />);
      await screen.findByText('Catalog test record');
      expect(container.querySelector('details')).not.toHaveAttribute('open');
    } finally { Object.defineProperty(window, 'innerWidth', { value: width, configurable: true }); }
  });
  it('renders the product filters as a straight bar directly below the catalog search form', async () => {
    const { container } = render(<ProductCatalog />);
    await screen.findByText('Catalog test record');
    const searchForm = screen.getByRole('search');
    const filterBar = screen.getByText('Product filters').closest('details')!.parentElement!;
    expect(container.querySelector('aside')).not.toBeInTheDocument();
    expect(searchForm.compareDocumentPosition(filterBar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Category' })).toBeInTheDocument();
    expect(screen.getByLabelText('Minimum unit price').closest('form')).toBe(screen.getByRole('button', { name: 'Apply filters' }).closest('form'));
  });
  it('shows an open arrow on the filter bar and a close X that collapses it', async () => {
    render(<ProductCatalog />);
    await screen.findByText('Catalog test record');
    const details = screen.getByText('Product filters').closest('details')!;
    await waitFor(() => expect(details).toHaveAttribute('open'));
    expect(details.querySelector('summary svg')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close product filters' }));
    await waitFor(() => expect(details).not.toHaveAttribute('open'));
    expect(screen.queryByRole('button', { name: 'Close product filters' })).not.toBeInTheDocument();
  });
  it('aborts in-flight search on unmount', () => {
    mocks.get.mockImplementation(() => new Promise(() => undefined));
    const { unmount } = render(<ProductCatalog />);
    const options = mocks.get.mock.calls.find(call => call[0] === '/search')?.[1];
    unmount(); expect(options.signal.aborted).toBe(true);
  });
  it('offers nested database categories with breadcrumb labels and retains a selected child', async () => {
    mocks.query = 'categoryId=5';
    mocks.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url === '/products/categories' ? [{ id: 4, name: 'Hardware', children: [{ id: 5, name: 'Fasteners' }] }] : [] } }));
    render(<ProductCatalog />);
    await screen.findByRole('option', { name: 'Hardware / Fasteners' });
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveValue('5');
    expect(screen.getByRole('heading', { name: 'Fasteners' })).toBeInTheDocument();
  });
  it('preserves the active category while options fail and retries independently of results', async () => {
    mocks.query = 'q=bolts&categoryId=5'; let offline = true;
    mocks.get.mockImplementation((url: string) => url === '/products/categories' && offline ? Promise.reject(new Error('offline')) : Promise.resolve({ data: { data: url === '/products/categories' ? [{ id: 5, name: 'Fasteners' }] : [{ id: 9, name: 'Catalog test record' }] } }));
    render(<ProductCatalog />);
    await screen.findByRole('button', { name: 'Retry categories' });
    expect(await screen.findByText('Catalog test record')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Category' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Minimum unit price'), { target: { value: '20' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Apply filters' }).closest('form')!);
    expect(mocks.push).toHaveBeenLastCalledWith('/products?q=bolts&categoryId=5&minPrice=20', { scroll: false });
    offline = false; fireEvent.click(screen.getByRole('button', { name: 'Retry categories' }));
    await screen.findByRole('option', { name: 'Fasteners' });
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Category' })).toBeEnabled());
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveValue('5');
    expect(mocks.get.mock.calls.filter(call => call[0] === '/search')).toHaveLength(1);
  });
  it('treats malformed category responses as failures rather than an empty tree', async () => {
    mocks.get.mockResolvedValue({ data: { data: {} } });
    render(<ProductCatalog />);
    await screen.findByRole('button', { name: 'Retry categories' });
    expect(screen.queryByText('No published categories are available.')).not.toBeInTheDocument();
  });
  it('labels a successful empty category tree without inventing categories', async () => {
    mocks.get.mockResolvedValue({ data: { data: [] } });
    render(<ProductCatalog />);
    await screen.findByText('No published categories are available.');
    expect(screen.queryByRole('button', { name: 'Retry categories' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('option').filter(option => option.parentElement?.id === 'catalog-category')).toHaveLength(1);
  });
  it('aborts the category request on unmount', () => {
    mocks.get.mockImplementation(() => new Promise(() => undefined));
    const { unmount } = render(<ProductCatalog />);
    const request = mocks.get.mock.calls.find(call => call[0] === '/products/categories');
    unmount(); expect(request?.[1].signal.aborted).toBe(true);
  });
  it('does not navigate for a reversed price range and allows correction', async () => {
    render(<ProductCatalog />); await screen.findByText('Catalog test record');
    fireEvent.change(screen.getByLabelText('Minimum unit price'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Maximum unit price'), { target: { value: '20' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Apply filters' }).closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Maximum unit price must be greater');
    expect(mocks.push).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Maximum unit price')).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(screen.getByLabelText('Maximum unit price'), { target: { value: '60' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Apply filters' }).closest('form')!);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(mocks.push).toHaveBeenLastCalledWith('/products?q=bolts&sort=price_asc&minPrice=50&maxPrice=60', { scroll: false });
  });
  it('allows zero and equal price bounds', async () => {
    render(<ProductCatalog />); await screen.findByText('Catalog test record');
    fireEvent.change(screen.getByLabelText('Minimum unit price'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Maximum unit price'), { target: { value: '0' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Apply filters' }).closest('form')!);
    expect(mocks.push).toHaveBeenLastCalledWith('/products?q=bolts&sort=price_asc&minPrice=0&maxPrice=0', { scroll: false });
  });
  it.each(['accepted', 'refused', 'throwing', 'unavailable'] as const)('handles an %s click beacon without blocking the product callback', async mode => {
    const beacon = vi.fn(() => { if (mode === 'throwing') throw new Error('blocked'); return mode === 'accepted'; });
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { sendBeacon: mode === 'unavailable' ? undefined : beacon }));
    mocks.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url === '/products/categories' ? [] : [{ id: 9, name: 'Catalog test record' }], meta: { searchTrackingToken: 'signed-search-token' } } }));
    render(<ProductCatalog />);
    fireEvent.click(await screen.findByRole('button', { name: 'Catalog test record' }));
    if (mode === 'accepted') {
      expect(beacon).toHaveBeenCalledWith('/api/v1/search/click', expect.any(Blob));
      expect(mocks.post).not.toHaveBeenCalled();
    } else expect(mocks.post).toHaveBeenCalledWith('/search/click', { trackingToken: 'signed-search-token', productId: 9, position: 1 });
  });
  it('does not attribute clicks without a signed search token', async () => {
    render(<ProductCatalog />);
    fireEvent.click(await screen.findByRole('button', { name: 'Catalog test record' }));
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('automatically loads additional pages on supplier vendor store pages and deduplicates products', async () => {
    mocks.pathname = '/stores/7';
    mocks.query = '';
    mocks.get.mockImplementation((url: string, config?: { params?: { page?: number } }) => {
      if (url === '/products/categories') return Promise.resolve({ data: { data: [] } });
      const reqPage = config?.params?.page ?? 1;
      const rows = reqPage === 2
        ? [{ id: 9, name: 'Catalog test record' }, { id: 15, name: 'Vendor page 2 product' }]
        : [{ id: 9, name: 'Catalog test record' }];
      return Promise.resolve({ data: { data: rows, meta: { pagination: { total: 2, totalPages: 2 } } } });
    });
    render(<ProductCatalog vendorId={7} />);
    expect(await screen.findByText('Catalog test record')).toBeInTheDocument();
    fireEvent.scroll(window);
    expect(await screen.findByText('Vendor page 2 product', undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getAllByText('Catalog test record')).toHaveLength(1);
    expect(mocks.get).toHaveBeenCalledWith('/search', expect.objectContaining({ params: expect.objectContaining({ vendorId: 7, page: 2 }) }));
  });

  it('streams continuous products on product detail pages via InfiniteProductFeed without a Load More button', async () => {
    mocks.get.mockImplementation((_url: string, config?: { params?: { page?: number } }) => {
      const reqPage = config?.params?.page ?? 1;
      const rows = reqPage === 2
        ? [{ id: 22, name: 'More to explore page 2' }]
        : [{ id: 9, name: 'Current product excluded' }, { id: 21, name: 'More to explore page 1' }];
      return Promise.resolve({ data: { data: rows, meta: { pagination: { total: 3, totalPages: 2 } } } });
    });
    render(<InfiniteProductFeed excludeProductId={9} />);
    expect(await screen.findByText('More to explore page 1')).toBeInTheDocument();
    expect(screen.queryByText('Current product excluded')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /load more|next|previous/i })).not.toBeInTheDocument();
    fireEvent.scroll(window);
    expect(await screen.findByText('More to explore page 2', undefined, { timeout: 8000 })).toBeInTheDocument();
  });

  it('appendUniqueProducts preserves order and deduplicates by id without mutating inputs', () => {
    const first = [{ id: 1, name: 'A' } as Product, { id: 2, name: 'B' } as Product];
    const second = [{ id: 2, name: 'B duplicate' } as Product, { id: 3, name: 'C' } as Product];
    expect(appendUniqueProducts(first, second).map(item => item.id)).toEqual([1, 2, 3]);
    expect(first.map(item => item.id)).toEqual([1, 2]);
  });

  it('displays matching vendor store links in search results when searching by query', async () => {
    mocks.get.mockImplementation((url: string) =>
      Promise.resolve(
        url === '/products/categories'
          ? { data: { data: [] } }
          : {
              data: {
                data: [{ id: 9, name: 'Catalog test record' }],
                meta: {
                  pagination: { total: 1, totalPages: 1 },
                  vendors: [
                    {
                      id: 7,
                      name: 'Lagos Industrial Supplies',
                      what_are_you_selling: 'Industrial bolts & fasteners',
                      is_verified: true,
                      vendor_type: 'GENERAL',
                      product_count: 14,
                      store_url: '/stores/7',
                    },
                  ],
                },
              },
            },
      ),
    );
    render(<ProductCatalog />);
    expect(await screen.findByText(/Lagos Industrial Supplies/)).toBeInTheDocument();
    const storeLink = screen.getByRole('link', { name: /Lagos Industrial Supplies/i });
    expect(storeLink).toHaveAttribute('href', '/stores/7');
  });

  it('allows searching for vendors and vendor pages in AI Product Assistant', async () => {
    mocks.post.mockResolvedValue({
      data: {
        data: {
          query: 'verified electronics vendors',
          matches: [],
          vendors: [
            {
              vendor_id: 11,
              name: 'Abuja Tech Hub',
              what_are_you_selling: 'Smartphones and laptops',
              is_verified: true,
              vendor_type: 'GENERAL',
              product_count: 8,
              store_url: '/stores/11',
              reason: 'Specializes in Smartphones and laptops',
            },
          ],
          total: 0,
        },
      },
    });
    render(<AiSearchAssistant />);
    fireEvent.change(screen.getByRole('textbox', { name: 'AI product search query' }), {
      target: { value: 'verified electronics vendors' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText('Abuja Tech Hub')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Abuja Tech Hub/i })).toHaveAttribute('href', '/stores/11');
  });

  it('falls back to the vendor ID when an AI-provided store URL is external', async () => {
    mocks.post.mockResolvedValue({
      data: { data: { matches: [], vendors: [{
        vendor_id: 12,
        name: 'Kano Electronics',
        is_verified: false,
        vendor_type: 'GENERAL',
        product_count: 2,
        store_url: 'https://evil.example/collect',
        reason: 'Matches the query.',
      }] } },
    });
    render(<AiSearchAssistant />);
    fireEvent.change(screen.getByRole('textbox', { name: 'AI product search query' }), { target: { value: 'electronics' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByRole('link', { name: /Kano Electronics/i })).toHaveAttribute('href', '/stores/12');
  });
});
