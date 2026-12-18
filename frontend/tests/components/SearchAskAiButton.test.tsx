import { useEffect, useReducer } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Regression: "Ask WMPC AI" on /search (Search WMPC).
 *
 * Three entry points must all land on the SAME working assistant:
 *   • the in-page "Ask WMPC AI" button beside "Search all WMPC",
 *   • a `?mode=ai` link (navbar ✨ / deep link),
 *   • the `?ai=1&q=…` links used across the home pages and mobile navs.
 *
 * They were all broken in different ways: the button and `?mode=ai` selected
 * the WMPC AI tab but never mounted its panel (an empty tab strip), and the
 * `?ai=1` param was not read at all, so those links did nothing.
 */

const nav = vi.hoisted(() => ({
  search: '',
  pathname: '/search',
  listeners: new Set<() => void>(),
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('next/navigation', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useRouter: () => ({
      push: (url: string) => { nav.push(url); apply(url); },
      replace: (url: string) => { nav.replace(url); apply(url); },
      refresh: () => undefined,
      back: () => undefined,
    }),
    usePathname: () => nav.pathname,
    useSearchParams: () => {
      useSyncExternalStore(
        (listener) => { nav.listeners.add(listener); return () => { nav.listeners.delete(listener); }; },
        () => nav.search,
        () => nav.search,
      );
      return new URLSearchParams(nav.search);
    },
  };
});

function apply(url: string) {
  nav.search = url.includes('?') ? url.slice(url.indexOf('?') + 1) : '';
  for (const listener of nav.listeners) listener();
}

const apiGet = vi.hoisted(() => vi.fn());
const apiPost = vi.hoisted(() => vi.fn());
const capabilitiesGet = vi.hoisted(() => vi.fn());

vi.mock('@/lib/api', () => ({
  default: {
    get: apiGet,
    post: apiPost,
  },
  getAccessToken: () => null,
}));

vi.mock('@/lib/publicDataCache', () => ({
  PUBLIC_CACHE_TTL_MS: { categories: 1000 },
  cachedGet: vi.fn().mockResolvedValue({ data: { data: [] } }),
}));

vi.mock('@/hooks/useRealtimeRevision', () => ({ useRealtimeRevision: () => 0 }));

vi.mock('@/lib/searchCapabilities', () => ({
  getSearchCapabilities: capabilitiesGet,
  formatBytes: (bytes?: number) => bytes && bytes > 0 ? `${bytes} bytes` : '',
  modeCapability: (caps: { modes?: Array<{ id: string; available: boolean }> } | null, id: string) =>
    caps?.modes?.find((mode) => mode.id === id) ?? null,
}));

import UnifiedSearchResults from '@/components/search/UnifiedSearchResults';

function Wrapper({ children }: { children: React.ReactNode }) {
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    nav.listeners.add(force as never);
    return () => { nav.listeners.delete(force as never); };
  }, []);
  return <>{children}</>;
}

function renderSearch(search = '') {
  nav.search = search;
  return render(<Wrapper><UnifiedSearchResults /></Wrapper>);
}

const assistantPanel = () => screen.queryByRole('region', { name: 'Platform assistant' });

describe('Ask WMPC AI on the search page', () => {
  beforeEach(() => {
    capabilitiesGet.mockReset().mockResolvedValue({
      modes: [
        { id: 'text', available: true }, { id: 'voice', available: false }, { id: 'image', available: false },
        { id: 'barcode', available: false }, { id: 'ai', available: true },
      ],
      index: { indexingDelaySeconds: 30 },
      relevance: null,
    });
    apiGet.mockReset();
    apiGet.mockResolvedValue({ data: { data: {
      products: [], food: [], services: [], vendors: [],
      meta: {
        products: { page: 1, total: 0, totalPages: 1 },
        food: { page: 1, total: 0, totalPages: 1 },
        services: { page: 1, total: 0, totalPages: 1 },
        total: 0,
      },
    } } });
    apiPost.mockReset();
    apiPost.mockResolvedValue({
      data: {
        data: {
          sessionId: null, messageId: null, answer: 'Here are laptops.', intent: 'PRODUCT_SEARCH', permission: 'READ',
          groups: { products: [], services: [], providers: [], bookings: [], comparison: [] },
          actions: [], requiresConfirmation: false, pendingApproval: false,
          fallbackSearch: { query: 'laptops', url: '/search?q=laptops' },
          grounding: { source: 'catalog', counts: {}, toolCalls: [] },
          runtime: { available: false, provider: 'LOCAL', model: 'qwen' },
        },
      },
    });
  });

  it('opens the assistant panel when the in-page button is clicked', async () => {
    renderSearch('q=laptops');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ask WMPC AI' })).toBeInTheDocument());

    expect(assistantPanel()).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ask WMPC AI' }));

    await waitFor(() => expect(assistantPanel()).toBeInTheDocument());
  });

  it('actually asks the typed question instead of leaving an empty panel', async () => {
    renderSearch('');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ask WMPC AI' })).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText('Search products, services, providers or businesses'), { target: { value: 'noise cancelling headphones' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask WMPC AI' }));

    await waitFor(() => expect(apiPost).toHaveBeenCalled());
    const [path, body] = apiPost.mock.calls[0];
    expect(path).toMatch(/^\/ai\/assistant\/(public\/)?turn$/);
    expect(JSON.stringify(body)).toContain('noise cancelling headphones');
    await waitFor(() => expect(screen.getByText('Here are laptops.')).toBeInTheDocument());
  });

  it('mounts the panel for a ?mode=ai deep link', async () => {
    renderSearch('mode=ai');
    await waitFor(() => expect(assistantPanel()).toBeInTheDocument());
    expect(screen.getByRole('tab', { name: /WMPC AI/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('reports unknown mode availability instead of saying zero of zero are ready', async () => {
    capabilitiesGet.mockResolvedValueOnce({ modes: [], index: { indexingDelaySeconds: 30 }, relevance: null });
    renderSearch('');

    expect(await screen.findByText(/Mode availability could not be verified/)).toBeInTheDocument();
    expect(screen.queryByText(/0 of 0 modes ready/)).not.toBeInTheDocument();
  });

  it('returns to text mode when a deep-link mode is removed from the URL', async () => {
    renderSearch('mode=ai');
    await waitFor(() => expect(screen.getByRole('tab', { name: /WMPC AI/ })).toHaveAttribute('aria-selected', 'true'));

    act(() => apply('/search?q=laptops'));

    await waitFor(() => expect(screen.getByRole('tab', { name: 'Text' })).toHaveAttribute('aria-selected', 'true'));
    expect(screen.getByRole('heading', { name: 'Results for “laptops”' })).toBeInTheDocument();
  });

  it('survives a degraded assistant payload instead of blanking the search page', async () => {
    // The panel renders inside the search page; a partial response used to throw
    // during render and take the whole /search tree down with it.
    apiPost.mockResolvedValueOnce({ data: { data: { answer: 'Partial answer.' } } });
    renderSearch('ai=1&q=laptops');
    await waitFor(() => expect(screen.getByText('Partial answer.')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Search all WMPC' })).toBeInTheDocument();
  });

  it('prefills a voice deep-link query for review without auto-searching when intent is absent', async () => {
    renderSearch('mode=voice&q=laptop%20repair');

    expect(await screen.findByLabelText('Transcript — edit it and search again')).toHaveValue('laptop repair');
    expect(screen.getByRole('tab', { name: /Voice/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Voice results appear above after you confirm the transcript.')).toBeInTheDocument();
    expect(apiGet).not.toHaveBeenCalledWith('/search/unified', expect.objectContaining({ params: expect.objectContaining({ q: 'laptop repair' }) }));
    expect(apiPost).not.toHaveBeenCalledWith('/search/voice', expect.anything());
  });

  it('honours the ?ai=1 links used across the site and runs the question', async () => {
    renderSearch('ai=1&q=christmas%20gift%20ideas');
    await waitFor(() => expect(assistantPanel()).toBeInTheDocument());
    await waitFor(() => expect(apiPost).toHaveBeenCalled());
    expect(JSON.stringify(apiPost.mock.calls[0][1])).toContain('christmas gift ideas');
  });

  it('keeps vendor, catalogue and official-record destinations on safe WMPC routes', async () => {
    apiGet.mockImplementation((url: string) => url === '/search/unified'
      ? Promise.resolve({
        data: {
          data: {
            products: [], food: [], services: [],
            vendors: [{ id: 24, name: 'Kano Textiles', store_url: 'https://evil.example/collect' }],
            catalogueOffers: [{ sourceKey: 'gift:1', title: 'Gift card', currency: 'NGN', denomination: 1000, image: '/gift.png', url: 'https://evil.example/gift' }],
            meta: {
              products: { page: 1, total: 0, totalPages: 1 },
              food: { page: 1, total: 0, totalPages: 1 },
              services: { page: 1, total: 0, totalPages: 1 },
              total: 0,
            },
          },
          meta: { recordMatches: [
            { type: 'STATIC_PAGE', title: 'External result', url: 'https://evil.example/page' },
            { type: 'STATIC_PAGE', title: 'API result', url: '/api/v1/private' },
            { type: 'BLOG_POST', title: 'Safe guide', url: '/blog/shipping-guide' },
          ] },
        },
      })
      : Promise.resolve({ data: { data: [] } }));

    renderSearch();
    const vendorLink = await screen.findByRole('link', { name: /Kano Textiles/ });
    expect(vendorLink).toHaveAttribute('href', '/stores/24');
    expect(screen.getByText('External result')).toBeInTheDocument();
    expect(screen.getByText('API result')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /External result/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /API result/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Safe guide/ })).toHaveAttribute('href', '/blog/shipping-guide');
    expect(screen.queryByRole('region', { name: 'Specialized catalogue results' })).not.toBeInTheDocument();
  });
});
