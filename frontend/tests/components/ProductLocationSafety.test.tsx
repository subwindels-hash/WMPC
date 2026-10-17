import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdvancedLocationSelector from '@/components/location/AdvancedLocationSelector';

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
beforeEach(() => {
  api.get.mockReset(); api.put.mockReset();
  api.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url === '/locations/countries' ? [{ id: 900, name: 'Test country' }] : url.includes('/countries/900/') ? [{ id: 31, name: 'Test region' }] : url.includes('/states/31/') ? [{ id: 41, name: 'Test city' }] : [] } }));
});

describe('safe location management using unchanged contracts', () => {
  it('loads flat hierarchy endpoints, maps real IDs and writes the existing PUT shape', async () => {
    api.put.mockResolvedValue({ data: { data: { count: 1 } } }); const onSave = vi.fn();
    render(<AdvancedLocationSelector productId={9} mode="display" onSave={onSave} />);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Worldwide' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Country' }), { target: { value: '900' } });
    await screen.findByRole('option', { name: 'Test region' });
    fireEvent.change(screen.getByRole('combobox', { name: 'State / Region' }), { target: { value: '31' } });
    await screen.findByRole('option', { name: 'Test city' });
    fireEvent.change(screen.getByRole('combobox', { name: 'City / LGA' }), { target: { value: '41' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add selected location' }));
    const save = screen.getByRole('button', { name: 'Save display settings' });
    expect(save).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /I confirm replacing/ }));
    fireEvent.click(save);
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(api.put).toHaveBeenCalledWith('/locations/products/9/display', { worldwide: false, rules: [{ countryId: 900, stateId: 31, cityId: 41, ruleType: 'INCLUDE' }] });
  });
  it('does not report rejected settings as saved', async () => {
    const onSave = vi.fn(); api.put.mockRejectedValue(new Error('denied'));
    render(<AdvancedLocationSelector productId={9} mode="display" onSave={onSave} />);
    fireEvent.click(await screen.findByRole('checkbox', { name: /I confirm replacing/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save display settings' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('not confirmed saved');
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByText('Display settings saved.')).not.toBeInTheDocument();
  });
  it('never loads fictional countries after failure and blocks saving until reload', async () => {
    api.get.mockRejectedValue(new Error('offline')); const onSave = vi.fn();
    render(<AdvancedLocationSelector productId={9} mode="display" onSave={onSave} />);
    await screen.findByRole('alert');
    expect(screen.queryByRole('option', { name: 'Nigeria' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save display settings' })).toBeDisabled();
    expect(api.put).not.toHaveBeenCalled(); expect(onSave).not.toHaveBeenCalled();
  });
  it('preserves stored mixed include/exclude rules rather than flattening them', async () => {
    api.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url === '/locations/countries' ? [{ id: 900, name: 'Test country' }] : [{ countryId: 900, ruleType: 'EXCLUDE', stateId: 31 }, { countryId: 901, ruleType: 'INCLUDE' }] } }));
    api.put.mockResolvedValue({ data: { data: { count: 2 } } });
    render(<AdvancedLocationSelector productId={9} mode="display" onSave={vi.fn()} />);
    fireEvent.click(await screen.findByRole('checkbox', { name: /I confirm replacing/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save display settings' }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/locations/products/9/display', { worldwide: false, rules: [{ countryId: 900, stateId: 31, cityId: null, ruleType: 'EXCLUDE' }, { countryId: 901, stateId: null, cityId: null, ruleType: 'INCLUDE' }] }));
  });
  it('blocks shipping replacement instead of overwriting unreadable saved rates', () => {
    render(<AdvancedLocationSelector productId={9} mode="shipping" onSave={vi.fn()} />);
    expect(screen.getByText(/No shipping settings or rates have been changed/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Save/ })).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled(); expect(api.put).not.toHaveBeenCalled();
  });
  it('labels a no-product selection as local and does not issue a product write', async () => {
    const onSave = vi.fn(); render(<AdvancedLocationSelector mode="shipping" onSave={onSave} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Apply location selection' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(api.put).not.toHaveBeenCalled();
    expect(await screen.findByText('Location selection applied to this workflow.')).toBeInTheDocument();
  });
  it('clears a cancelled state-loading flag when the country is cleared', async () => {
    let finish!: (value: unknown) => void;
    api.get.mockImplementation((url: string) => url.includes('/countries/900/states')
      ? new Promise(resolve => { finish = resolve; })
      : Promise.resolve({ data: { data: url === '/locations/countries' ? [{ id: 900, name: 'Test country' }] : [] } }));
    render(<AdvancedLocationSelector mode="display" onSave={vi.fn()} />);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Worldwide' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Country' }), { target: { value: '900' } });
    await screen.findByRole('option', { name: 'Loading states…' });
    const request = api.get.mock.calls.find(call => call[0].endsWith('/900/states'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Country' }), { target: { value: '' } });
    expect(request?.[1].signal.aborted).toBe(true);
    expect(screen.getByRole('option', { name: 'All states' })).toBeInTheDocument();
    finish({ data: { data: [{ id: 31, name: 'Stale region' }] } });
    await waitFor(() => expect(screen.queryByRole('option', { name: 'Stale region' })).not.toBeInTheDocument());
  });
  it('allows a whole-country selection after cancelling a city request', async () => {
    api.get.mockImplementation((url: string) => url.includes('/states/31/cities')
      ? new Promise(() => undefined)
      : Promise.resolve({ data: { data: url === '/locations/countries' ? [{ id: 900, name: 'Test country' }] : url.includes('/countries/900/') ? [{ id: 31, name: 'Test region' }] : [] } }));
    render(<AdvancedLocationSelector mode="display" onSave={vi.fn()} />);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Worldwide' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Country' }), { target: { value: '900' } });
    await screen.findByRole('option', { name: 'Test region' });
    fireEvent.change(screen.getByRole('combobox', { name: 'State / Region' }), { target: { value: '31' } });
    await screen.findByRole('option', { name: 'Loading cities…' });
    const request = api.get.mock.calls.find(call => call[0].endsWith('/31/cities'));
    fireEvent.change(screen.getByRole('combobox', { name: 'State / Region' }), { target: { value: '' } });
    expect(request?.[1].signal.aborted).toBe(true);
    expect(screen.getByRole('option', { name: 'All cities' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add selected location' })).toBeEnabled();
  });

});
