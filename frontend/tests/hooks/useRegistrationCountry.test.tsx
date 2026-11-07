import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import useRegistrationCountry from '@/hooks/useRegistrationCountry';

function response(country: unknown): Response {
  return { ok: true, json: async () => ({ country }) } as Response;
}

describe('registration country detection', () => {
  it('prefers a supported trusted geo country over the browser suggestion', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response('ng'));
    const { result } = renderHook(() => useRegistrationCountry());
    expect(result.current.countryCode).toBe('US');
    await waitFor(() => expect(result.current.countryCode).toBe('NG'));
  });

  it('does not overwrite a manual selection when geo detection returns late', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
    let resolve!: (value: Response) => void;
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise((r) => { resolve = r; }));
    const { result } = renderHook(() => useRegistrationCountry());
    act(() => result.current.chooseCountry('GH'));
    await act(async () => { resolve(response('NG')); });
    expect(result.current.countryCode).toBe('GH');
  });

  it('keeps the browser suggestion when geo is unsupported or unavailable', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response('HK'));
    const { result } = renderHook(() => useRegistrationCountry());
    await act(async () => {});
    expect(result.current.countryCode).toBe('GB');
  });

  it('leaves the choice empty if neither signal identifies a supported country', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-HK']);
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useRegistrationCountry());
    await act(async () => {});
    expect(result.current.countryCode).toBe('');
  });
});
