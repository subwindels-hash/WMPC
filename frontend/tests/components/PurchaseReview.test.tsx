import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import PurchaseReview, { type ReviewInfo } from '@/app/dashboard/admin/licensing/PurchaseReview';
const request = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ default: { request } }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const props = {
  path: '/licensing/admin/licenses/unit',
  headers: { 'X-Case-Reason': 'LIC-CASE001', 'X-Tenant-ID': '1' },
  revision: 4,
  done: vi.fn(),
};
const info: ReviewInfo = {
  status: 'PENDING',
  enabled: true,
  eligible: true,
  openedByMe: false,
  expiresAt: '2030-01-01T00:00:00Z',
  nextReviewAt: null,
};
it('never offers confirmation to the opener, a paused reviewer or an expired case', () => {
  const { rerender } = render(<PurchaseReview {...props} info={{ ...info, openedByMe: true }} />);
  expect(screen.getByText(/different reviewer/)).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
  for (const value of [
    { ...info, enabled: false },
    { ...info, status: 'EXPIRED' as const },
    { ...info, eligible: false },
  ]) {
    rerender(<PurchaseReview {...props} info={value} />);
    expect(screen.queryByText('Confirm purchase')).toBeNull();
  }
  expect(request).not.toHaveBeenCalled();
});
it('requires independent receipt entry and sends the case and exact decision revision', async () => {
  request.mockResolvedValue({ data: { data: { recorded: true } } });
  render(<PurchaseReview {...props} info={info} />);
  fireEvent.click(screen.getByText('Confirm purchase'));
  const receipt = {
    'Order number': 'WMPC-20261101-ABCDEF',
    'Payment date (UTC)': '2026-11-01',
    Currency: 'NGN',
    'Whole order total': '49.00',
  };
  for (const [label, value] of Object.entries(receipt))
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByText('Record confirmation'));
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByText('Record confirmation'));
  await waitFor(() => expect(props.done).toHaveBeenCalledOnce());
  expect(request.mock.calls[0][0]).toMatchObject({
    url: props.path + '/actions',
    headers: { ...props.headers, 'If-Match': '"4"' },
    data: {
      action: 'RECOVERY_CONFIRM',
      reason: 'LIC-CASE001',
      reviewed: true,
      orderNumber: 'WMPC-20261101-ABCDEF',
      paidDate: '2026-11-01',
      currency: 'NGN',
      total: '49.00',
    },
  });
});
