import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Reports from '@/components/licensing/Reports';
const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
const report = {
  from: '2026-12-01',
  to: '2026-12-13',
  asOf: '2026-12-13T15:00:00Z',
  balances: new Proxy({}, { get: () => 2 }),
  activity: new Proxy({}, { get: () => 0 }),
  revenue: [],
};
const insights = {
  daily: [
    {
      day: '2026-12-12',
      observedAt: '2026-12-12T08:05:00Z',
      units: 7,
      holders: 6,
      usable: 5,
      active: 3,
      reporting: 2,
      release: '1.1.1',
      adopted: null,
    },
  ],
  support: null,
  cohorts: [
    { month: '2026-12', deadlines: 9, units: 8, buyers: 6, renewed: 5, cancelled: 2, lapsed: 1, unresolved: 1 },
  ],
  sales: [{ kind: 'BASE', currency: 'NGN', orders: 2, gross: '100.00', refunded: '49.00', net: '51.00' }],
  reconciliation: [
    { currency: 'NGN', orders: 2, matched: 1, matchedPayout: '48.00', pending: 0, refunded: 1, missing: 0, review: 0 },
  ],
  unallocated: 3,
};
it('shows observations separately from current counts and does not coerce withheld values to zero', async () => {
  api.get.mockResolvedValue({ data: { data: { ...report, insights } } });
  render(<Reports productId={6} />);
  expect(await screen.findByText('2026-12-12 08:05')).toBeVisible();
  expect(api.get.mock.calls[0][0]).toMatch(/vendor\/reports.*productId=6/);
  expect(screen.getByText('—')).toBeVisible();
  expect(screen.getByText('51.00')).toBeVisible();
  expect(screen.getByText('48.00')).toBeVisible();
  expect(screen.queryByText('Export JSON')).toBeNull();
  expect(screen.getByText(/Unallocated orders: 3/)).toBeVisible();
  expect(screen.getByText(/Requires tickets/)).toBeVisible();
  expect(screen.getByText('2026-12')).toBeVisible();
});
it('requests a product explicitly for staff and keeps the case headers', async () => {
  const headers = { 'X-Tenant-ID': '5', 'X-Case-Reason': 'Payment case' };
  api.get.mockResolvedValueOnce({ data: { data: { ...report, insights: null } } }).mockResolvedValueOnce({
    data: {
      data: {
        ...report,
        insights: { ...insights, support: { answered: 4, tickets: 6, resolved: 3, averageHours: 0 } },
      },
    },
  });
  render(<Reports headers={headers} />);
  await screen.findByText('No paid changes in this period.');
  expect(screen.queryByText('Daily observations')).toBeNull();
  fireEvent.change(screen.getByLabelText('Product ID'), { target: { value: '8' } });
  fireEvent.click(screen.getByText('Run report'));
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith(
      expect.stringMatching(/admin\/reports.*productId=8/),
      expect.objectContaining({ headers }),
    ),
  );
  expect(await screen.findByText(/reply: 0 hours/)).toBeVisible();
});
it('downloads original JSON bytes with applied filters, not unsubmitted edits', async () => {
  const exportId = '12345678-1234-1234-1234-123456789abc';
  const data = new TextEncoder().encode(
    JSON.stringify({ schema: 'license-report.v1', exportId, data: { insights } }),
  ).buffer;
  const createObjectURL = vi.fn(() => 'blob:report');
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = vi.fn();
    },
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  api.get
    .mockResolvedValueOnce({ data: { data: { ...report, insights, canExport: true } } })
    .mockResolvedValueOnce({ data });
  render(<Reports productId={5} />);
  const button = await screen.findByText('Export JSON');
  const applied = api.get.mock.calls[0][0];
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2025-01-01' } });
  fireEvent.click(button);
  await screen.findByText(/Download requested/);
  expect(api.get).toHaveBeenLastCalledWith(
    applied + '&format=json',
    expect.objectContaining({ responseType: 'arraybuffer' }),
  );
  expect(createObjectURL).toHaveBeenCalledWith(
    expect.objectContaining({ size: data.byteLength, type: 'application/json' }),
  );
  expect(click).toHaveBeenCalledOnce();
});
it('does not download a failed request and clears results on staff tenant change', async () => {
  const headers = { 'X-Tenant-ID': '5', 'X-Case-Reason': 'Review 3' };
  api.get
    .mockResolvedValueOnce({ data: { data: { ...report, insights, canExport: true } } })
    .mockRejectedValueOnce(Error('revoked'))
    .mockReturnValueOnce(new Promise(() => {}));
  const { rerender } = render(<Reports headers={headers} />);
  fireEvent.click(await screen.findByText('Export JSON'));
  await screen.findByText(/Export failed/);
  expect(api.get.mock.calls[1][1].headers).toEqual(headers);
  rerender(<Reports headers={{ ...headers, 'X-Tenant-ID': '6' }} />);
  expect(screen.queryByText('Export JSON')).toBeNull();
  expect(screen.queryByText('48.00')).toBeNull();
});
