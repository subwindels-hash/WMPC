import { describe, expect, it, vi } from 'vitest';
import type { VtpassFullConfig } from '../src/services/nigeria-providers/vtpass.config.js';
import {
  buildVtpassPurchasePayload,
  createVtpassProvider,
  extractVtpassFulfillment,
  getVtpassBalance,
  listVtpassVariations,
  normalizeVtpassResponse,
  resolveVtpassProduct,
  verifyVtpassCustomer,
  vtpassRequestId,
} from '../src/services/nigeria-providers/vtpass.provider.js';
import type { PurchaseInput } from '../src/services/nigeria-providers/types.js';

const requestedAt = new Date('2026-08-11T10:33:00Z');
const configured: VtpassFullConfig = {
  enabled: true,
  environment: 'sandbox',
  timeoutMs: 1000,
  baseUrl: 'https://sandbox.vtpass.com/api',
  configured: true,
  hasApiKey: true,
  hasPublicKey: true,
  hasSecretKey: true,
  apiKey: 'api-test',
  publicKey: 'PK_test',
  secretKey: 'SK_test',
};

function purchase(overrides: Partial<PurchaseInput> = {}): PurchaseInput {
  return {
    orderId: 42,
    requestId: 'NGSVC-42',
    requestedAt,
    serviceType: 'AIRTIME',
    destination: '08011111111',
    productCode: 'MTN',
    amount: 1000,
    currency: 'NGN',
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('VTPass request and product mapping', () => {
  it('builds a stable request id with VTPass-required Lagos date prefix', () => {
    expect(vtpassRequestId('NGSVC-42', requestedAt)).toBe('20260811-NGSVC-42');
    expect(vtpassRequestId('same', requestedAt)).toBe(vtpassRequestId('same', requestedAt));
  });

  it('maps Nigerian networks, data plans, discos, TV and education products', () => {
    expect(resolveVtpassProduct(purchase())).toEqual({ serviceId: 'mtn', variationCode: undefined });
    expect(resolveVtpassProduct(purchase({ serviceType: 'DATA', productCode: 'mtn-data:mtn-1gb' }))).toEqual({ serviceId: 'mtn-data', variationCode: 'mtn-1gb' });
    expect(resolveVtpassProduct(purchase({ serviceType: 'ELECTRICITY', productCode: 'EEDC:prepaid' }))).toEqual({ serviceId: 'enugu-electric', variationCode: 'prepaid' });
    expect(resolveVtpassProduct(purchase({ serviceType: 'CABLE_TV', productCode: 'DSTV:dstv-padi' }))).toEqual({ serviceId: 'dstv', variationCode: 'dstv-padi' });
    expect(resolveVtpassProduct(purchase({ serviceType: 'EDUCATION', productCode: 'JAMB:jamb' }))).toEqual({ serviceId: 'jamb', variationCode: 'jamb' });
  });

  it('supports explicit catalog-managed service and variation ids', () => {
    expect(resolveVtpassProduct(purchase({
      serviceType: 'WATER',
      productCode: undefined,
      metadata: { serviceId: 'lagos-water', variationCode: 'postpaid' },
    }))).toEqual({ serviceId: 'lagos-water', variationCode: 'postpaid' });
  });

  it('fails provider-specific validation before money movement', () => {
    expect(() => buildVtpassPurchasePayload(purchase({ serviceType: 'DATA', productCode: 'MTN' }))).toThrow(/variation/i);
    expect(() => buildVtpassPurchasePayload(purchase({ serviceType: 'ELECTRICITY', productCode: 'IKEDC:prepaid', destination: '1111111111111' }))).toThrow(/contact phone/i);
    expect(() => resolveVtpassProduct(purchase({ productCode: undefined, metadata: { serviceId: '../../bad' } }))).toThrow(/invalid characters/i);
  });

  it('sends face value, biller destination and contact phone in the purchase payload', () => {
    expect(buildVtpassPurchasePayload(purchase({
      serviceType: 'ELECTRICITY',
      productCode: 'IKEDC:prepaid',
      destination: '1111111111111',
      amount: 2500,
      metadata: { contactPhone: '080 1111 1111' },
    }))).toEqual({
      request_id: '20260811-NGSVC-42',
      serviceID: 'ikeja-electric',
      billersCode: '1111111111111',
      variation_code: 'prepaid',
      amount: 2500,
      phone: '08011111111',
    });
  });
});

describe('VTPass response normalization', () => {
  it('uses nested transaction status for code 000', () => {
    expect(normalizeVtpassResponse({ code: '000', requestId: 'R1', content: { transactions: { status: 'delivered' } } }, 'fallback').status).toBe('SUCCESS');
    expect(normalizeVtpassResponse({ code: '000', requestId: 'R2', content: { transactions: { status: 'pending' } } }, 'fallback').status).toBe('PROCESSING');
    expect(normalizeVtpassResponse({ code: '000', requestId: 'R3', content: { transactions: { status: 'failed' } } }, 'fallback').status).toBe('FAILED');
  });

  it('distinguishes definitive failure, processing and unknown responses', () => {
    expect(normalizeVtpassResponse({ code: '016', response_description: 'FAILED' }, 'R').status).toBe('FAILED');
    expect(normalizeVtpassResponse({ code: '099' }, 'R').status).toBe('PROCESSING');
    expect(normalizeVtpassResponse({ code: '014' }, 'R').status).toBe('PROCESSING');
    expect(normalizeVtpassResponse({ code: '777' }, 'R').status).toBe('PROCESSING');
  });

  it('extracts fulfilment credentials for separate encryption', () => {
    expect(extractVtpassFulfillment({
      code: '000', purchased_code: 'Token: 1234', token: '1234', units: '12.5kWh',
      content: { transactions: { status: 'delivered', transactionId: 'TX1' } },
    })).toEqual({ purchasedCode: 'Token: 1234', token: '1234', units: '12.5kWh', transactionId: 'TX1' });
  });
});

describe('VTPass HTTP adapter contract', () => {
  it('uses POST secret-key auth and never sends the public key on purchase', async () => {
    const fetchFn = vi.fn(async () => jsonResponse({ code: '000', requestId: '20260811-NGSVC-42', content: { transactions: { status: 'delivered', transactionId: 'TX' } } }));
    const provider = createVtpassProvider({ loadConfig: async () => configured, fetchFn });
    const result = await provider.purchase(purchase());
    expect(result.status).toBe('SUCCESS');
    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://sandbox.vtpass.com/api/pay');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'api-key': 'api-test', 'secret-key': 'SK_test' });
    expect(init.headers).not.toHaveProperty('public-key');
    expect(JSON.parse(String(init.body))).toMatchObject({ request_id: '20260811-NGSVC-42', amount: 1000, serviceID: 'mtn' });
  });

  it('treats an interrupted purchase as uncertain/processing instead of refunding', async () => {
    const fetchFn = vi.fn(async () => { throw new Error('socket reset'); });
    const provider = createVtpassProvider({ loadConfig: async () => configured, fetchFn });
    const result = await provider.purchase(purchase());
    expect(result.status).toBe('PROCESSING');
    expect(result.externalRef).toBe('20260811-NGSVC-42');
    expect(result.message).toMatch(/requery required/i);
  });

  it('verifies biller identity before payment using merchant-verify', async () => {
    const fetchFn = vi.fn(async () => jsonResponse({ code: '000', content: { Customer_Name: 'TEST CUSTOMER', WrongBillersCode: false } }));
    const verified = await verifyVtpassCustomer({ serviceType: 'ELECTRICITY', productCode: 'IKEDC:prepaid', destination: '1111111111111' }, { loadConfig: async () => configured, fetchFn });
    expect(verified).toMatchObject({ verified: true, serviceId: 'ikeja-electric', variationCode: 'prepaid', customer: { Customer_Name: 'TEST CUSTOMER' } });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://sandbox.vtpass.com/api/merchant-verify');
    expect(JSON.parse(String(init.body))).toEqual({ billersCode: '1111111111111', serviceID: 'ikeja-electric', type: 'prepaid' });
  });

  it('rejects a biller that VTPass cannot verify', async () => {
    const fetchFn = vi.fn(async () => jsonResponse({ code: '011', response_description: 'INVALID ARGUMENTS', content: { WrongBillersCode: true } }));
    await expect(verifyVtpassCustomer({ serviceType: 'ELECTRICITY', productCode: 'IKEDC:prepaid', destination: 'bad-meter' }, { loadConfig: async () => configured, fetchFn })).rejects.toThrow(/could not verify|invalid arguments/i);
  });

  it('requeries with the original request id and POST credentials', async () => {
    const fetchFn = vi.fn(async () => jsonResponse({ code: '001', requestId: 'R1', content: { transactions: { status: 'delivered' } } }));
    const provider = createVtpassProvider({ loadConfig: async () => configured, fetchFn });
    expect((await provider.checkStatus('R1')).status).toBe('SUCCESS');
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://sandbox.vtpass.com/api/requery');
    expect(JSON.parse(String(init.body))).toEqual({ request_id: 'R1' });
    expect(init.headers).toMatchObject({ 'secret-key': 'SK_test' });
  });

  it('fails closed when disabled or credentials are incomplete', async () => {
    const provider = createVtpassProvider({ loadConfig: async () => ({ ...configured, enabled: false }) });
    expect(await provider.isConfigured()).toBe(false);
    await expect(provider.purchase(purchase())).rejects.toThrow(/disabled|incomplete/i);
  });

  it('uses GET public-key auth for balance and variation discovery', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ code: 1, contents: { balance: 1081.82 } }))
      .mockResolvedValueOnce(jsonResponse({ response_description: '000', content: { variations: [{ variation_code: 'mtn-1gb' }] } }));
    expect(await getVtpassBalance({ loadConfig: async () => configured, fetchFn })).toBe(1081.82);
    expect(await listVtpassVariations('mtn-data', { loadConfig: async () => configured, fetchFn })).toEqual([{ variation_code: 'mtn-1gb' }]);
    for (const [, init] of fetchFn.mock.calls) {
      expect(init.method).toBe('GET');
      expect(init.headers).toMatchObject({ 'api-key': 'api-test', 'public-key': 'PK_test' });
      expect(init.headers).not.toHaveProperty('secret-key');
    }
  });
});
