import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SearchableCascadingLocationSelector from '@/components/location/SearchableCascadingLocationSelector';

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));

beforeEach(() => api.get.mockReset());

describe('SearchableCascadingLocationSelector', () => {
  it('loads country, state and city data through the shared API client and emits the selection', async () => {
    api.get.mockImplementation((path: string) => {
      if (path === '/locations/countries') return Promise.resolve({ data: { data: [{ id: 1, name: 'Nigeria' }] } });
      if (path === '/locations/countries/1/states') return Promise.resolve({ data: { data: [{ id: 2, name: 'FCT' }] } });
      if (path === '/locations/states/2/cities') return Promise.resolve({ data: { data: [{ id: 3, name: 'Abuja' }] } });
      return Promise.resolve({ data: { data: [] } });
    });
    const onChange = vi.fn();
    render(<SearchableCascadingLocationSelector mode="shipping" worldwide={false} onChange={onChange} />);

    fireEvent.change(await screen.findByRole('combobox', { name: 'Select Country' }), { target: { value: '1' } });
    const stateSelect = await screen.findByRole('combobox', { name: 'Select State' });
    fireEvent.change(stateSelect, { target: { value: '2' } });
    const citySelect = await screen.findByRole('combobox', { name: 'Select City' });
    fireEvent.change(citySelect, { target: { value: '3' } });

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/locations/states/2/cities', expect.objectContaining({ signal: expect.any(Object) })));
    expect(api.get.mock.calls.map(([path]) => path)).toEqual([
      '/locations/countries',
      '/locations/countries/1/states',
      '/locations/states/2/cities',
    ]);
    expect(onChange).toHaveBeenLastCalledWith(
      { country: { id: 1, name: 'Nigeria' }, state: { id: 2, name: 'FCT' }, city: { id: 3, name: 'Abuja' } },
      false,
      'INCLUDE',
    );
  });

  it('shows a recoverable load error and retries the failed request', async () => {
    api.get.mockRejectedValueOnce(new Error('network unavailable'))
      .mockResolvedValueOnce({ data: { data: [{ id: 1, name: 'Nigeria' }] } });
    render(<SearchableCascadingLocationSelector mode="display" worldwide={false} onChange={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('network unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('option', { name: 'Nigeria' })).toBeInTheDocument();
  });
});
