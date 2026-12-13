import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import DisputeHold, { type DisputeInfo } from '@/app/dashboard/admin/licensing/DisputeHold';

const request = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ default: { request } }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const headers = { 'X-Tenant-ID': '3', 'X-Case-Reason': 'Order review' };
const path = '/licensing/admin/licenses/unit';
const props = { headers, path, done: vi.fn(), authorized: true, enabled: true, revoked: false, revision: 7 };
const info: DisputeInfo = { dispute: 'OPEN', disputeId: 57, heldByMe: false, holdState: 'NONE' };

it('limits access actions to enabled staff and an eligible order dispute', () => {
  const { rerender } = render(<DisputeHold {...props} info={info} enabled={false} />);
  expect(screen.getByText(/paused for this tenant/)).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<DisputeHold {...props} info={info} authorized={false} />);
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<DisputeHold {...props} info={{ ...info, holdState: 'HELD' }} />);
  expect(screen.getByText(/Resolve the order dispute/)).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<DisputeHold {...props} info={{ ...info, holdState: 'HELD', dispute: 'RESOLVED', heldByMe: true }} />);
  expect(screen.getByText(/different reviewer/)).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it.each([false, true])(
  'requires a reason and pins the exact dispute, tenant and unit revision (release=%s)',
  async (release) => {
    request.mockResolvedValue({ data: { data: { status: 'SUSPENDED' } } });
    render(<DisputeHold {...props} info={release ? { ...info, dispute: 'CLOSED', holdState: 'HELD' } : info} />);
    fireEvent.click(screen.getByRole('button'));
    const confirm = screen.getByRole('button', { name: /Confirm/ });
    fireEvent.click(confirm);
    expect(request).not.toHaveBeenCalled();
    if (release) expect(screen.getByText(/Other holds, refunds and suspensions/)).toBeVisible();
    fireEvent.change(screen.getByLabelText('Decision reason'), { target: { value: 'CASE-9 review' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(props.done).toHaveBeenCalledOnce());
    const req = request.mock.calls[0][0];
    expect(req.url).toBe(path + '/actions');
    expect(req.headers).toMatchObject({ ...headers, 'If-Match': '"7"' });
    expect(req.data).toEqual({
      action: release ? 'DISPUTE_RELEASE' : 'DISPUTE_HOLD',
      disputeId: 57,
      reason: 'CASE-9 review',
    });
  },
);
