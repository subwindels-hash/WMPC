import { useEffect, useReducer } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: (url: string) => { nav.push(url); apply(url); },
    replace: (url: string) => { nav.replace(url); apply(url); },
    refresh: () => undefined,
    back: () => undefined,
  }),
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

function apply(url: string) {
  nav.search = url.includes('?') ? url.slice(url.indexOf('?') + 1) : '';
  for (const listener of nav.listeners) listener();
}

const apiPost = vi.hoisted(() => vi.fn());

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({
      data: {
        data: {
          products: [], services: [], vendors: [],
          meta: { products: { page: 1, total: 0, totalPages: 1 }, services: { page: 1, total: 0, totalPages: 1 }, total: 0 },
        },
      },
    }),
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
  getSearchCapabilities: vi.fn().mockResolvedValue({
    modes: [
      { id: 'text', available: true }, { id: 'voice', available: false }, { id: 'image', available: false },
      { id: 'barcode', available: false }, { id: 'ai', available: true },
    ],
    index: { indexingDelaySeconds: 30 },
    relevance: null,
  }),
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

  it('survives a degraded assistant payload instead of blanking the search page', async () => {
    // The panel renders inside the search page; a partial response used to throw
    // during render and take the whole /search tree down with it.
    apiPost.mockResolvedValueOnce({ data: { data: { answer: 'Partial answer.' } } });
    renderSearch('ai=1&q=laptops');
    await waitFor(() => expect(screen.getByText('Partial answer.')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Search all WMPC' })).toBeInTheDocument();
  });

  it('honours the ?ai=1 links used across the site and runs the question', async () => {
    renderSearch('ai=1&q=christmas%20gift%20ideas');
    await waitFor(() => expect(assistantPanel()).toBeInTheDocument());
    await waitFor(() => expect(apiPost).toHaveBeenCalled());
    expect(JSON.stringify(apiPost.mock.calls[0][1])).toContain('christmas gift ideas');
  });
});
