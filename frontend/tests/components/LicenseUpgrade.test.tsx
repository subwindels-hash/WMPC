import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Renewals from '@/app/library/licenses/Renewals';
import Plans from '@/app/vendor/products/licensing/Plans';
// jsdom does not implement the native dialog methods.
HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function () {
  this.open = false;
};
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), request: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const quote = {
  quoteId: 'a'.repeat(64),
  expiresAt: '2030-01-01T00:00:00Z',
  termsDigest: 'b'.repeat(64),
  currency: 'NGN',
  total: '32.00',
  tax: '1.50',
  inclusive: false,
  terms: 'Original terms',
  refundPolicy: 'Marketplace',
  preview: { before: 3, after: 7 },
  offer: {
    kind: 'UPGRADE',
    amount: '30.50',
    source: 'Basic',
    target: 'Studio',
    count: 4,
    targetPrice: '79.50',
    sourcePrice: '49.00',
    coverage: [{ kind: 'UPDATE', before: 'NONE', after: 'PERPETUAL' }],
  },
};
it('discloses the original credit, tax and remaining rights and sends only accepted quote identifiers', async () => {
  api.get.mockResolvedValue({ data: { data: { items: [], offers: [quote] } } });
  api.request.mockResolvedValue({ data: { data: { ...quote, applied: quote.preview, orderId: 9 } } });
  const refresh = vi.fn();
  render(<Renewals licenseId="unit" refresh={refresh} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Review Upgrade: Basic → Studio' }));
  expect(screen.getByText(/79.50 − NGN 49.00 credit = NGN 30.50/)).toBeVisible();
  expect(screen.getByText('Updates: Not included → Perpetual')).toBeVisible();
  expect(screen.getByText('Tax: NGN 1.50')).toBeVisible();
  const pay = screen.getByRole('button', { name: 'Pay NGN 32.00 from wallet' });
  expect(pay).toBeDisabled();
  expect(api.request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(pay);
  fireEvent.click(pay);
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(api.request).toHaveBeenCalledOnce();
  expect(api.request.mock.calls[0][0].data).toEqual({
    quoteId: quote.quoteId,
    acceptedTermsDigest: quote.termsDigest,
    kind: 'UPGRADE',
    expiresAt: quote.expiresAt,
  });
});
it('does not preselect a seller upgrade path or show it outside rollout', async () => {
  api.get.mockResolvedValue({
    data: {
      data: {
        items: [],
        upgradeSources: [{ planId: 'first', licenseRevisionId: 8, revision: 2, name: 'Basic', amount: '49.00' }],
      },
    },
  });
  const product = {
    productId: 1,
    name: 'Tools',
    price: '49.00',
    currency: 'NGN',
    packages: true,
    managed: true,
    upgrades: true,
  };
  const props = { product, refresh: vi.fn(), can: () => true };
  const { rerender } = render(<Plans {...props} />);
  await screen.findByText(/Create a paid plan/);
  fireEvent.click(screen.getByRole('button', { name: /create plan|new plan|create license plan/i }));
  expect(screen.getByLabelText(/Offer an upgrade from/)).toHaveValue('');
  expect(screen.getByRole('option', { name: /Basic v2/ })).toHaveValue('8');
  rerender(<Plans {...props} product={{ ...product, upgrades: false }} />);
  expect(screen.queryByLabelText(/Offer an upgrade from/)).toBeNull();
});

const schedule = { consent: { ...quote, anchorDay: 31 }, due: '2030-01-28T00:00:00Z', end: '2030-01-31T00:00:00Z' };
it('keeps recurring consent separate and sends credentials only to step-up', async () => {
  const offer = { ...schedule, authorization: 'proof', expiresAt: quote.expiresAt };
  api.get.mockResolvedValue({ data: { data: { items: [], offers: [], supportRenewal: { offer } } } });
  api.post.mockResolvedValue({ data: { data: { token: 'step' } } });
  api.request.mockResolvedValue({ data: { data: {} } });
  render(<Renewals licenseId="unit" refresh={vi.fn()} />);
  fireEvent.click(await screen.findByText(/Review monthly wallet/));
  expect(screen.getByText(/No charge today/)).toBeVisible();
  const button = screen.getByRole('button', { name: 'Enable monthly support' });
  fireEvent.change(screen.getByLabelText('Account password'), { target: { value: 'password' } });
  fireEvent.click(button);
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(button);
  await waitFor(() => expect(api.request).toHaveBeenCalledOnce());
  expect(api.post).toHaveBeenCalledWith('/account-security/step-up', {
    licenseId: 'unit',
    purpose: 'LICENSE_SUPPORT_MANDATE',
    password: 'password',
    totpCode: undefined,
  });
  const request = api.request.mock.calls[0][0];
  expect(request.headers['X-Step-Up-Token']).toBe('step');
  expect(request.data).toEqual({
    action: 'START',
    confirm: true,
    authorization: offer.authorization,
    expiresAt: offer.expiresAt,
  });
});
it('allows withdrawal even when no payment offers remain', async () => {
  const last = { ...schedule, state: 'RETRY', mandateId: 'previous', cycle: 2 };
  api.get.mockResolvedValue({ data: { data: { items: [], offers: [], supportRenewal: { last } } } });
  api.request.mockResolvedValue({ data: { data: {} } });
  render(<Renewals licenseId="unit" refresh={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel auto-renewal' }));
  await waitFor(() => expect(api.request).toHaveBeenCalledOnce());
  expect(api.request.mock.calls[0][0].data).toEqual({ action: 'STOP', mandateId: 'previous' });
  expect(api.post).not.toHaveBeenCalled();
});
