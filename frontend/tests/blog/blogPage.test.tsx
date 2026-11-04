import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BlogPage from '@/app/blog/page';

vi.mock('@/components/blog/BlogArchive', () => ({
  default: (props: { initialQuery: string; initialCategory: string; initialPage: number; initialError: boolean }) => (
    <div data-testid="initial-blog-state">{JSON.stringify(props)}</div>
  ),
}));

afterEach(() => vi.unstubAllGlobals());

describe('blog page server state', () => {
  it('requests and hydrates the filters in a shared URL', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => url.includes('/blog/categories') ? { data: [] } : { data: [], meta: { pagination: { page: 2, limit: 9, total: 10, totalPages: 2 } } },
    }));
    vi.stubGlobal('fetch', fetchMock);
    render(await BlogPage({ searchParams: Promise.resolve({ q: ' wallet ', category: 'buying-guides', page: '2' }) }));
    const requested = new URL(fetchMock.mock.calls.find(([url]) => url.includes('/blog/posts'))![0]);
    expect(requested.searchParams.get('q')).toBe('wallet');
    expect(requested.searchParams.get('category')).toBe('buying-guides');
    expect(requested.searchParams.get('page')).toBe('2');
    expect(screen.getByTestId('initial-blog-state')).toHaveTextContent('"initialQuery":"wallet"');
    expect(screen.getByTestId('initial-blog-state')).toHaveTextContent('"initialCategory":"buying-guides"');
    expect(screen.getByTestId('initial-blog-state')).toHaveTextContent('"initialPage":2');
  });

  it('does not pass invalid page numbers to the API and exposes fetch failures', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('unavailable'));
    vi.stubGlobal('fetch', fetchMock);
    render(await BlogPage({ searchParams: Promise.resolve({ page: '-4' }) }));
    const requested = new URL(fetchMock.mock.calls.find(([url]) => String(url).includes('/blog/posts'))![0]);
    expect(requested.searchParams.get('page')).toBe('1');
    expect(screen.getByTestId('initial-blog-state')).toHaveTextContent('"initialError":true');
  });
});
