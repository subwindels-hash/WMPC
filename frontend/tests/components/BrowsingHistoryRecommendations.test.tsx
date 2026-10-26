import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product } from '@/types/product.types';
import { analyze } from '../a11y/harness';

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  delete: vi.fn(),
  get: vi.fn(),
  cachedGet: vi.fn(),
  authenticated: { value: false },
}));

vi.mock('@/lib/api', () => ({ default: { post: mocks.post, delete: mocks.delete, get: mocks.get } }));
vi.mock('@/lib/publicDataCache', () => ({
  cachedGet: mocks.cachedGet,
  PUBLIC_CACHE_TTL_MS: { homepage: 30_000, categories: 60_000, short: 15_000 },
}));
vi.mock('@/hooks/useIsAuthenticated', () => ({ useIsAuthenticated: () => mocks.authenticated.value }));
vi.mock('@/components/marketplace-home/FeaturedMarketplace', () => ({
  ProductSkeletons: () => <div data-testid="rail-skeletons" />,
}));
vi.mock('@/components/products/ProductCard', () => ({
  default: ({ product }: { product: Product }) => (
    <article data-testid={`rail-card-${product.id}`}>
      <a href={`/products/${product.id}`}>{product.name}</a>
      <span>{product.price}</span>
    </article>
  ),
}));

const BrowsingHistoryRecommendations = (await import('@/components/marketplace-home/BrowsingHistoryRecommendations')).default;
const { BROWSING_HISTORY_CHANGED_EVENT } = await import('@/lib/browsingHistory');

const CONSENT_KEY = 'wmpc:browsing-history-consent:v1';
const HISTORY_KEY = 'wmpc:browsing-history:v1';

const product = (id: number, over: Partial<Product> = {}): Product => ({
  id,
  vendor_id: 2,
  category_id: 1,
  name: `Product ${id}`,
  slug: `product-${id}`,
  price: '18500',
  currency: 'NGN',
  status: 'ACTIVE',
  stock: 40,
  images: { images: [`/images/demo-products/p${id}.jpg`] },
  tags: [],
  average_rating: '4.5',
  rating_count: 12,
  sales_count: 8,
  created_at: '2026-10-01T00:00:00Z',
  ...over,
} as Product);

const railSection = () => screen.getByRole('heading', { name: /browsing history/i }).closest('section') as HTMLElement;

beforeEach(() => {
  mocks.post.mockReset();
  mocks.delete.mockReset();
  mocks.get.mockReset();
  mocks.cachedGet.mockReset();
  mocks.authenticated.value = false;
  window.localStorage.clear();
});

describe('BrowsingHistoryRecommendations — cold start', () => {
  it('renders the real popular products returned for an empty browsing history', async () => {
    mocks.post.mockResolvedValue({ data: { data: [product(1), product(2)], meta: { source: 'popular', personalized: false, historyCount: 0 } } });
    render(<BrowsingHistoryRecommendations />);

    expect(await screen.findByTestId('rail-card-1')).toBeTruthy();
    expect(screen.getByTestId('rail-card-2')).toBeTruthy();
    // Real catalogue link + price, no fabricated rows.
    expect(screen.getByRole('link', { name: 'Product 1' }).getAttribute('href')).toBe('/products/1');
    expect(screen.getAllByText('18500')).toHaveLength(2);
    // The request carries no device history without consent.
    expect(mocks.post).toHaveBeenCalledWith('/storefront/recommendations/browsing-history', {
      limit: 18,
      consent: false,
      viewedProductIds: [],
    });
    expect(screen.getByText('Popular products while your browsing history is empty.')).toBeTruthy();
  });

  it('offers "Use device history" and "Not now" to guests only', async () => {
    mocks.post.mockResolvedValue({ data: { data: [product(1)], meta: { source: 'popular' } } });
    render(<BrowsingHistoryRecommendations />);
    await screen.findByTestId('rail-card-1');

    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));

    await waitFor(() => expect(window.localStorage.getItem(CONSENT_KEY)).toBe('denied'));
    // Declining must clear any device history and never send viewed ids.
    expect(window.localStorage.getItem(HISTORY_KEY)).toBeNull();
    await waitFor(() =>
      expect(mocks.post).toHaveBeenLastCalledWith('/storefront/recommendations/browsing-history', {
        limit: 18,
        consent: false,
        viewedProductIds: [],
      }),
    );
    expect(screen.getByText(/Device history is off/i)).toBeTruthy();
    // The shopper can still change their mind.
    expect(screen.getByRole('button', { name: 'Use device history' })).toBeTruthy();
  });

  it('grants consent from the section and then sends only the device ids', async () => {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify([7, 8]));
    mocks.post.mockResolvedValue({ data: { data: [product(9)], meta: { source: 'browsing_history', personalized: true, historyCount: 2 } } });
    render(<BrowsingHistoryRecommendations />);
    await screen.findByTestId('rail-card-9');

    fireEvent.click(screen.getByRole('button', { name: 'Use device history' }));

    await waitFor(() => expect(window.localStorage.getItem(CONSENT_KEY)).toBe('granted'));
    await waitFor(() =>
      expect(mocks.post).toHaveBeenLastCalledWith('/storefront/recommendations/browsing-history', {
        limit: 18,
        consent: true,
        viewedProductIds: [7, 8],
      }),
    );
    expect(screen.getByRole('button', { name: 'Clear history' })).toBeTruthy();
  });
});

describe('BrowsingHistoryRecommendations — consented history', () => {
  it('shows personalised products for a guest who consented', async () => {
    window.localStorage.setItem(CONSENT_KEY, 'granted');
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify([1, 2]));
    mocks.post.mockResolvedValue({ data: { data: [product(3), product(4)], meta: { source: 'browsing_history', personalized: true, historyCount: 2 } } });
    render(<BrowsingHistoryRecommendations />);

    expect(await screen.findByTestId('rail-card-3')).toBeTruthy();
    expect(screen.getByText('Based on this device’s consented browsing history.')).toBeTruthy();
    expect(screen.queryByText(/Want more relevant picks/i)).toBeNull();
  });

  it('picks up a later product view through the device-history change event', async () => {
    window.localStorage.setItem(CONSENT_KEY, 'granted');
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify([1]));
    mocks.post.mockResolvedValue({ data: { data: [product(2)], meta: { source: 'browsing_history', personalized: true, historyCount: 1 } } });
    render(<BrowsingHistoryRecommendations />);
    await screen.findByTestId('rail-card-2');

    window.localStorage.setItem(HISTORY_KEY, JSON.stringify([5, 1]));
    window.dispatchEvent(new Event(BROWSING_HISTORY_CHANGED_EVENT));

    await waitFor(() =>
      expect(mocks.post).toHaveBeenLastCalledWith('/storefront/recommendations/browsing-history', {
        limit: 18,
        consent: true,
        viewedProductIds: [5, 1],
      }),
    );
  });
});

describe('BrowsingHistoryRecommendations — resilience', () => {
  it('falls back to the live storefront feed when the recommendations endpoint fails', async () => {
    mocks.post.mockRejectedValue({ response: { data: { error: { message: 'Not found' } } } });
    mocks.cachedGet.mockResolvedValue({
      data: {
        data: [
          product(11),
          product(12, { stock: 0 }),
          product(13, { status: 'DRAFT' }),
          product(14),
        ],
      },
    });
    render(<BrowsingHistoryRecommendations />);

    expect(await screen.findByTestId('rail-card-11')).toBeTruthy();
    expect(screen.getByTestId('rail-card-14')).toBeTruthy();
    // Out-of-stock and non-active rows are never recommended.
    expect(screen.queryByTestId('rail-card-12')).toBeNull();
    expect(screen.queryByTestId('rail-card-13')).toBeNull();
    expect(screen.getByText('Popular products from the live marketplace catalogue.')).toBeTruthy();
  });

  it('shows a retryable error only when both sources fail', async () => {
    mocks.post.mockRejectedValue({ response: { data: { error: { message: 'Service unavailable' } } } });
    mocks.cachedGet.mockRejectedValue(new Error('offline'));
    render(<BrowsingHistoryRecommendations />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Service unavailable');
    mocks.post.mockResolvedValue({ data: { data: [product(21)], meta: { source: 'popular' } } });
    fireEvent.click(screen.getByRole('button', { name: 'Retry recommendations' }));

    expect(await screen.findByTestId('rail-card-21')).toBeTruthy();
  });

  it('shows a polished empty state when no eligible products exist', async () => {
    mocks.post.mockResolvedValue({ data: { data: [], meta: { source: 'popular', count: 0 } } });
    render(<BrowsingHistoryRecommendations />);

    const empty = await screen.findByTestId('browsing-history-recommendations-empty');
    expect(empty).toHaveTextContent('Recommendations will appear when products become available');
    expect(screen.getByRole('link', { name: 'Browse products' }).getAttribute('href')).toBe('/products');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(railSection()).toBeTruthy();
  });
});

describe('BrowsingHistoryRecommendations — layout contract', () => {
  it('stays in normal document flow so it never covers the floating widgets', async () => {
    mocks.post.mockResolvedValue({ data: { data: [product(1), product(2)], meta: { source: 'popular' } } });
    const { container } = render(<BrowsingHistoryRecommendations />);
    await screen.findByTestId('rail-card-1');
    const positioned = [...container.querySelectorAll('[class]')]
      .map((element) => element.getAttribute('class') ?? '')
      .filter((classes) => /\b(fixed|sticky)\b/.test(classes));
    expect(positioned).toEqual([]);
  });

  it('keeps a stable card width across the responsive breakpoints', async () => {
    mocks.post.mockResolvedValue({ data: { data: [product(1)], meta: { source: 'popular' } } });
    render(<BrowsingHistoryRecommendations />);
    const card = (await screen.findByTestId('rail-card-1')).parentElement as HTMLElement;
    // Mobile first, then one at a time up to seven columns — unchanged geometry.
    for (const width of ['w-[72%]', 'sm:w-[calc((100%-1rem)/3)]', 'md:w-[calc((100%-1.5rem)/4)]', 'lg:w-[calc((100%-2rem)/5)]', 'xl:w-[calc((100%-2.5rem)/6)]', '2xl:w-[calc((100%-3rem)/7)]']) {
      expect(card.className).toContain(width);
    }
  });
});

describe('BrowsingHistoryRecommendations — carousel controls', () => {
  it('enables the arrows only when the rail can scroll and moves it in both directions', async () => {
    mocks.post.mockResolvedValue({ data: { data: [product(1), product(2), product(3)], meta: { source: 'popular' } } });
    render(<BrowsingHistoryRecommendations />);
    const rail = await screen.findByTestId('browsing-history-recommendations-rail');
    const scrollBy = vi.fn();
    Object.defineProperty(rail, 'scrollBy', { value: scrollBy, configurable: true });
    Object.defineProperty(rail, 'scrollWidth', { value: 1200, configurable: true });
    Object.defineProperty(rail, 'clientWidth', { value: 600, configurable: true });
    rail.scrollLeft = 0;

    const left = screen.getByRole('button', { name: /recommendations left/i });
    const right = screen.getByRole('button', { name: /recommendations right/i });

    fireEvent.scroll(rail);
    await waitFor(() => expect((right as HTMLButtonElement).disabled).toBe(false));
    expect((left as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(right);
    expect(scrollBy).toHaveBeenCalledWith({ left: expect.any(Number), behavior: 'smooth' });
    expect(scrollBy.mock.calls[0][0].left).toBeGreaterThan(0);

    // Scrolled into the middle: both directions are available.
    rail.scrollLeft = 300;
    fireEvent.scroll(rail);
    await waitFor(() => expect((left as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(left);
    expect(scrollBy.mock.calls[1][0].left).toBeLessThan(0);

    // Fully scrolled: the right arrow disables again.
    rail.scrollLeft = 600;
    fireEvent.scroll(rail);
    await waitFor(() => expect((right as HTMLButtonElement).disabled).toBe(true));
  });

  it('exposes the rail as a labelled region and keeps the arrows as the keyboard path', async () => {
    mocks.post.mockResolvedValue({ data: { data: [product(1)], meta: { source: 'popular' } } });
    render(<BrowsingHistoryRecommendations />);
    const rail = await screen.findByTestId('browsing-history-recommendations-rail');
    expect(rail.getAttribute('role')).toBe('region');
    expect(rail.getAttribute('aria-label')).toMatch(/recommended products/i);
    // Keyboard users scroll with the explicit controls, which are real buttons.
    expect(screen.getByRole('button', { name: /recommendations left/i }).tagName).toBe('BUTTON');
    expect(screen.getByRole('button', { name: /recommendations right/i }).tagName).toBe('BUTTON');
  });
});

describe('BrowsingHistoryRecommendations — signed-in shoppers', () => {
  it('clears the account history through the authenticated endpoint', async () => {
    mocks.authenticated.value = true;
    mocks.post.mockResolvedValue({ data: { data: [product(1)], meta: { source: 'browsing_history', personalized: true, historyCount: 1 } } });
    mocks.delete.mockResolvedValue({ data: { data: { cleared: true } } });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<BrowsingHistoryRecommendations />);
    await screen.findByTestId('rail-card-1');

    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));

    await waitFor(() => expect(mocks.delete).toHaveBeenCalledWith('/storefront/browsing-history'));
    expect(mocks.post).toHaveBeenCalledTimes(2);
  });

  it('has no WCAG A/AA violations in the populated rail', async () => {
    mocks.post.mockResolvedValue({ data: { data: [product(1), product(2)], meta: { source: 'popular' } } });
    const { container } = render(<BrowsingHistoryRecommendations />);
    await screen.findByTestId('rail-card-1');
    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);
  });

  it('has no WCAG A/AA violations in the empty state', async () => {
    mocks.post.mockResolvedValue({ data: { data: [], meta: { source: 'popular' } } });
    const { container } = render(<BrowsingHistoryRecommendations />);
    await screen.findByTestId('browsing-history-recommendations-empty');
    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);
  });

  it('labels account-based recommendations honestly and hides the device prompt', async () => {
    mocks.authenticated.value = true;
    mocks.post.mockResolvedValue({ data: { data: [product(5)], meta: { source: 'browsing_history', personalized: true, historyCount: 3 } } });
    render(<BrowsingHistoryRecommendations />);
    await screen.findByTestId('rail-card-5');

    expect(screen.getByText('Based on products you viewed across your WMPC devices.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Use device history' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Not now' })).toBeNull();
  });
});
