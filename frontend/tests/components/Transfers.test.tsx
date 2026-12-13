import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TransferControl, TransferInbox } from '@/app/library/licenses/Transfers';
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), request: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
const ref = { licenseId: 'unit', revision: 3 };
const item = {
  ...ref,
  offerId: 'offer',
  consumed: 2,
  downloadLimit: 5,
  deliveryEndsAt: null,
  expiresAt: '2027-01-02T10:00:00Z',
  rights: { USE: { mode: 'PERPETUAL', endsAt: null } },
  product: 'Portfolio',
  plan: 'SINGLE_SITE',
  enabled: true,
  terms: 'One production site',
  refundPolicy: 'Standard',
};
beforeEach(() => {
  api.post.mockResolvedValue({ data: { data: { token: 'confirmed' } } });
  api.request.mockResolvedValue({ data: { data: { saved: true } } });
  api.get.mockResolvedValue({ data: { data: { items: [item] } } });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
function fill() {
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'dummy' } });
  fireEvent.click(screen.getByRole('checkbox'));
}
it('requires explicit consent and preserves leading zeros on customer IDs', async () => {
  render(<TransferControl state={{ canOffer: true }} {...ref} refresh={vi.fn()} />);
  fireEvent.click(screen.getByText('Transfer this license'));
  fireEvent.change(screen.getByLabelText('Recipient customer ID'), { target: { value: '000123' } });
  fireEvent.change(screen.getByLabelText('Recipient email'), { target: { value: 'customer@example.test' } });
  const send = screen.getByText('Send transfer invitation');
  fireEvent.click(send);
  expect(api.post).not.toHaveBeenCalled();
  fill();
  fireEvent.click(send);
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { ...ref, action: 'OFFER', email: 'customer@example.test', customerId: '000123', confirm: true },
      }),
    ),
  );
  expect(api.post).toHaveBeenCalledWith(
    '/account-security/step-up',
    expect.objectContaining({ licenseId: 'unit', purpose: 'LICENSE_TRANSFER' }),
  );
});
it('binds acceptance to reviewed consumption and refreshes the library', async () => {
  const changed = vi.fn();
  render(<TransferInbox changed={changed} />);
  fireEvent.click(await screen.findByText(/Portfolio/));
  expect(screen.getByText('3 of 5 downloads remaining')).toBeTruthy();
  expect(screen.getByText('One production site')).toBeTruthy();
  fill();
  fireEvent.click(screen.getByText('Accept transfer'));
  await waitFor(() => expect(changed).toHaveBeenCalled());
  expect(api.request).toHaveBeenCalledWith(
    expect.objectContaining({
      headers: expect.objectContaining({ 'X-Step-Up-Token': 'confirmed' }),
      data: { ...ref, action: 'ACCEPT', offerId: 'offer', consumed: 2, confirm: true },
    }),
  );
});
it('keeps decline available without an acceptance grant while paused', async () => {
  api.get.mockResolvedValue({ data: { data: { items: [{ ...item, enabled: false }] } } });
  render(<TransferInbox changed={vi.fn()} />);
  fireEvent.click(await screen.findByText(/Portfolio/));
  expect(screen.queryByText('Accept transfer')).toBeNull();
  fireEvent.click(screen.getByText('Decline transfer'));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({ data: { ...ref, action: 'DECLINE', offerId: 'offer' } }),
    ),
  );
  expect(api.post).not.toHaveBeenCalled();
});
it('cancels only the displayed invitation', async () => {
  render(<TransferControl {...ref} refresh={vi.fn()} state={{ offerId: 'offer', expiresAt: item.expiresAt }} />);
  fireEvent.click(screen.getByText('Cancel transfer'));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({ data: { ...ref, action: 'CANCEL', offerId: 'offer' } }),
    ),
  );
  expect(api.post).not.toHaveBeenCalled();
});
