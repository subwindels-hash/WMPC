import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useB2BHome } from '@/components/b2b-home/useB2BHome';
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks }));
vi.mock('@/hooks/useWalletBalance', () => ({ useWalletBalance: () => null }));
beforeEach(() => { mocks.get.mockReset(); });
describe('homepage live feed contract', () => {
  it('requests actual LIVE sessions and separates a successful empty result from failure', async () => {
    mocks.get.mockResolvedValue({ data: { data: [] } });
    const { result } = renderHook(useB2BHome);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mocks.get).toHaveBeenCalledWith('/livestreams', { params: { limit: 8, status: 'LIVE' } });
    expect(result.current.liveError).toBeNull(); expect(result.current.data.streams).toEqual([]);
  });
  it('keeps live failure distinct from product failure and recovers on retry', async () => {
    let failed = true;
    mocks.get.mockImplementation((url: string) => url === '/livestreams' && failed ? Promise.reject(new Error('offline')) : Promise.resolve({ data: { data: [] } }));
    const { result } = renderHook(useB2BHome);
    await waitFor(() => expect(result.current.liveError).toContain('unavailable'));
    expect(result.current.error).toBeNull();
    failed = false; act(() => result.current.retry());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.liveError).toBeNull();
  });
  it('rejects a malformed live-list response without fabricated streams', async () => {
    mocks.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url === '/livestreams' ? {} : [] } }));
    const { result } = renderHook(useB2BHome);
    await waitFor(() => expect(result.current.liveError).toContain('unavailable'));
    expect(result.current.data.streams).toEqual([]);
  });
});
