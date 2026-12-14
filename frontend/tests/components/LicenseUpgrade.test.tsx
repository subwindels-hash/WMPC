import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Renewals from '@/app/library/licenses/Renewals';
import PolicyReview from '@/app/dashboard/admin/licensing/PolicyReview';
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
  document: { locale: 'en', format: 'TEXT_V1', text: 'Accepted upgrade · NGN 32.00', sha256: 'd'.repeat(64) },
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
    acceptedAgreementDigest: quote.document.sha256,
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

const schedule = {
  document: { locale: 'en', format: 'TEXT_V1', text: 'Original authorization for monthly support', sha256: 'c'.repeat(64) },
  acceptedAt: '2029-12-20T00:00:00Z',
  consent: { ...quote, anchorDay: 31 },
  due: '2030-01-28T00:00:00Z',
  end: '2030-01-31T00:00:00Z',
};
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
    acceptedAgreementDigest: schedule.document.sha256,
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

const reviewedPlan = {
  licenseRevisionId: 37,
  revision: 2,
  planId: 'studio',
  termsDigest: 'c'.repeat(64),
  state: 'DRAFT',
  productId: 1,
  product: 'Tools',
  sellerId: 5,
  terms: {
    name: 'Studio',
    price: { amount: '49.00', currency: 'NGN' },
    type: 'SINGLE_SITE',
    activation: { limit: 1, environments: ['PRODUCTION'] },
    use: { mode: 'PERPETUAL' },
    updates: { mode: 'NONE' },
    support: { mode: 'NONE' },
    terms: 'One installation',
    refundPolicy: 'Refunds within 14 days',
    legalPolicy: {
      version: 1,
      commercialUse: 'OWN_BUSINESS',
      redistribution: 'PROHIBITED',
      resale: 'PROHIBITED',
      transfer: 'PROHIBITED',
      enterprise: 'NOT_INCLUDED',
      termination: 'Written notice of material breach',
      noticeDays: 30,
      cureDays: 14,
      changeSummary: 'Own business use allowed',
    },
  },
};
it('ties staff decisions to the inspected revision, not to a submitted actor', async () => {
  api.get.mockResolvedValue({ data: { data: reviewedPlan } });
  api.request.mockResolvedValue({ data: { data: { policyDecision: 'APPROVED' } } });
  const headers = { 'X-Tenant-ID': '7', 'X-Case-Reason': 'License case 14' };
  render(<PolicyReview headers={headers} />);
  fireEvent.change(screen.getByLabelText('Policy review number'), { target: { value: '37' } });
  fireEvent.click(screen.getByText('Review terms'));
  expect(await screen.findByText('Use in your own business')).toBeVisible();
  expect(screen.getByText('No resale')).toBeVisible();
  expect(screen.getByLabelText('Decision')).toHaveValue('');
  fireEvent.change(screen.getByLabelText('Decision'), { target: { value: 'APPROVED' } });
  fireEvent.change(screen.getByLabelText('Reason or case reference'), {
    target: { value: 'Confirmed for case 14' },
  });
  fireEvent.click(screen.getByText('Record decision'));
  expect(await screen.findByText('Policy decision: APPROVED')).toBeVisible();
  expect(api.request.mock.calls[0][0]).toMatchObject({
    url: '/policies/approvals',
    headers: { ...headers, 'If-Match': '"2"' },
  });
  expect(api.request.mock.calls[0][0].data).toEqual({
    subject: 'LICENSE_PLAN',
    policyId: 37,
    decision: 'APPROVED',
    digest: reviewedPlan.termsDigest,
    reason: 'Confirmed for case 14',
  });
  expect(screen.queryByText('Record decision')).toBeNull();
});
it('shows the seller review reference but withholds publish until approval', async () => {
  api.get.mockResolvedValue({ data: { data: { policyRequired: true, items: [reviewedPlan] } } });
  render(
    <Plans
      product={{ productId: 1, name: 'Tools', price: '49.00', currency: 'NGN', managed: true }}
      refresh={vi.fn()}
      can={() => true}
    />,
  );
  expect(await screen.findByText(/Policy review #37/)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Create plan/ }));
  expect(screen.getByLabelText('Commercial use')).toHaveValue('');
  expect(screen.getByLabelText('Redistribution')).toHaveValue('');
  expect(screen.getByLabelText('Grounds for termination')).toBeRequired();
});

it('shows the purchased amendment and actual limits after offers are withdrawn', async () => {
  const item = { ...quote, orderId: 9, orderNumber: 'Order 9', paidAt: schedule.acceptedAt, applied: quote.preview };
  api.get.mockResolvedValue({ data: { data: { items: [item], offers: [] } } });
  render(<Renewals licenseId="unit" refresh={vi.fn()} />);
  fireEvent.click(await screen.findByText('Accepted amendment · English'));
  expect(screen.getByText('3 slots → 7 slots')).toBeVisible();
  const link = screen.getByRole('link', { name: /Download agreement/ });
  expect(decodeURIComponent(link.getAttribute('href')!.split(',')[1])).toBe(quote.document.text);
});
it('keeps the cancelled authorization available separately from new enrollment', async () => {
  const closed = { ...schedule, mandateId: 'previous', cycle: 3, state: 'CANCELLED', stoppedAt: schedule.due };
  api.get.mockResolvedValue({ data: { data: { items: [], offers: [], supportRenewal: { last: closed, history: [closed] } } } });
  render(<Renewals licenseId="unit" refresh={vi.fn()} />);
  fireEvent.click(await screen.findByText(/Previous support authorizations/));
  expect(screen.getByText(/Cancellation recorded/)).toBeVisible();
  fireEvent.click(screen.getByText('Original monthly authorization · English'));
  expect(screen.getByText(schedule.document.text)).toBeVisible();
  expect(screen.queryByText('Cancel auto-renewal')).toBeNull();
});
it('withholds fresh payment or enrollment when an older server omits the text', async () => {
  const old = { ...quote, document: undefined };
  const offer = { ...schedule, document: undefined, authorization: 'proof', expiresAt: quote.expiresAt };
  api.get.mockResolvedValue({ data: { data: { items: [], offers: [old], supportRenewal: { offer } } } });
  render(<Renewals licenseId="unit" refresh={vi.fn()} />);
  expect(await screen.findByText(/Refresh to review the monthly authorization/)).toBeVisible();
  expect(screen.queryByText('Enable monthly support')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Review Upgrade: Basic → Studio' }));
  fireEvent.click(screen.getByRole('checkbox'));
  expect(screen.getByRole('button', { name: 'Pay NGN 32.00 from wallet' })).toBeDisabled();
  expect(api.request).not.toHaveBeenCalled();
});
