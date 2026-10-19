import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminCommissionReport from '@/components/commission/AdminCommissionReport';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks }));

const records = [
  {
    id: 1, order_id: 10, order_amount: '20000', commission_rate: '10', commission_amount: '2000',
    status: 'PENDING', created_at: '2026-01-02T00:00:00.000Z',
    vendor: { id: 7, email: 'vee@wmpc.test', vendor_profile: { business_name: 'Vee Stores' } },
    order: { order_number: 'WMPC-0001' },
  },
  {
    id: 2, order_id: 11, order_amount: '10000', commission_rate: '10', commission_amount: '1000',
    status: 'PAID', created_at: '2026-01-03T00:00:00.000Z',
    vendor: { id: 8, email: 'ada@wmpc.test', vendor_profile: null },
    order: { order_number: 'WMPC-0002' },
  },
];

beforeEach(() => {
  mocks.get.mockReset();
  mocks.get.mockResolvedValue({ data: { data: records, meta: { pagination: { total: 2 } } } });
});

describe('AdminCommissionReport', () => {
  it('reads the platform-wide admin records endpoint, not the vendor summary', async () => {
    render(<AdminCommissionReport />);
    expect(await screen.findByText('WMPC-0001')).toBeInTheDocument();
    expect(screen.getByText('Vee Stores')).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith('/commissions/admin/records', expect.anything());
    expect(mocks.get).not.toHaveBeenCalledWith('/commissions/vendor/summary', expect.anything());
  });

  it('refetches with a status filter', async () => {
    render(<AdminCommissionReport />);
    await screen.findByText('WMPC-0001');
    fireEvent.change(screen.getByLabelText(/Status/), { target: { value: 'PAID' } });
    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith(
        '/commissions/admin/records',
        expect.objectContaining({ params: expect.objectContaining({ status: 'PAID' }) }),
      ),
    );
  });

  it('reports load failures instead of showing empty totals as real', async () => {
    mocks.get.mockRejectedValueOnce({ response: { data: { error: { message: 'Forbidden' } } } });
    render(<AdminCommissionReport />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Forbidden');
  });
});
