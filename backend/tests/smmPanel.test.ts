import { describe, it, expect } from 'vitest';
import {
  applyRateMarkup,
  chargeForQuantity,
  isTerminalSmmStatus,
  nextSyncDelayMs,
  normalizeProviderStatus,
  normalizeSmmLink,
  parseCustomComments,
  partialRefundAmount,
  planSmmOrder,
  redactSmmPayload,
  SMM_MAX_DRIPFEED_INTERVAL_MINUTES,
  type SmmServiceRules,
} from '../src/services/smm/smmRules.js';
import { SmmProviderClient, sandboxSmmProvider } from '../src/services/smm/smmProviderClient.js';
import {
  normalizeProviderCode,
  normalizeSmmIdempotencyKey,
  providerServiceKind,
  smmChargeReference,
  smmPartialRefundReference,
  smmRefundReference,
} from '../src/services/smmPanel.service.js';

const defaultService: SmmServiceRules = {
  kind: 'DEFAULT', rate: 250, minQuantity: 100, maxQuantity: 100_000, dripfeed: true, isEnabled: true,
};

describe('smm panel: rate-per-1000 pricing', () => {
  it('charges rate × quantity ÷ 1000 and never rounds below cost', () => {
    expect(chargeForQuantity(250, 1000)).toBe(250);
    expect(chargeForQuantity(250, 10_000)).toBe(2500);
    expect(chargeForQuantity(1.5, 100)).toBe(0.15);
    // 3.33 * 101 / 1000 = 0.33633 -> rounds UP to the kobo, never down.
    expect(chargeForQuantity(3.33, 101)).toBe(0.34);
  });

  it('rejects a non-positive rate or quantity instead of charging zero', () => {
    expect(() => chargeForQuantity(0, 1000)).toThrow(/rate must be a positive/i);
    expect(() => chargeForQuantity(250, 0)).toThrow(/quantity must be a positive/i);
    expect(() => chargeForQuantity(250, 10.5)).toThrow(/whole number/i);
  });

  it('derives the customer rate from provider cost, markup and FX', () => {
    expect(applyRateMarkup(2, 0, 1)).toBe(2);
    expect(applyRateMarkup(2, 25, 1)).toBe(2.5);
    // $2.00/1000 at 20% markup, 1600 NGN/USD → ₦3,840/1000
    expect(applyRateMarkup(2, 20, 1600)).toBe(3840);
    expect(() => applyRateMarkup(-1, 10, 1)).toThrow(/non-negative/i);
    expect(() => applyRateMarkup(2, 10, 0)).toThrow(/positive/i);
  });
});

describe('smm panel: order planning (SmartPanel order-engine rules)', () => {
  it('enforces the service quantity window', () => {
    expect(planSmmOrder(defaultService, { quantity: 1000 })).toMatchObject({ quantity: 1000, charge: 250 });
    expect(() => planSmmOrder(defaultService, { quantity: 50 })).toThrow(/minimum quantity/i);
    expect(() => planSmmOrder(defaultService, { quantity: 200_000 })).toThrow(/maximum quantity/i);
    expect(() => planSmmOrder({ ...defaultService, isEnabled: false }, { quantity: 1000 })).toThrow(/not currently available/i);
  });

  it('derives quantity from the comment count for custom-comments services', () => {
    const service: SmmServiceRules = { ...defaultService, kind: 'CUSTOM_COMMENTS', minQuantity: 1 };
    const plan = planSmmOrder(service, { quantity: 9999, comments: 'nice one\n\n  great post  \nlove it' });
    // The client-sent quantity is ignored — three comments means three units.
    expect(plan.quantity).toBe(3);
    expect(plan.comments).toEqual(['nice one', 'great post', 'love it']);
    expect(plan.charge).toBe(chargeForQuantity(250, 3));
    expect(() => planSmmOrder(service, { comments: '   \n  ' })).toThrow(/at least one comment/i);
  });

  it('sells a package as one indivisible unit', () => {
    const plan = planSmmOrder({ ...defaultService, kind: 'PACKAGE' }, { quantity: 5000 });
    expect(plan.quantity).toBe(1);
    expect(plan.charge).toBe(chargeForQuantity(250, 1));
  });

  it('bills drip-feed as runs × per-run quantity and bounds the interval at 24h', () => {
    const plan = planSmmOrder(defaultService, { quantity: 1000, dripfeed: true, runs: 10, interval: 60 });
    expect(plan.quantity).toBe(10_000);
    expect(plan.providerQuantity).toBe(1000); // the provider receives the PER-RUN quantity
    expect(plan.charge).toBe(chargeForQuantity(250, 10_000));
    expect(() => planSmmOrder(defaultService, { quantity: 1000, dripfeed: true, runs: 1, interval: 60 })).toThrow(/runs must be/i);
    expect(() => planSmmOrder(defaultService, {
      quantity: 1000, dripfeed: true, runs: 10, interval: SMM_MAX_DRIPFEED_INTERVAL_MINUTES + 1,
    })).toThrow(/interval must be between 1 and 1440/i);
    expect(() => planSmmOrder({ ...defaultService, dripfeed: false }, { quantity: 1000, dripfeed: true, runs: 10, interval: 60 }))
      .toThrow(/does not support drip-feed/i);
  });

  it('requires a full http(s) link, not a handle or phone number', () => {
    expect(normalizeSmmLink(' https://instagram.com/wmpc ')).toBe('https://instagram.com/wmpc');
    expect(() => normalizeSmmLink('@wmpc')).toThrow(/full http\(s\) URL/i);
    expect(() => normalizeSmmLink('')).toThrow(/required/i);
  });

  it('parses comments defensively', () => {
    expect(parseCustomComments('a\r\nb\n\n c ')).toEqual(['a', 'b', 'c']);
    expect(parseCustomComments(undefined)).toEqual([]);
  });
});

describe('smm panel: provider status machine', () => {
  it('maps the messy provider vocabulary onto WMPC statuses', () => {
    expect(normalizeProviderStatus('Completed')).toBe('COMPLETED');
    expect(normalizeProviderStatus('success')).toBe('COMPLETED');
    expect(normalizeProviderStatus('In progress')).toBe('IN_PROGRESS');
    expect(normalizeProviderStatus('inprogress')).toBe('IN_PROGRESS');
    expect(normalizeProviderStatus('Partial')).toBe('PARTIAL');
    expect(normalizeProviderStatus('Cancelled')).toBe('CANCELED');
    expect(normalizeProviderStatus('Canceled')).toBe('CANCELED');
    expect(normalizeProviderStatus('Refunded')).toBe('REFUNDED');
    expect(normalizeProviderStatus('Error')).toBe('FAILED');
  });

  it('never invents a terminal state from an unknown status', () => {
    // An unknown/awaiting/paused status must keep the order polling rather
    // than silently completing (money released) or refunding it.
    for (const raw of ['Awaiting', 'Paused', 'weird-new-status', '', null, undefined]) {
      expect(normalizeProviderStatus(raw)).toBe('PROCESSING');
    }
    expect(isTerminalSmmStatus('PROCESSING')).toBe(false);
    expect(isTerminalSmmStatus('COMPLETED')).toBe(true);
    expect(isTerminalSmmStatus('REFUNDED')).toBe(true);
  });

  it('backs the status sweep off exponentially and caps at one hour', () => {
    expect(nextSyncDelayMs(0)).toBe(60_000);
    expect(nextSyncDelayMs(1)).toBe(120_000);
    expect(nextSyncDelayMs(3)).toBe(480_000);
    expect(nextSyncDelayMs(50)).toBe(60 * 60 * 1000);
  });

  it('refunds only the undelivered part of a partial delivery, rounded down', () => {
    expect(partialRefundAmount(1000, 10_000, 2500)).toBe(250);
    expect(partialRefundAmount(1000, 10_000, 0)).toBe(0);
    // A provider over-reporting `remains` can never refund more than charged.
    expect(partialRefundAmount(1000, 10_000, 99_999)).toBe(1000);
    expect(partialRefundAmount(0.05, 3, 1)).toBe(0.01);
  });
});

describe('smm panel: provider client contract', () => {
  const credentials = { code: 'TEST', apiUrl: 'https://provider.example/api/v2', apiKey: 'k-123', timeoutMs: 5000, isSandbox: false };

  it('builds the standard form-encoded SMM API payload', () => {
    const client = new SmmProviderClient(credentials);
    const body = client.buildBody('add', { service: '101', link: 'https://x.test/p', quantity: 1000, runs: undefined });
    expect(body.get('key')).toBe('k-123');
    expect(body.get('action')).toBe('add');
    expect(body.get('service')).toBe('101');
    expect(body.get('quantity')).toBe('1000');
    expect(body.has('runs')).toBe(false); // empty params are dropped, not sent as ""
  });

  it('refuses to put an API key on a plaintext http connection', async () => {
    const client = new SmmProviderClient({ ...credentials, apiUrl: 'http://provider.example/api/v2' });
    await expect(client.balance()).rejects.toThrow(/must use https/i);
  });

  it('surfaces a provider error object instead of treating it as success', async () => {
    const fetchFn = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ error: 'Incorrect service ID' }) });
    const client = new SmmProviderClient(credentials, fetchFn);
    await expect(client.addOrder({ requestId: 'SMM-1', service: '1', link: 'https://x.test/p', quantity: 100 }))
      .rejects.toThrow(/Incorrect service ID/i);
  });

  it('normalizes a provider service list into the internal catalog shape', async () => {
    const fetchFn = async () => ({
      ok: true, status: 200,
      text: async () => JSON.stringify([
        { service: '11', name: 'IG Followers', category: 'Instagram', rate: '1.20', min: '50', max: '10000', type: 'Default', dripfeed: '1', refill: 'true', cancel: '0' },
        { service: '', name: 'broken', rate: '1' },
      ]),
    });
    const services = await new SmmProviderClient(credentials, fetchFn).services();
    expect(services).toHaveLength(1); // the id-less row is dropped, not imported
    expect(services[0]).toMatchObject({ service: '11', rate: 1.2, min: 50, max: 10_000, dripfeed: true, refill: true, cancel: false });
  });

  it('rejects an order the provider accepted without an order id', async () => {
    const fetchFn = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ ok: true }) });
    await expect(new SmmProviderClient(credentials, fetchFn).addOrder({ requestId: 'SMM-2', service: '1', link: 'https://x.test/p', quantity: 100 }))
      .rejects.toThrow(/without returning an order id/i);
  });

  it('runs a deterministic sandbox so a retry never double-orders', async () => {
    const client = new SmmProviderClient({ ...credentials, isSandbox: true });
    const first = await client.addOrder({ requestId: 'SMM-42', service: '1', link: 'https://x.test/p', quantity: 100 });
    const retry = await client.addOrder({ requestId: 'SMM-42', service: '1', link: 'https://x.test/p', quantity: 100 });
    expect(first.providerOrderId).toBe('SBX-SMM-42');
    expect(retry.providerOrderId).toBe(first.providerOrderId);
    const catalog = await sandboxSmmProvider.services('TEST');
    expect(catalog.length).toBeGreaterThan(5);
    expect(new Set(catalog.map((s) => s.service)).size).toBe(catalog.length); // unique ids
  });
});

describe('smm panel: money references and inputs', () => {
  it('uses one deterministic wallet reference per money movement', () => {
    expect(smmChargeReference(7)).toBe('SMM-7');
    expect(smmRefundReference(7)).toBe('SMM-REFUND-7');
    expect(smmPartialRefundReference(7)).toBe('SMM-PARTIAL-7');
    // Distinct namespaces — a refund can never collide with the charge.
    expect(new Set([smmChargeReference(7), smmRefundReference(7), smmPartialRefundReference(7)]).size).toBe(3);
  });

  it('accepts only bounded URL-safe idempotency keys', () => {
    expect(normalizeSmmIdempotencyKey(' smm:order-123 ')).toBe('smm:order-123');
    expect(() => normalizeSmmIdempotencyKey('short')).toThrow(/8–128/);
    expect(() => normalizeSmmIdempotencyKey('has spaces here')).toThrow(/URL-safe/);
  });

  it('normalizes provider codes and service kinds', () => {
    expect(normalizeProviderCode(' peak smm ')).toBe('PEAK_SMM');
    expect(() => normalizeProviderCode('x')).toThrow(/2–40/);
    expect(providerServiceKind('Custom Comments')).toBe('CUSTOM_COMMENTS');
    expect(providerServiceKind('Package')).toBe('PACKAGE');
    expect(providerServiceKind('Subscriptions')).toBe('SUBSCRIPTIONS');
    expect(providerServiceKind('Default')).toBe('DEFAULT');
    expect(providerServiceKind(undefined)).toBe('DEFAULT');
  });

  it('redacts provider credentials from anything it may persist or log', () => {
    expect(redactSmmPayload({ key: 'secret', action: 'add', nested: { api_key: 'x', link: 'https://x.test' } })).toEqual({
      key: '[REDACTED]', action: 'add', nested: { api_key: '[REDACTED]', link: 'https://x.test' },
    });
  });
});
