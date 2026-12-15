import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  candidate: null as any,
  state: null as any,
  findUnique: vi.fn(async () => mocks.candidate),
  licenseState: vi.fn(async () => mocks.state),
  licenseLookupDigest: vi.fn((key: string) => `digest:${key}`),
}));

vi.mock('../src/config/database.js', () => ({
  withFreshTenantContext: async (_context: unknown, run: (tx: any) => unknown) => run({
    licenseKey: { findUnique: mocks.findUnique },
  }),
  getServiceContext: (identity: string, overrides: unknown) => ({ identity, overrides }),
}));
vi.mock('../src/services/licenseActivation.service.js', () => ({
  licenseLookupDigest: mocks.licenseLookupDigest,
  licenseState: mocks.licenseState,
}));

import { verifyPublicLicense } from '../src/services/publicLicenseVerification.service.js';

const validKey = 'WIND-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA';
const candidate = {
  id: 92,
  tenant_id: 7,
  digital_product: { product_id: 5, product: { name: 'Private Product Name', status: 'ACTIVE', tenant_id: 7 } },
};
const activeState = {
  validPayment: true,
  decision: { status: 'ACTIVE', licenseId: 'private-id', activation: { used: 3 }, support: { allowed: true } },
};

afterEach(() => {
  vi.clearAllMocks();
  mocks.candidate = candidate;
  mocks.state = activeState;
  mocks.findUnique.mockImplementation(async () => mocks.candidate);
  mocks.licenseState.mockImplementation(async () => mocks.state);
  mocks.licenseLookupDigest.mockImplementation((key: string) => `digest:${key}`);
});

describe('public license verification', () => {
  it('accepts a valid managed key and returns only public-safe fields', async () => {
    mocks.candidate = candidate;
    mocks.state = activeState;
    const response = await verifyPublicLicense({ key: validKey.toLowerCase() });
    expect(mocks.licenseLookupDigest).toHaveBeenCalledWith(validKey);
    expect(response).toMatchObject({ verified: true, status: 'ACTIVE', productName: 'Private Product Name' });
    expect(response).toHaveProperty('checkedAt');
    expect(Object.keys(response).sort()).toEqual(['checkedAt', 'productName', 'status', 'verified']);
    expect(JSON.stringify(response)).not.toMatch(/private-id|activation|support|licenseKey/i);
  });

  it('returns the same minimal not-verified response for malformed and unknown keys', async () => {
    mocks.candidate = null;
    const unknown = await verifyPublicLicense({ key: validKey });
    const malformed = await verifyPublicLicense({ key: 'not-a-license' });
    expect(unknown).toMatchObject({ verified: false, status: 'NOT_VERIFIED' });
    expect(malformed).toMatchObject({ verified: false, status: 'NOT_VERIFIED' });
    expect(Object.keys(unknown).sort()).toEqual(Object.keys(malformed).sort());
    expect(mocks.licenseState).not.toHaveBeenCalled();
  });

  it('does not report refunded, suspended or revoked units as valid', async () => {
    mocks.candidate = candidate;
    mocks.state = { ...activeState, validPayment: false, decision: { status: 'ACTIVE' } };
    expect(await verifyPublicLicense({ key: validKey })).toMatchObject({ verified: false, status: 'SUSPENDED' });
    mocks.state = { ...activeState, decision: { status: 'REVOKED' } };
    expect(await verifyPublicLicense({ key: validKey })).toMatchObject({ verified: false, status: 'REVOKED' });
  });

  it('rejects a cross-tenant relationship without disclosing product or license data', async () => {
    mocks.candidate = { ...candidate, digital_product: { ...candidate.digital_product, product: { ...candidate.digital_product.product, tenant_id: 99 } } };
    const response = await verifyPublicLicense({ key: validKey });
    expect(response).toMatchObject({ verified: false, status: 'NOT_VERIFIED' });
    expect(response).not.toHaveProperty('productName');
    expect(mocks.licenseState).not.toHaveBeenCalled();
  });
});
