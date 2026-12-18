import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TextSearchMode from '@/components/search/modes/TextSearchMode';
import type { SearchModeCapability } from '@/lib/searchCapabilities';

// The autocomplete payload comes off the network, so it is read rather than
// cast. A response that omitted `tags` or `vendors` used to throw while
// rendering — from inside the debounced fetch callback, after the render that
// started it — which surfaced as an unhandled exception that failed the whole
// test run instead of showing an empty suggestion list. These tests pin the
// boundary: partial, empty and junk payloads all render.

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks, getAccessToken: () => 'token' }));

const capability: SearchModeCapability = {
  id: 'text',
  label: 'Text search',
  engine: 'postgresql',
  available: true,
  status: 'ready',
  privacy: 'Search terms are only used to return results.',
};

const SUGGESTION = { type: 'product' as const, id: 7, label: 'Ankara Print Dress', price: '48000' };

function mount(autocompletePayload: unknown) {
  mocks.get.mockImplementation((url: string) => {
    if (url === '/search/autocomplete') return Promise.resolve({ data: { data: autocompletePayload } });
    return Promise.resolve({ data: { data: [] } });
  });
  return render(<TextSearchMode capability={capability} relevance={null} query="" onSearch={vi.fn()} />);
}

/** Type a term, let the 220 ms debounce fire, and flush the fetch it starts. */
async function typeAndSettle(term: string) {
  const input = screen.getByLabelText('Search the WMPC marketplace');
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: term } });
  await act(async () => {
    vi.advanceTimersByTime(240);
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });

describe('text-search autocomplete payload handling', () => {
  it('shows suggestions from a payload that omits tags and vendors', async () => {
    mount({ suggestions: [SUGGESTION] });
    await typeAndSettle('ank');
    expect(screen.getByText('Ankara Print Dress')).toBeInTheDocument();
    expect(screen.getByText('Product')).toBeInTheDocument();
  });

  it('shows suggestions from a complete payload', async () => {
    mount({
      suggestions: [SUGGESTION],
      tags: [{ type: 'tag', label: 'ankara fabric' }],
      vendors: [{ type: 'vendor', id: 3, label: 'Lagos Textiles', store_url: '/stores/3' }],
    });
    await typeAndSettle('ank');
    expect(screen.getByText('Ankara Print Dress')).toBeInTheDocument();
    expect(screen.getByText('ankara fabric')).toBeInTheDocument();
    expect(screen.getByText('Lagos Textiles')).toBeInTheDocument();
  });

  it('treats an empty payload as no suggestions rather than an error', async () => {
    mount({});
    await typeAndSettle('ank');
    expect(screen.queryByText('Ankara Print Dress')).not.toBeInTheDocument();
    expect(screen.getByText(/results come from published listings only/)).toBeInTheDocument();
  });

  it.each([
    ['a string', 'nonsense'],
    ['an array', [1, 2, 3]],
    ['null', null],
    ['a number', 42],
    ['partial arrays', { suggestions: [SUGGESTION], tags: null, vendors: undefined }],
  ])('survives %s from the API', async (_label, payload) => {
    mount(payload);
    await typeAndSettle('ank');
    // The panel still renders its hint; nothing threw.
    expect(screen.getByText(/results come from published listings only/)).toBeInTheDocument();
  });

  it('still renders partial arrays that mix present and missing keys', async () => {
    mount({ suggestions: [SUGGESTION], tags: null, vendors: undefined });
    await typeAndSettle('ank');
    expect(screen.getByText('Ankara Print Dress')).toBeInTheDocument();
  });

  it('hides the previous term’s suggestions immediately while the next query is pending', async () => {
    mount({ suggestions: [SUGGESTION] });
    await typeAndSettle('ank');
    expect(screen.getByText('Ankara Print Dress')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search the WMPC marketplace'), { target: { value: 'laptop' } });
    expect(screen.queryByText('Ankara Print Dress')).not.toBeInTheDocument();
  });

  it('ignores a slower response for an older query', async () => {
    let resolveOld!: (value: { data: { data: unknown } }) => void;
    let resolveNew!: (value: { data: { data: unknown } }) => void;
    const oldRequest = new Promise<{ data: { data: unknown } }>((resolve) => { resolveOld = resolve; });
    const newRequest = new Promise<{ data: { data: unknown } }>((resolve) => { resolveNew = resolve; });
    mocks.get.mockImplementation((url: string, config?: { params?: { q?: string } }) => {
      if (url === '/search/autocomplete') return config?.params?.q === 'la' ? oldRequest : newRequest;
      return Promise.resolve({ data: { data: [] } });
    });
    render(<TextSearchMode capability={capability} relevance={null} query="" onSearch={vi.fn()} />);

    await typeAndSettle('la');
    const input = screen.getByLabelText('Search the WMPC marketplace');
    fireEvent.change(input, { target: { value: 'laptop' } });
    await act(async () => {
      vi.advanceTimersByTime(240);
      await Promise.resolve();
    });

    await act(async () => resolveNew({ data: { data: { suggestions: [{ ...SUGGESTION, id: 8, label: 'Laptop sleeve' }] } } }));
    expect(screen.getByText('Laptop sleeve')).toBeInTheDocument();
    await act(async () => resolveOld({ data: { data: { suggestions: [{ ...SUGGESTION, id: 9, label: 'Ladder' }] } } }));
    expect(screen.getByText('Laptop sleeve')).toBeInTheDocument();
    expect(screen.queryByText('Ladder')).not.toBeInTheDocument();
  });

  it('uses an internal fallback when a vendor suggestion contains an external store URL', async () => {
    mount({
      suggestions: [],
      tags: [],
      vendors: [{ type: 'vendor', id: 13, label: 'Kano Textiles', store_url: 'https://evil.example/redirect' }],
    });
    await typeAndSettle('kano');
    expect(screen.getByRole('link', { name: /Kano Textiles/ })).toHaveAttribute('href', '/stores/13');
  });

  it('does not fetch suggestions for a term shorter than two characters', async () => {
    mount({ suggestions: [SUGGESTION] });
    await typeAndSettle('a');
    expect(mocks.get).not.toHaveBeenCalledWith('/search/autocomplete', expect.anything());
  });
});
