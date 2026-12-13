import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import TeamSeats from '@/app/library/licenses/TeamSeats';
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), request: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const common = {
  organization: 'Studio',
  product: 'Sketch',
  contract: 'a'.repeat(64),
  revision: 7,
  until: '2027-01-11T12:00:00Z',
};
function show(fields: object) {
  api.get.mockResolvedValue({ data: { data: { team: { ...common, ...fields } } } });
  api.request.mockResolvedValue({ data: { data: { saved: true } } });
  render(<TeamSeats />);
}
it('reserves a named seat with the displayed agreement and revision', async () => {
  show({ role: 'OWNER', capacity: 1, seats: [], eligible: true, candidates: [{ id: 42, name: 'Tomi' }] });
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: '42' } });
  fireEvent.click(screen.getByText('Invite member'));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({ data: { memberId: 42, contract: common.contract, revision: 7, action: 'INVITE' } }),
    ),
  );
});
it('counts unavailable members until the owner confirms release', async () => {
  show({
    role: 'OWNER',
    capacity: 1,
    eligible: true,
    candidates: [],
    seats: [{ inviteId: 'abc', memberId: 42, name: null, until: common.until }],
  });
  fireEvent.click(await screen.findByText('Release seat'));
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(api.request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Confirm release'));
  await waitFor(() => expect(api.request).toHaveBeenCalledTimes(1));
});
it('accepts an invitation without rendering management controls', async () => {
  show({ role: 'INVITED', inviteId: 'abc' });
  fireEvent.click(await screen.findByText('Accept invitation'));
  expect(screen.queryByText('Release seat')).toBeNull();
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ inviteId: 'abc', action: 'ACCEPT' }) }),
    ),
  );
});
it('renders a read-only status view', async () => {
  show({ role: 'READER', installations: 2, limit: 4, status: 'ACTIVE', updates: false, support: true });
  await screen.findByText('2 / 4');
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(api.request).not.toHaveBeenCalled();
});
it('requires an explicit technical grant and clears it on member changes', async () => {
  show({
    role: 'OWNER',
    capacity: 2,
    seats: [],
    eligible: true,
    candidates: [
      { id: 1, name: 'A', canManageTests: true },
      { id: 2, name: 'B', canManageTests: true },
    ],
  });
  const select = await screen.findByRole('combobox');
  fireEvent.change(select, { target: { value: '1' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.change(select, { target: { value: '2' } });
  expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByText('Invite member'));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ memberId: 2, scope: 'TEST_ADMIN' }) }),
    ),
  );
});
it('discloses the technical permission and echoes it on acceptance', async () => {
  show({ role: 'INVITED', inviteId: 'abc', scope: 'TEST_ADMIN' });
  await screen.findByText(/can also disconnect staging/);
  fireEvent.click(screen.getByText('Accept invitation'));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'ACCEPT', scope: 'TEST_ADMIN' }) }),
    ),
  );
});
it('confirms a specific test activation before disconnecting', async () => {
  show({
    role: 'TEST_ADMIN',
    inviteId: 'abc',
    installations: 2,
    limit: 3,
    status: 'ACTIVE',
    support: true,
    updates: true,
    bindings: [{ activationId: '12345678-abcd1234', environment: 'STAGING', openedAt: common.until }],
  });
  await screen.findByText('Staging · abcd1234');
  fireEvent.click(screen.getByText('Disconnect'));
  fireEvent.click(screen.getByText('Cancel'));
  expect(api.request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Disconnect'));
  fireEvent.click(screen.getByText('Confirm disconnect'));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          action: 'DISCONNECT',
          activationId: '12345678-abcd1234',
          confirm: true,
          inviteId: 'abc',
          revision: 7,
          contract: common.contract,
        },
      }),
    ),
  );
});
it('summarizes the organization and disables invitations on a different license at the shared cap', async () => {
  const owner = {
    ...common,
    role: 'OWNER',
    capacity: 3,
    eligible: true,
    candidates: [{ id: 1, name: 'Ada' }],
    unitOrdinal: 1,
    installations: 1,
    installationLimit: 5,
    orgUsed: 1,
    orgLimit: 1,
    seats: [{ inviteId: 'abc', memberId: 42, name: 'Tomi', accepted: false, until: common.until }],
  };
  api.get.mockResolvedValue({
    data: {
      data: {
        team: owner,
        teams: [owner, { ...owner, contract: 'b'.repeat(64), unitOrdinal: 2, installations: 2, seats: [] }],
      },
    },
  });
  render(<TeamSeats />);
  await screen.findByText('Organization inventory');
  expect(screen.getAllByText(/Organization seat limit reached/)).toHaveLength(2);
  expect(screen.queryByText('Invite member')).toBeNull();
  expect(screen.getByText('Open installations').nextSibling?.textContent).toBe('3');
});
it('sends only the selected billing permission', async () => {
  show({
    role: 'OWNER',
    capacity: 1,
    eligible: true,
    candidates: [{ id: 5, name: 'Tomi', canReviewBilling: true, canManageTests: true }],
    seats: [],
  });
  fireEvent.change(await screen.findByLabelText('Organization member'), { target: { value: '5' } });
  fireEvent.change(screen.getByLabelText('Permission'), { target: { value: 'BILLING_REVIEW' } });
  fireEvent.click(screen.getByText('Invite member'));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ scope: 'BILLING_REVIEW', memberId: 5 }) }),
    ),
  );
});
it('keeps the billing review view separate from technical and payment actions', async () => {
  show({
    role: 'BILLING_REVIEW',
    price: { amount: '49.00', currency: 'NGN' },
    purchasedAt: common.until,
    changes: [{ kind: 'ADD_SEATS', count: 2, currency: 'NGN', total: '10.00' }],
  });
  await screen.findByText('NGN 49.00');
  expect(screen.getByText('NGN 10.00')).toBeTruthy();
  expect(screen.queryByText('Installations')).toBeNull();
  expect(screen.getAllByRole('button')).toHaveLength(1);
});
it('offers seat stewardship separately from technical and billing permissions', async () => {
  show({
    role: 'OWNER',
    capacity: 4,
    seats: [],
    eligible: true,
    candidates: [{ id: 8, name: 'Ada', canManageSeats: true }],
  });
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: '8' } });
  expect(screen.queryByText(/Billing reviewer/)).toBeNull();
  fireEvent.change(screen.getByLabelText('Permission'), { target: { value: 'SEAT_STEWARD' } });
  fireEvent.click(screen.getByText('Invite member'));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { action: 'INVITE', contract: common.contract, revision: 7, memberId: 8, scope: 'SEAT_STEWARD' },
      }),
    ),
  );
});
it('describes the limits and explicitly accepts stewardship', async () => {
  show({ role: 'INVITED', scope: 'SEAT_STEWARD', inviteId: 'nomination' });
  expect(await screen.findByText(/Reader seats remain/)).toBeTruthy();
  fireEvent.click(screen.getByText('Accept invitation'));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          action: 'ACCEPT',
          contract: common.contract,
          revision: 7,
          inviteId: 'nomination',
          scope: 'SEAT_STEWARD',
        },
      }),
    ),
  );
});
it('shows total reservations separately from manageable seats and offers status only', async () => {
  show({ role: 'SEAT_STEWARD', capacity: 4, reserved: 2, seats: [], candidates: [{ id: 10, name: 'Emeka' }] });
  expect(await screen.findByText('2 of 4 seats reserved')).toBeTruthy();
  expect(screen.getByText('Manageable status seats (0)')).toBeTruthy();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '10' } });
  expect(screen.queryByLabelText('Permission')).toBeNull();
  fireEvent.click(screen.getByText('Invite member'));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({ data: { action: 'INVITE', contract: common.contract, revision: 7, memberId: 10 } }),
    ),
  );
});
it.each(['OWNER', 'INVITED'])('requires fresh license-specific confirmation for %s handover', async (role) => {
  api.post.mockResolvedValue({ data: { data: { token: 'confirmed' } } });
  const accepting = role === 'INVITED';
  show({
    role,
    licenseId: 'unit',
    ...(accepting
      ? { scope: 'SUCCESSOR', inviteId: 'offer' }
      : { eligible: true, capacity: 4, seats: [], candidates: [{ id: 7, name: 'Ada', canSucceed: true }] }),
  });
  if (!accepting) {
    fireEvent.click(await screen.findByText('Hand over license management'));
    fireEvent.change(screen.getByLabelText('Verified co-owner'), { target: { value: '7' } });
  }
  const submit = await screen.findByText(accepting ? 'Accept handover' : 'Nominate co-owner');
  fireEvent.click(submit);
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'dummy' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(submit);
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-Step-Up-Token': 'confirmed' }),
        data: {
          scope: 'SUCCESSOR',
          confirm: true,
          revision: common.revision,
          contract: common.contract,
          ...(accepting ? { action: 'ACCEPT', inviteId: 'offer' } : { action: 'INVITE', memberId: 7 }),
        },
      }),
    ),
  );
  expect(api.post).toHaveBeenCalledWith(
    '/account-security/step-up',
    expect.objectContaining({ purpose: 'LICENSE_SUCCESSION', licenseId: 'unit' }),
  );
});
