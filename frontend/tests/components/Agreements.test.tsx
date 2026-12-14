import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Agreements from '@/components/licensing/Agreements';
const api = vi.hoisted(() => ({ get: vi.fn(), request: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const terms = {
  name: 'Studio',
  type: 'ENTERPRISE',
  terms: 'Contract',
  refundPolicy: 'Policy',
  use: { mode: 'PERPETUAL' },
  support: { mode: 'NONE' },
  updates: { mode: 'NONE' },
  activation: { environments: ['STAGING'], limit: 5 },
  price: { amount: '37.50', currency: 'NGN' },
};
const documentText = 'Example Company · NGN 37.50 before tax, 12 seats';
const offerSha256 = 'b'.repeat(64);
function show(state: string, vendor = false, legacy = false) {
  const data = {
    organization: 'Example Company',
    sellerId: 3,
    product: 'Suite',
    channel: 'channel',
    available: [{ revisionId: 11, revision: 2, terms }],
    items: [
      { state, terms, document: legacy ? undefined : { format: 'TEXT_V1', locale: 'en', text: documentText, sha256: offerSha256 }, revision: 2, seats: 12, agreementId: 'abc', digest: 'pinned', expiresAt: '2027-01-02T10:00:00Z' },
    ],
  };
  api.get.mockResolvedValue({ data: { data } });
  api.request.mockResolvedValue({ data: { data: { agreementId: 'abc' } } });
  render(<Agreements productId={vendor ? 42 : undefined} />);
}
it('requires confirmation and responds with the reviewed digest, never a price or payment', async () => {
  show('OFFERED');
  fireEvent.click(await screen.findByText('Accept quote'));
  fireEvent.click(screen.getByText('Cancel'));
  expect(api.request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Accept quote'));
  expect(screen.getByText(documentText)).toBeVisible();
  fireEvent.click(screen.getByText('Confirm accept'));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/licensing/me/agreements',
        data: { action: 'ACCEPT', agreementId: 'abc', digest: 'pinned', offerSha256 },
      }),
    ),
  );
});
it('keeps expired quotes visible without response controls', async () => {
  show('EXPIRED');
  await screen.findByText('Expired');
  expect(screen.queryByText('Accept quote')).toBeNull();
  expect(screen.queryByText('Decline quote')).toBeNull();
});
it('sends an organization-bound seller quote with separate seat and deadline values', async () => {
  show('OFFERED', true);
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: '11' } });
  fireEvent.change(screen.getByLabelText('Team seats'), { target: { value: '20' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByText('Send quote'));
  await waitFor(() =>
    expect(api.request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/licensing/vendor/products/42/agreements',
        data: { action: 'OFFER', channel: 'channel', revisionId: 11, seats: 20, validDays: 7, amount: '37.50' },
      }),
    ),
  );
  expect(screen.queryByText('Accept quote')).toBeNull();
});
it('reviews tax and binds the authorized wallet debit to the preview without trusting a client price', async () => {
  const data = {
    organization: 'Studio Ltd',
    sellerId: 3,
    product: 'Suite',
    items: [
      {
        state: 'ACCEPTED',
        terms,
        revision: 2,
        seats: 12,
        agreementId: 'abc',
        digest: 'pinned',
        canCheckout: true,
        expiresAt: commonExpiry,
      },
    ],
  };
  api.get.mockResolvedValue({ data: { data } });
  api.request
    .mockResolvedValueOnce({
      data: {
        data: {
          amount: '37.50',
          tax: '2.81',
          total: '40.31',
          version: '1.0.0',
          currency: 'NGN',
          checkoutDigest: 'reviewed',
          expiresAt: commonExpiry,
        },
      },
    })
    .mockResolvedValueOnce({ data: { data: { orderId: 1 } } });
  const refresh = vi.fn();
  render(<Agreements onPurchase={refresh} />);
  fireEvent.click(await screen.findByText('Review wallet total'));
  const pay = await screen.findByText('Pay NGN 40.31 from wallet');
  expect(screen.getByText('NGN 2.81')).toBeTruthy();
  fireEvent.click(pay);
  expect(api.request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(pay);
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  expect(api.request).toHaveBeenLastCalledWith(
    expect.objectContaining({
      data: {
        action: 'PAY_WALLET',
        digest: 'pinned',
        agreementId: 'abc',
        checkoutDigest: 'reviewed',
        expiresAt: commonExpiry,
        confirm: true,
      },
    }),
  );
});
const commonExpiry = '2027-01-02T10:00:00Z';

it('keeps an archived copy downloadable after acceptance', async () => {
  show('ACCEPTED');
  fireEvent.click(await screen.findByText('Accepted enterprise agreement · English'));
  const download = screen.getByRole('link', { name: /Download agreement/ });
  expect(decodeURIComponent(download.getAttribute('href')!.split(',')[1])).toBe(documentText);
  expect(screen.queryByText('Accept quote')).toBeNull();
});
it('does not let a missing historical archive imply fresh assent', async () => {
  show('OFFERED', false, true);
  expect(await screen.findByText(/Request a new quote/)).toBeVisible();
  expect(screen.queryByText('Accept quote')).toBeNull();
  expect(screen.getByText('Decline quote')).toBeVisible();
});
