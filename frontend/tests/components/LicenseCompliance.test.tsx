import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import UsageReview, { type UsageCase } from '@/components/licensing/UsageReview';
const api = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const base: UsageCase = {
  version: 1,
  status: 'NONE',
  limit: 1,
  licenseRevision: 4,
  actions: ['DECLARE'],
  items: [],
  policy: {
    terms: 'Original license',
    originalLimit: 1,
    planRevision: 2,
    allowed: ['PRODUCTION'],
    acceptedDigest: 'a'.repeat(64),
  },
};
const finding: UsageCase = {
  ...base,
  status: 'FINDING',
  version: 3,
  actions: ['DECLARE', 'APPEAL'],
  items: [
    {
      sequence: 2,
      action: 'FINDING',
      createdAt: '2026-01-01T00:00:00Z',
      expiresAt: null,
      snapshot: {
        usage: { installations: 2, environments: ['STAGING'] },
        issues: ['LIMIT', 'ENVIRONMENT'],
        limit: 1,
        allowed: ['PRODUCTION'],
        licenseRevision: 4,
      },
    },
  ],
};
const headers = { 'X-Tenant-ID': '4', 'X-Case-Reason': 'Review 22' };
function setup(data: UsageCase, staff = false) {
  const refresh = vi.fn();
  api.request.mockResolvedValue({ data: { data: { eventId: 'record' } } });
  render(
    <UsageReview
      path={staff ? '/licensing/admin/licenses/unit' : '/licensing/me/licenses/unit'}
      data={data}
      refresh={refresh}
      headers={staff ? headers : undefined}
    />,
  );
  return refresh;
}
it('requires confirmation and sends only declared usage, checkout identity and revisions', async () => {
  const refresh = setup(base);
  expect(screen.getByText('Original license')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Number of installations'), { target: { value: '1' } });
  fireEvent.click(screen.getByLabelText('Production'));
  fireEvent.click(screen.getByText('Submit declaration'));
  expect(api.request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText(/confirm this declaration/));
  fireEvent.click(screen.getByText('Submit declaration'));
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(api.request.mock.calls[0][0]).toMatchObject({
    url: '/licensing/me/licenses/unit/compliance',
    headers: { 'If-Match': '"1"' },
    data: {
      action: 'DECLARE',
      confirm: true,
      acceptedDigest: base.policy.acceptedDigest,
      licenseRevision: 4,
      usage: { installations: 1, environments: ['PRODUCTION'] },
    },
  });
});
it('explains the mismatch and permits appeal without replacing usage', async () => {
  const refresh = setup(finding);
  expect(screen.getByText(/Remove excess/)).toBeVisible();
  expect(screen.getAllByText(/Outside the purchased environments: Staging/)[0]).toBeVisible();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'PURCHASE_RECORD' } });
  fireEvent.click(screen.getByText('Submit appeal'));
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(api.request.mock.calls[0][0].data).toEqual({ action: 'APPEAL', grounds: 'PURCHASE_RECORD' });
});
it('gives no decision controls to the first reviewer during appeal', () => {
  setup({ ...finding, status: 'APPEAL', actions: [] }, true);
  expect(screen.getByText(/different authorized reviewer/)).toBeVisible();
  expect(screen.queryByRole('combobox')).toBeNull();
});
it('records a bounded exception with the staff case scope and no entitlement action', async () => {
  const refresh = setup({ ...finding, actions: ['FINDING', 'EXCEPTION'], status: 'DECLARE' }, true);
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'EXCEPTION' } });
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '7' } });
  fireEvent.change(screen.getByLabelText(/Internal reason/), { target: { value: 'Migration' } });
  fireEvent.click(screen.getByText('Record decision'));
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(api.request.mock.calls[0][0]).toMatchObject({
    url: '/licensing/admin/licenses/unit/compliance',
    headers: { ...headers, 'If-Match': '"3"' },
    data: { action: 'EXCEPTION', days: 7, reason: 'Migration' },
  });
});
it('requires review of the original agreement and binds the decision to its hash', async () => {
  const agreement = { format: 'TEXT_V1' as const, locale: 'en' as const, sha256: 'b'.repeat(64), text: 'Original terms' };
  const refresh = setup({ ...finding, status: 'APPEAL', actions: ['OVERTURN', 'UPHOLD'], agreement }, true);
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'OVERTURN' } });
  fireEvent.change(screen.getByLabelText(/Internal reason/), { target: { value: 'Case 21' } });
  fireEvent.click(screen.getByText('Record decision'));
  expect(api.request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Original agreement · English'));
  expect(screen.getByText('Original terms')).toBeVisible();
  fireEvent.click(screen.getByLabelText(/reviewed the archived agreement/));
  fireEvent.click(screen.getByText('Record decision'));
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(api.request.mock.calls[0][0].data).toEqual({ action: 'OVERTURN', reason: 'Case 21', agreementSha256: agreement.sha256 });
});
