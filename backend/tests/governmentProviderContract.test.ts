import { describe, expect, it } from 'vitest';
import {
  GovProviderError,
  decimalAmountsEqual,
  isDecimalAmountString,
  mapPaymentStatus,
  mapRemoteStatus,
  normalizePayableAmount,
} from '../src/services/government/providerContract.js';
import {
  RemitaAdapter,
  computeRemitaSignature,
  parseRemitaProfile,
  resolveRemitaConfig,
  type GovHttpRequest,
  type GovTransport,
  type RemitaConfig,
} from '../src/services/government/remitaAdapter.js';

/**
 * Slice 2 adapter behaviour (issue #225) against a stub transport and a
 * test profile. The profile here stands in for "operator populated from
 * Remita's sandbox docs" — the adapter itself contains no Remita wire
 * specifics, which is exactly what these tests pin: with no/invalid
 * profile the factory fails closed, and every provider-specific string
 * comes from configuration.
 */

const PROFILE = {
  endpoints: { catalogue: '/catalogue', generateReference: '/reference', status: '/status/{reference}' },
  merchantHeader: 'X-Test-Merchant',
  signatureHeader: 'X-Test-Signature',
  signatureAlgorithm: 'hmac-sha256',
  requestFields: {
    serviceCode: 'svc',
    amount: 'amt',
    currency: 'ccy',
    payerName: 'payer_name',
    payerEmail: 'payer_email',
    payerPhone: 'payer_phone',
    idempotencyKey: 'idem',
    customFields: 'fields',
  },
  responseFields: { reference: 'rrr', amount: 'amount', currency: 'currency', status: 'state', expiresAt: 'expires', paidAt: 'paid_at' },
  notificationFields: { reference: 'rrr', status: 'state', amount: 'amount', currency: 'currency', eventId: 'event' },
  catalogueFields: {
    agencies: 'billers',
    agencyCode: 'billerId',
    agencyName: 'billerName',
    agencyLevel: 'tier',
    agencyState: 'state',
    agencyLga: null,
    agencyStatus: 'status',
    services: 'products',
    serviceCode: 'productId',
    serviceName: 'productName',
    serviceStatus: 'status',
    serviceDescription: 'description',
    serviceAmount: 'amount',
    serviceAmountLabel: null,
    serviceCurrency: 'currency',
    serviceInstructions: null,
    serviceProcessingInfo: null,
    fields: 'inputs',
    fieldKey: 'key',
    fieldLabel: 'label',
    fieldType: 'kind',
    fieldRequired: 'mandatory',
    fieldHelp: 'hint',
    fieldOptions: 'choices',
    fieldSortOrder: 'position',
  },
  levelMap: { FED: 'FEDERAL', ST: 'STATE', FCT: 'FCT', LG: 'LOCAL' },
  serviceStatusMap: { ACTIVE: 'AVAILABLE', INACTIVE: 'UNAVAILABLE', RETIRED: 'DISABLED' },
  paymentStatusMap: { DONE: 'PAID', WAITING: 'PENDING', DECLINED: 'FAILED' },
};

function testConfig(overrides: Partial<RemitaConfig> = {}): RemitaConfig {
  return {
    environment: 'SANDBOX',
    baseUrl: 'https://sandbox.example.test',
    merchantId: 'MERCH-1',
    apiSecret: 'test-secret',
    profile: parseRemitaProfile(PROFILE),
    ...overrides,
  };
}

function stubTransport(handler: (req: GovHttpRequest) => { status: number; json: unknown }): {
  transport: GovTransport;
  requests: GovHttpRequest[];
} {
  const requests: GovHttpRequest[] = [];
  return {
    requests,
    transport: async (req) => {
      requests.push(req);
      return handler(req);
    },
  };
}

describe('decimal helpers (no floats)', () => {
  it('validates and canonicalises payable amounts', () => {
    expect(normalizePayableAmount('5')).toBe('5.00');
    expect(normalizePayableAmount('5.5')).toBe('5.50');
    expect(normalizePayableAmount(' 12.34 ')).toBe('12.34');
    expect(() => normalizePayableAmount('0')).toThrowError(GovProviderError);
    expect(() => normalizePayableAmount('0.00')).toThrowError(GovProviderError);
    expect(() => normalizePayableAmount('-1')).toThrowError(GovProviderError);
    expect(() => normalizePayableAmount('1.234')).toThrowError(GovProviderError);
    expect(() => normalizePayableAmount(12.5)).toThrowError(GovProviderError);
    expect(isDecimalAmountString('999999999.99')).toBe(true);
  });

  it('compares amounts exactly', () => {
    expect(decimalAmountsEqual('5.5', '5.50')).toBe(true);
    expect(decimalAmountsEqual('5.51', '5.50')).toBe(false);
    expect(decimalAmountsEqual('0.10', '0.1')).toBe(true);
  });
});

describe('status mapping fails closed', () => {
  it('maps known strings and sends everything else to UNKNOWN', () => {
    expect(mapRemoteStatus('ACTIVE', { ACTIVE: 'AVAILABLE' })).toEqual({ status: 'AVAILABLE', verbatim: 'ACTIVE' });
    expect(mapRemoteStatus('BRAND_NEW', { ACTIVE: 'AVAILABLE' }).status).toBe('UNKNOWN');
    expect(mapRemoteStatus(null, {}).status).toBe('UNKNOWN');
    expect(mapPaymentStatus('DONE', { DONE: 'PAID' }).status).toBe('PAID');
    expect(mapPaymentStatus('???', { DONE: 'PAID' }).status).toBe('UNKNOWN');
  });
});

describe('resolveRemitaConfig is fail-closed', () => {
  const fullEnv = {
    WMPC_GOV_PAYMENTS_ENVIRONMENT: 'SANDBOX',
    WMPC_REMITA_BASE_URL: 'https://sandbox.example.test',
    WMPC_REMITA_MERCHANT_ID: 'MERCH-1',
    WMPC_REMITA_API_SECRET: 'test-secret',
    WMPC_REMITA_PROFILE_JSON: JSON.stringify(PROFILE),
  };

  it('returns null when anything required is missing', () => {
    expect(resolveRemitaConfig({})).toBeNull();
    expect(resolveRemitaConfig({ ...fullEnv, WMPC_REMITA_API_SECRET: '' })).toBeNull();
    expect(resolveRemitaConfig({ ...fullEnv, WMPC_REMITA_PROFILE_JSON: 'not-json' })).toBeNull();
    expect(resolveRemitaConfig({ ...fullEnv, WMPC_REMITA_PROFILE_JSON: '{"endpoints":{}}' })).toBeNull();
  });

  it('refuses the production environment in this slice', () => {
    expect(resolveRemitaConfig({ ...fullEnv, WMPC_GOV_PAYMENTS_ENVIRONMENT: 'PRODUCTION' })).toBeNull();
    expect(() =>
      new RemitaAdapter({ ...testConfig(), environment: 'PRODUCTION' } as unknown as RemitaConfig),
    ).toThrowError(expect.objectContaining({ code: 'ENVIRONMENT_FORBIDDEN' }));
  });

  it('requires https except on loopback, and relative profile endpoints', () => {
    expect(resolveRemitaConfig({ ...fullEnv, WMPC_REMITA_BASE_URL: 'http://sandbox.example.test' })).toBeNull();
    expect(resolveRemitaConfig({ ...fullEnv, WMPC_REMITA_BASE_URL: 'http://127.0.0.1:9999' })).not.toBeNull();
    const absolute = { ...PROFILE, endpoints: { ...PROFILE.endpoints, catalogue: 'https://evil.example/x' } };
    expect(resolveRemitaConfig({ ...fullEnv, WMPC_REMITA_PROFILE_JSON: JSON.stringify(absolute) })).toBeNull();
  });

  it('resolves a complete sandbox configuration', () => {
    const config = resolveRemitaConfig(fullEnv);
    expect(config?.environment).toBe('SANDBOX');
    expect(config?.merchantId).toBe('MERCH-1');
    expect(config?.profile.endpoints.catalogue).toBe('/catalogue');
  });
});

describe('RemitaAdapter catalogue discovery (stub transport)', () => {
  it('maps the provider payload through the profile into neutral types', async () => {
    const { transport, requests } = stubTransport(() => ({
      status: 200,
      json: {
        billers: [
          {
            billerId: 'FIRS',
            billerName: 'Federal Inland Revenue Service',
            tier: 'FED',
            state: null,
            status: 'ACTIVE',
            products: [
              {
                productId: 'TCC',
                productName: 'Tax clearance',
                status: 'ACTIVE',
                description: 'Certificate',
                amount: 1250.5,
                currency: 'ngn',
                inputs: [
                  { key: 'tax_id', label: 'Tax ID', kind: 'TEXT', mandatory: true, hint: 'As printed', choices: null, position: 2 },
                  { key: 'name', label: 'Name', kind: 'TEXT', mandatory: false, hint: null, choices: null, position: 1 },
                ],
              },
              { productId: 'OLD', productName: 'Retired product', status: 'RETIRED', inputs: [] },
            ],
          },
        ],
      },
    }));
    const adapter = new RemitaAdapter(testConfig(), transport);
    const payload = await adapter.discoverCatalogue();

    expect(requests[0]?.headers['X-Test-Merchant']).toBe('MERCH-1');
    expect(payload.agencies).toHaveLength(1);
    expect(payload.agencies[0]?.level).toBe('FEDERAL');
    expect(payload.agencies[0]?.status).toBe('AVAILABLE');
    expect(payload.agencies[0]?.services[0]?.amount).toBe('1250.50');
    expect(payload.agencies[0]?.services[0]?.currency).toBe('NGN');
    expect(payload.agencies[0]?.services[0]?.fields[0]?.required).toBe(true);
    expect(payload.agencies[0]?.services[1]?.status).toBe('DISABLED');
  });

  it('rejects unmapped levels and malformed payloads instead of guessing', async () => {
    const badLevel = stubTransport(() => ({
      status: 200,
      json: { billers: [{ billerId: 'X', billerName: 'X', tier: 'GALACTIC', status: 'ACTIVE', products: [] }] },
    }));
    await expect(new RemitaAdapter(testConfig(), badLevel.transport).discoverCatalogue()).rejects.toMatchObject({
      code: 'PROVIDER_RESPONSE_INVALID',
    });

    const notObject = stubTransport(() => ({ status: 200, json: ['nope'] }));
    await expect(new RemitaAdapter(testConfig(), notObject.transport).discoverCatalogue()).rejects.toMatchObject({
      code: 'PROVIDER_RESPONSE_INVALID',
    });
  });

  it('distinguishes provider rejection from transport failure', async () => {
    const rejected = stubTransport(() => ({ status: 503, json: { error: 'down' } }));
    await expect(new RemitaAdapter(testConfig(), rejected.transport).discoverCatalogue()).rejects.toMatchObject({
      code: 'PROVIDER_REJECTED',
    });
    const throwing: GovTransport = async () => {
      throw new Error('socket hangup');
    };
    await expect(new RemitaAdapter(testConfig(), throwing).discoverCatalogue()).rejects.toMatchObject({
      code: 'PROVIDER_UNAVAILABLE',
    });
  });
});

describe('RemitaAdapter reference generation', () => {
  const request = {
    providerServiceCode: 'TCC',
    amount: '1250.5',
    currency: 'NGN',
    payer: { name: 'Adaeze Obi', email: 'ada@example.test', phone: '+2348000000000' },
    idempotencyKey: 'idem-1',
    customFields: { tax_id: '1234' },
  };

  it('sends profile-mapped fields, signs the body, and parses the reference', async () => {
    const { transport, requests } = stubTransport(() => ({
      status: 200,
      json: { rrr: 'RRR-998877', amount: '1250.50', currency: 'NGN', state: 'CREATED', expires: '2026-12-23T00:00:00Z' },
    }));
    const adapter = new RemitaAdapter(testConfig(), transport);
    const result = await adapter.generateReference(request);

    expect(result.reference).toBe('RRR-998877');
    expect(result.amount).toBe('1250.50');
    const sent = requests[0];
    expect(sent?.method).toBe('POST');
    expect(sent?.body).toMatchObject({ svc: 'TCC', amt: '1250.50', ccy: 'NGN', payer_name: 'Adaeze Obi', idem: 'idem-1', fields: { tax_id: '1234' } });
    expect(sent?.headers['X-Test-Signature']).toBe(
      computeRemitaSignature('hmac-sha256', 'test-secret', JSON.stringify(sent?.body)),
    );
  });

  it('fails closed on amount mismatch or a missing reference', async () => {
    const mismatch = stubTransport(() => ({ status: 200, json: { rrr: 'R1', amount: '999.00', currency: 'NGN', state: 'OK' } }));
    await expect(new RemitaAdapter(testConfig(), mismatch.transport).generateReference(request)).rejects.toMatchObject({
      code: 'PROVIDER_RESPONSE_INVALID',
    });
    const missing = stubTransport(() => ({ status: 200, json: { amount: '1250.50', currency: 'NGN', state: 'OK' } }));
    await expect(new RemitaAdapter(testConfig(), missing.transport).generateReference(request)).rejects.toMatchObject({
      code: 'PROVIDER_RESPONSE_INVALID',
    });
  });
});

describe('RemitaAdapter status + notification verification', () => {
  it('substitutes and encodes the reference, maps status, rejects mismatched echoes', async () => {
    const { transport, requests } = stubTransport(() => ({
      status: 200,
      json: { rrr: 'RRR 1/2', state: 'DONE', amount: '10.00', currency: 'NGN', paid_at: '2026-12-22T10:00:00Z' },
    }));
    const adapter = new RemitaAdapter(testConfig(), transport);
    const status = await adapter.fetchStatus('RRR 1/2');
    expect(requests[0]?.url).toContain('/status/RRR%201%2F2');
    expect(status.status).toBe('PAID');
    expect(status.paidAt).toContain('2026-12-22');

    const echoMismatch = stubTransport(() => ({ status: 200, json: { rrr: 'OTHER', state: 'DONE' } }));
    await expect(new RemitaAdapter(testConfig(), echoMismatch.transport).fetchStatus('RRR-1')).rejects.toMatchObject({
      code: 'PROVIDER_RESPONSE_INVALID',
    });
  });

  it('verifies the signature before parsing, and rejects anything unverifiable', async () => {
    const adapter = new RemitaAdapter(testConfig(), async () => {
      throw new Error('transport must not be used for notifications');
    });
    const rawBody = JSON.stringify({ rrr: 'RRR-1', state: 'DONE', amount: '10.00', currency: 'NGN', event: 'evt-1' });
    const good = computeRemitaSignature('hmac-sha256', 'test-secret', rawBody);

    const notification = await adapter.verifyNotification({ rawBody, signature: good });
    expect(notification).toMatchObject({ reference: 'RRR-1', status: 'PAID', eventId: 'evt-1' });

    await expect(adapter.verifyNotification({ rawBody, signature: 'deadbeef' })).rejects.toMatchObject({ code: 'SIGNATURE_INVALID' });
    await expect(adapter.verifyNotification({ rawBody, signature: null })).rejects.toMatchObject({ code: 'SIGNATURE_INVALID' });
    await expect(adapter.verifyNotification({ rawBody: `${rawBody} `, signature: good })).rejects.toMatchObject({ code: 'SIGNATURE_INVALID' });

    const unsignedProfile = parseRemitaProfile({ ...PROFILE, signatureHeader: null, signatureAlgorithm: null });
    const unsigned = new RemitaAdapter(testConfig({ profile: unsignedProfile }), async () => ({ status: 200, json: null }));
    await expect(unsigned.verifyNotification({ rawBody, signature: good })).rejects.toMatchObject({ code: 'SIGNATURE_INVALID' });
  });
});
