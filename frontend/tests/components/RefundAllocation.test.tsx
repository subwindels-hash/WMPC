import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import RefundAllocation from '@/app/dashboard/admin/licensing/RefundAllocation';

const request = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ default: { request } }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const headers = { 'X-Tenant-ID': '9', 'X-Case-Reason': 'Finance review' };
const path = '/licensing/admin/licenses/unit/payments';
const info = { state: 'PARTIAL_REFUND', revision: 5, orderItemId: 42, unit: 2, enabled: true,
  credits: [{ id: 12, amount: '49.00', currency: 'NGN' }] };

it('does not offer a cancellation when paused or unmatched', () => {
  const props = { headers, path, done: vi.fn() };
  const { rerender } = render(<RefundAllocation {...props} info={{ ...info, enabled: false }} />);
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<RefundAllocation {...props} info={{ ...info, credits: [] }} />);
  expect(screen.queryByRole('button')).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it('requires explicit confirmation and pins the unit and revision without posting any money', async () => {
  const done = vi.fn();
  request.mockResolvedValue({ data: { data: { saved: true } } });
  render(<RefundAllocation headers={headers} path={path} info={info} done={done} />);
  expect(screen.getByText(/Order item #42 · Unit 2/)).toBeVisible();
  const submit = screen.getByRole('button');
  fireEvent.change(screen.getByLabelText('Refund credit'), { target: { value: '12' } });
  fireEvent.change(screen.getByLabelText(/Finance case/), { target: { value: 'FIN-9 exact unit' } });
  fireEvent.click(submit);
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(submit);
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  expect(request).toHaveBeenCalledOnce();
  const req = request.mock.calls[0][0];
  expect(req.url).toBe(path);
  expect(req.headers).toMatchObject({ ...headers, 'If-Match': '"5"' });
  expect(req.data).toEqual({ orderItemId: 42, unit: 2, creditId: 12, reason: 'FIN-9 exact unit' });
});
