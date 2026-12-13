import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Webhooks from '@/app/vendor/products/licensing/Webhooks';
const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
const path = '/licensing/vendor/products/18/webhooks';
const approved = {
  url: 'https://receiver.example.org/events',
  receiver: 'approved',
  topics: ['ISSUE', 'REVOKE'],
};
const subscription = {
  id: 'sub',
  state: 'ACTIVE',
  keyVersion: 2,
  publicKey: 'public-key',
  topics: ['ISSUE'],
};
const item = {
  id: 'delivery',
  topic: 'ISSUE',
  state: 'DEAD',
  attempts: 5,
  replays: 0,
  lastStatus: 503,
  createdAt: '2026-12-13T00:00:00Z',
};
function setup(current: typeof subscription | null, items: (typeof item)[] = []) {
  api.get.mockResolvedValue({ data: { data: { approved, subscription: current, items, nextBefore: null } } });
  api.request.mockResolvedValue({ data: { data: { subscriptionId: 'sub' } } });
  render(<Webhooks productId={18} />);
}
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it('requires explicit topics and posts a receiver fingerprint, never the URL', async () => {
  setup(null);
  const send = await screen.findByText('Subscribe and verify');
  expect(send).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Issue' }));
  fireEvent.click(send);
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: path,
        data: { action: 'SUBSCRIBE', topics: ['ISSUE'], receiver: 'approved' },
      }),
    ),
  );
});
it('shows the failure queue and redelivers the selected ID without changing the subscription', async () => {
  setup(subscription, [item]);
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Failure queue only' }));
  await screen.findByText('delivery');
  expect(api.get).toHaveBeenCalledWith(path + '?failed=1', expect.anything());
  fireEvent.click(screen.getByText('Redeliver'));
  expect(api.request).toHaveBeenCalledWith(
    expect.objectContaining({
      data: { action: 'REDELIVER', subscriptionId: 'sub', keyVersion: 2, deliveryId: 'delivery' },
    }),
  );
});
it('requires confirmation before rotating a pinned key', async () => {
  setup(subscription);
  expect(await screen.findByText('public-key')).toBeVisible();
  fireEvent.click(screen.getByText('Rotate key'));
  expect(api.request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Confirm rotation'));
  expect(api.request).toHaveBeenCalledWith(
    expect.objectContaining({ data: { action: 'ROTATE', subscriptionId: 'sub', keyVersion: 2 } }),
  );
});
it('allows only disable when scope is withdrawn', async () => {
  setup({ ...subscription, state: 'BLOCKED', publicKey: '' }, [item]);
  fireEvent.click(await screen.findByText('Disable webhook'));
  expect(screen.queryByText('Redeliver')).not.toBeInTheDocument();
  expect(screen.queryByText('Rotate key')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('Confirm disable'));
  expect(api.request).toHaveBeenCalledWith(
    expect.objectContaining({ data: { action: 'DISABLE', subscriptionId: 'sub', keyVersion: 2 } }),
  );
});
