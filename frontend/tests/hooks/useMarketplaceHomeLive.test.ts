// ============================================================
// useMarketplaceHome — live vendors are never substituted.
//
// A failed /livestreams request used to fill "Live Now" with sample vendors
// whose hotlinked stock thumbnails broke and whose cards linked to no real
// storefront. The hook now reports the section as unavailable instead.
// ============================================================
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ get: vi.fn(), cachedGet: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: { get: mocks.get } }));
vi.mock('@/lib/publicDataCache', () => ({ cachedGet: mocks.cachedGet, PUBLIC_CACHE_TTL_MS: { categories: 1, homepage: 1 } }));
vi.mock('@/hooks/useWalletBalance', () => ({ useWalletBalance: () => null }));
vi.mock('@/hooks/useRealtimeRevision', () => ({ useRealtimeRevision: () => 0 }));

import { useMarketplaceHome } from '@/components/marketplace-home/useMarketplaceHome';

const liveStream = {
  id: 7, title: 'Ankara drop', status: 'LIVE', viewer_count: 3, thumbnail_url: '/uploads/cover.jpg',
  vendor: { id: 2, vendor_profile: { business_name: 'Ada Fashion Hub', logo_url: null } },
};

function respond(livestreams: () => Promise<unknown>) {
  mocks.get.mockImplementation((url: string) => {
    if (url === '/livestreams') return livestreams();
    return Promise.resolve({ data: { data: [] } });
  });
  mocks.cachedGet.mockResolvedValue({ data: { data: null } });
}

beforeEach(() => {
  mocks.get.mockReset();
  mocks.cachedGet.mockReset();
});

describe('useMarketplaceHome — live vendors', () => {
  it('passes real live streams through', async () => {
    respond(() => Promise.resolve({ data: { data: [liveStream] } }));
    const { result } = renderHook(() => useMarketplaceHome());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data.streams).toEqual([liveStream]);
    expect(result.current.data.streamsUnavailable).toBe(false);
  });

  it('reports the section unavailable, without sample vendors, when the request fails', async () => {
    respond(() => Promise.reject(new Error('Network Error')));
    const { result } = renderHook(() => useMarketplaceHome());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data.streams).toEqual([]);
    expect(result.current.data.streamsUnavailable).toBe(true);
  });

  it('treats a malformed payload as unavailable rather than as sample data', async () => {
    respond(() => Promise.resolve({ data: { data: { unexpected: true } } }));
    const { result } = renderHook(() => useMarketplaceHome());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data.streams).toEqual([]);
    expect(result.current.data.streamsUnavailable).toBe(true);
  });
});


describe('useMarketplaceHome — category rail data', () => {
  it('retains all published departments after the client refresh and excludes child categories', async () => {
    respond(() => Promise.resolve({ data: { data: [] } }));
    const departments = Array.from({ length: 31 }, (_, index) => ({
      id: index + 1, name: `Department ${index + 1}`, slug: `department-${index + 1}`, parent_id: null, icon: '🎁',
    }));
    mocks.cachedGet.mockImplementation((url: string) => Promise.resolve({
      data: { data: url === '/products/categories' ? [...departments, { id: 99, name: 'Child', slug: 'child', parent_id: 1 }] : null },
    }));
    const { result } = renderHook(() => useMarketplaceHome());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data.categories).toHaveLength(31);
    expect(result.current.data.categories[30]).toMatchObject({ id: 31, icon: '🎁' });
  });
});
