import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  searchParams: 'q=black%20leather%20office%20chair&mode=voice&voice=1&minPrice=5000&maxPrice=150000&categoryId=12&sort=price_asc&limit=20&entityType=product&city=Kano',
  push: vi.fn(),
  replace: vi.fn(),
  voiceProps: null as null | Record<string, unknown>,
  getSearchCapabilities: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/search',
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(mocks.searchParams),
}));
vi.mock('@/lib/searchCapabilities', () => ({
  getSearchCapabilities: mocks.getSearchCapabilities,
  modeCapability: (capabilities: { modes?: Array<{ id: string }> } | null, id: string) =>
    capabilities?.modes?.find((mode) => mode.id === id) ?? null,
}));
vi.mock('@/components/search/modes/TextSearchMode', () => ({ default: () => null, rememberSearch: vi.fn() }));
vi.mock('@/components/search/modes/VoiceSearchMode', () => ({
  default: (props: Record<string, unknown>) => {
    mocks.voiceProps = props;
    return null;
  },
}));
vi.mock('@/components/search/modes/ImageSearchMode', () => ({ default: () => null }));
vi.mock('@/components/search/modes/BarcodeSearchMode', () => ({ default: () => null }));
vi.mock('@/components/search/PlatformAssistantPanel', () => ({ default: () => null }));

import SearchModes from '@/components/search/SearchModes';

beforeEach(() => {
  mocks.searchParams = 'q=black%20leather%20office%20chair&mode=voice&voice=1&minPrice=5000&maxPrice=150000&categoryId=12&sort=price_asc&limit=20&entityType=product&city=Kano';
  mocks.voiceProps = null;
  mocks.getSearchCapabilities.mockReset().mockResolvedValue({ modes: [] });
});

describe('voice deep-link entry', () => {
  it('opens Voice mode, auto-searches the recognized query, and preserves valid search filters', async () => {
    render(<SearchModes />);

    await waitFor(() => expect(mocks.voiceProps).not.toBeNull());
    expect(screen.getByRole('tab', { name: /Voice/ })).toHaveAttribute('aria-selected', 'true');
    expect(mocks.voiceProps).toMatchObject({
      initialQuery: 'black leather office chair',
      initialFilters: {
        categoryId: 12,
        minPrice: 5000,
        maxPrice: 150000,
        entityType: 'product',
        sort: 'price_asc',
        limit: 20,
        city: 'Kano',
      },
      active: true,
      autoSearchInitial: true,
    });
  });

  it('does not forward malformed or unsupported query filters to the voice API', async () => {
    mocks.searchParams = 'q=chair&mode=voice&voice=1&minPrice=-1&maxPrice=oops&categoryId=2.5&limit=500&entityType=admin&sort=unknown&city=' + 'x'.repeat(101);
    render(<SearchModes />);

    await waitFor(() => expect(mocks.voiceProps).not.toBeNull());
    expect(mocks.voiceProps).toMatchObject({
      initialQuery: 'chair',
      initialFilters: {},
      autoSearchInitial: true,
    });
  });
});
