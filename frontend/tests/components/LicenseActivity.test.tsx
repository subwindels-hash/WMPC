import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ActivityReview, { type ActivityCase } from '@/components/licensing/ActivityReview';
const api = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const headers = { 'X-Tenant-ID': '3', 'X-Case-Reason': 'Review 84' };
const snapshot: ActivityCase['items'][number]['snapshot'] = {
  signals: ['VELOCITY'],
  capacity: 1,
  active: 1,
  distinct: 4,
  opens: 4,
  resets: 0,
  version: 1,
  since: '2026-01-01T01:00:00Z',
};
const data: ActivityCase = {
  items: [],
  version: 1,
  actions: ['DISMISS', 'ESCALATE'],
  preview: { digest: 'a'.repeat(64), snapshot },
};
const escalated: ActivityCase = {
  items: [
    {
      snapshot,
      at: '2026-01-02T01:00:00Z',
      observedAt: '2026-01-02T01:00:00Z',
      action: 'ESCALATE',
      reason: 'UNEXPLAINED',
    },
  ],
  version: 2,
  actions: ['APPEAL'],
  preview: null,
};
function setup(value: ActivityCase, staff = true) {
  const refresh = vi.fn();
  api.request.mockResolvedValue({ data: { data: { eventId: 'saved' } } });
  render(
    <ActivityReview
      path={staff ? '/licensing/admin/licenses/unit' : '/licensing/me/licenses/unit'}
      data={value}
      headers={staff ? headers : undefined}
      refresh={refresh}
    />,
  );
  return refresh;
}
it('discloses migration uncertainty and pins dismissal to the exact preview and case', async () => {
  const refresh = setup(data);
  expect(screen.getByText(/rapid migration/)).toBeVisible();
  expect(screen.getByText('Rapid changes across production sites')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Activity decision'), { target: { value: 'DISMISS' } });
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(api.request).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'MIGRATION' } });
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(api.request.mock.calls[0][0]).toMatchObject({
    data: { action: 'DISMISS', reason: 'MIGRATION', digest: data.preview!.digest },
    headers: { ...headers, 'If-Match': '"1"' },
  });
});
it('offers an owner appeal without exposing staff actions or accepting arbitrary evidence', async () => {
  const refresh = setup(escalated, false);
  expect(screen.queryByLabelText('Activity decision')).toBeNull();
  fireEvent.change(screen.getByLabelText('Owner response'), { target: { value: 'APPEAL' } });
  fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'REINSTALL' } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit appeal' }));
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(api.request.mock.calls[0][0].data).toEqual({ action: 'APPEAL', reason: 'REINSTALL' });
  expect(api.request.mock.calls[0][0].url).toBe('/licensing/me/licenses/unit/activity-review');
});
it('leaves a pending appeal to a different reviewer', () => {
  setup({ ...escalated, items: [{ ...escalated.items[0], action: 'APPEAL', reason: 'MIGRATION' }], actions: [] });
  expect(screen.getByText(/different authorized reviewer/)).toBeVisible();
  expect(screen.queryByRole('combobox')).toBeNull();
});
it('never provides enforcement controls on a clean review', () => {
  setup({ ...data, actions: [], preview: { digest: 'preview', snapshot: { ...snapshot, signals: [] } } });
  expect(screen.getByText('No new activity to review')).toBeVisible();
  expect(screen.getAllByRole('button')).toHaveLength(1);
});
