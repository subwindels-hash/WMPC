import { classifyChange, classifyCycle } from '../scripts/license-reconciliation.js';
import { describe, expect, it } from 'vitest';
import { classifyLine } from '../scripts/license-contracts.js';
import { Prisma } from '@prisma/client';
import { agreementDigest, packageDigest, personalReceipt, termsDigest } from '../src/services/licensing.service.js';

const terms = {
  offer: 'BASE',
  type: 'LIFETIME',
  activation: { limit: 1, unlimited: false },
  terms: 'Personal use',
  refundPolicy: 'Marketplace',
  price: { currency: 'NGN', amount: '49.00' },
  use: { mode: 'PERPETUAL' },
  support: { mode: 'NONE' },
  updates: { mode: 'NONE' },
};
const original = {
  policy_decision: null,
  policy_reviewer_id: null,
  policy_digest: null,
  policy_reviewed_at: null,
  tenant_id: 1,
  customer_id: 2,
  seller_id: 3,
  order_id: 4,
  order_item_id: 5,
  digital_product_id: 6,
  accepted_at: null,
  acceptance_v1: null,
  agreement_en_v1: null,
  terms,
  units: 1,
  linked: true,
  product: 5,
  revision: 2,
  release: 'base',
  compatibility: null,
  enterprise: false,
  agreement: null,
  checkout: null,
  quote: null,
  quoted_revision: null,
};
const priced = {
  ...original,
  quoted_revision: 2,
  quote: packageDigest(5, 2, terms, { id: 'base', compatibility: null }),
};

describe('historical contract evidence', () => {
  it('does not upgrade a digest or revision to a consent receipt', () => {
    expect(classifyLine(original)).toBe('revisionOnly');
    expect(classifyLine(priced)).toBe('packageMatched');
  });
  it.each([
    { quote: null },
    { quoted_revision: null },
    { quoted_revision: 3 },
    { product: 6 },
    { release: 'replacement' },
    { compatibility: { changed: true } },
    { terms: { ...terms, terms: 'Changed' } },
  ])('rejects inconsistent quote %j', (change) => {
    expect(classifyLine({ ...priced, ...change })).toBe('invalidQuote');
  });
  it('binds the receipt to the payer, item, server time and unit count', () => {
    const accepted_at = new Date('2026-12-13T12:00:00.000Z');
    const acceptance_v1 = personalReceipt(
      { ...priced, revision_id: priced.revision, purchased_version_id: priced.release, accepted_at },
      priced.quote,
    );
    const row = { ...priced, accepted_at, acceptance_v1 };
    expect(classifyLine(row)).toBe('personalAccepted');
    for (const change of [
      { customer_id: 4 },
      { units: 2 },
      { order_item_id: 10 },
      { accepted_at: new Date(0) },
      { acceptance_v1: null },
      { accepted_at: null },
      { tenant_id: 2 },
    ]) {
      expect(classifyLine({ ...row, ...change })).toBe('invalidReceipt');
    }
  });
  it('detects missing or altered agreement bytes without retroactively requiring an archive', () => {
    const line = { ...priced, revision_id: priced.revision, purchased_version_id: priced.release,
      accepted_at: new Date(), agreement_en_v1: 'English · ₦49.00\nLine two' };
    const receipt = { ...line, acceptance_v1: personalReceipt(line, priced.quote) };
    expect(classifyLine(receipt)).toBe('personalAccepted');
    for (const agreement_en_v1 of [null, line.agreement_en_v1 + ' '])
      expect(classifyLine({ ...receipt, agreement_en_v1 })).toBe('invalidReceipt');
  });
  it('does not treat structured terms as approved without matching independent evidence', () => {
    const legalPolicy = {
      version: 1,
      commercialUse: 'OWN_BUSINESS',
      redistribution: 'PROHIBITED',
      resale: 'PROHIBITED',
      transfer: 'PROHIBITED',
      enterprise: 'NOT_INCLUDED',
      termination: 'Material breach after notice',
      noticeDays: 30,
      cureDays: 14,
      changeSummary: 'Initial version',
    };
    expect(classifyLine({ ...original, terms: { ...terms, legalPolicy } })).toBe('invalidPolicy');
  });
  it('preserves V1 enterprise receipts and detects lost or edited V2 documents', () => {
    const plan = { ...terms, type: 'ENTERPRISE' };
    const channel = { tenant: 1, owner: 2, ownerMember: 7, org: 9, product: 5, seller: 3 };
    const offer = { public_id: 'offer', seats: 6, currency: 'NGN', amount: '25.00',
      offered_at: '2026-12-13T00:00:00.000Z', expires_at: '2026-12-14T00:00:00.000Z' };
    const old = termsDigest({ version: 1, channel: termsDigest(channel), agreementId: offer.public_id,
      revisionId: 2, terms: plan, amount: offer.amount, currency: offer.currency, seats: offer.seats,
      offeredAt: offer.offered_at, expiresAt: offer.expires_at });
    const line = (digest: string, offer_en_v1: string | null) => ({ ...priced, enterprise: true,
      terms: plan, checkout: 'c'.repeat(64), quote: digest, agreement: { ...offer, channel, offer_en_v1, digest } });
    expect(classifyLine(line(old, null))).toBe('enterpriseAccepted');
    const text = 'Negotiated offer · 6 seats';
    const digest = agreementDigest({ ...offer, revision_id: 2, amount: new Prisma.Decimal(offer.amount),
      offered_at: new Date(offer.offered_at), expires_at: new Date(offer.expires_at), offer_en_v1: text },
      termsDigest(channel), plan);
    expect(classifyLine(line(digest, text))).toBe('enterpriseAccepted');
    expect(classifyLine(line(digest, null))).toBe('invalidAgreement');
    expect(classifyLine(line(digest, text + ' '))).toBe('invalidAgreement');
    expect(classifyLine(line(old, text))).toBe('invalidAgreement');
  });
  it('keeps damaged records out of the reconstructable counts', () => {
    expect(classifyLine({ ...original, linked: null })).toBe('brokenLink');
    expect(classifyLine({ ...original, terms: { ...terms, terms: '  ' } })).toBe('invalidTerms');
    expect(classifyLine({ ...priced, enterprise: true })).toBe('invalidAgreement');
    expect(classifyLine({ ...priced, checkout: 'a'.repeat(64) })).toBe('invalidAgreement');
  });
});

describe('historical payment reconciliation', () => {
  const offer = { kind: 'RENEW_SUPPORT', unit: 'MONTH', count: 1, amount: '5.00' };
  const plan = { ...terms, name: 'Basic', addOns: [offer], activation: {
    ...terms.activation, required: true, environments: ['PRODUCTION'],
  } };
  const before = '2026-02-28T12:00:00.000Z';
  const after = '2026-03-31T12:00:00.000Z';
  const common = { offer, termsDigest: termsDigest(plan), revisionId: 1,
    currency: 'NGN', tax: '0.00', inclusive: false, total: '5.00' };
  const purchase = { ...common, paidAt: '2026-02-25T12:00:00.000Z', orderNumber: 'order', orderId: 2,
    applied: { right: 'SUPPORT', before, after } };
  const row = { ...common, kind: offer.kind, purchase, terms: plan, approved: null, paid: true, linked: true,
    paid_at: new Date(purchase.paidAt), subtotal: offer.amount, cycle_link: true, refunded: null,
    cap: 1, base_revision: 1, base_price: '49.00', rights: { SUPPORT: after } };
  it('allows short-month recovery and later grants but not reduced or fabricated coverage', () => {
    expect(classifyChange(row)).toBe('legacy');
    expect(classifyChange({ ...row, rights: { SUPPORT: 'PERPETUAL' } })).toBe('legacy');
    expect(classifyChange({ ...row, rights: { SUPPORT: before } })).toBe('rightsReview');
    expect(classifyChange({ ...row, purchase: { ...purchase, applied: { ...purchase.applied,
      after: '2026-03-01T12:00:00.000Z' } } })).toBe('rightsReview');
  });
  it('does not downgrade partial archives, unrelated payments or missing mandate links to legacy', () => {
    expect(classifyChange({ ...row, purchase: { ...purchase, acceptedAgreementDigest: '0'.repeat(64) } })).toBe('invalidReceipt');
    expect(classifyChange({ ...row, paid: false })).toBe('paymentReview');
    expect(classifyChange({ ...row, cycle_link: false })).toBe('invalidMandate');
    expect(classifyChange({ ...row, terms: { ...plan, name: 'Different' } })).toBe('invalidPlan');
  });
  it('requires linked predecessor, successor and settlement even on historical consent', () => {
    const consent = { ...common, version: 1, method: 'WALLET', productId: 3, sellerId: 4, terms: plan.terms,
      refundPolicy: plan.refundPolicy, anchorDay: 31, advanceDays: 3, noticeDays: 7, retryHours: 24,
      maxAttempts: 3, graceDays: 0, cancellation: 'STOP_FUTURE_DEBITS' };
    const cycle = { terms: plan, approved: null, linked: true, chain: true, settlement: true, state: 'PAID', consent };
    expect(classifyCycle(cycle)).toBe('legacy');
    expect(classifyCycle({ ...cycle, chain: false })).toBe('brokenChain');
    expect(classifyCycle({ ...cycle, settlement: false })).toBe('invalidSettlement');
    expect(classifyCycle({ ...cycle, consent: { ...consent, version: 2 } })).toBe('invalidConsent');
  });
});
