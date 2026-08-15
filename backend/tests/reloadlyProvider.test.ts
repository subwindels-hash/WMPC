import { expect, describe, it } from 'vitest';
import { createReloadlyProvider } from '../src/services/nigeria-providers/reloadly.provider.js';
import { reloadlyEndpoints } from '../src/services/nigeria-providers/reloadly.config.js';

// ---------------------------------------------------------------------------
// Reloadly-style international airtime adapter (session 35): validation,
// deterministic sandbox fulfilment, idempotent provider references, and the
// live-contract shape (auth → topups) exercised with a mocked transport.
// ---------------------------------------------------------------------------

function errOf(e: unknown) { return (e ?? {}) as { status?: number; code?: string; message?: string }; }

describe('Reloadly international airtime adapter', () => {
  it('validates E.164 destinations and rejects unsupported service types', async () => {
    const provider = createReloadlyProvider();
    expect(() => provider.validatePurchase!({
      orderId: 1, requestId: 'R1', requestedAt: new Date(),
      serviceType: 'AIRTIME', destination: '+2348012345678', amount: 5, currency: 'USD',
    })).toThrowError(/does not support/);
    expect(() => provider.validatePurchase!({
      orderId: 1, requestId: 'R1', requestedAt: new Date(),
      serviceType: 'INTERNATIONAL_AIRTIME', destination: '08012345', amount: 5, currency: 'USD',
    })).toThrowError(/E\.164/);
  });

  it('sandbox purchases succeed deterministically with the WMPC request id in the reference', async () => {
    const provider = createReloadlyProvider({
      loadConfig: async () => ({ enabled: true, environment: 'sandbox', clientId: '', clientSecret: '', timeoutMs: 10_000, configured: false }),
    });
    const a = await provider.purchase({
      orderId: 7, requestId: 'NGSVC-7', requestedAt: new Date(),
      serviceType: 'INTERNATIONAL_AIRTIME', destination: '+447911123456', productCode: 'INTERNATIONAL', amount: 10, currency: 'USD',
    });
    const b = await provider.purchase({
      orderId: 7, requestId: 'NGSVC-7', requestedAt: new Date(),
      serviceType: 'INTERNATIONAL_AIRTIME', destination: '+447911123456', productCode: 'INTERNATIONAL', amount: 10, currency: 'USD',
    });
    expect(a.status).toBe('SUCCESS');
    expect(a.externalRef).toBe('RLX-SBX-NGSVC-7');
    expect(a.externalRef).toBe(b.externalRef); // idempotent by request id
    const polled = await provider.checkStatus!(a.externalRef!);
    expect(polled.status).toBe('SUCCESS');
  });

  it('live mode speaks the Reloadly contract and maps transport failures to PROCESSING', async () => {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    const fetchMock = async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url.includes('/oauth/token')) {
        return new Response(JSON.stringify({ access_token: 'tok-123', token_type: 'Bearer', expires_in: 3600 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.includes('/topups')) {
        return new Response(JSON.stringify({ transactionId: 90210, status: 'SUCCESSFUL', recipientPhone: { number: '7911123456' } }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response('{}', { status: 200 });
    };
    const provider = createReloadlyProvider({
      fetch: fetchMock,
      loadConfig: async () => ({ enabled: true, environment: 'live', clientId: 'cid', clientSecret: 'csec', timeoutMs: 10_000, configured: true }),
    });
    const result = await provider.purchase({
      orderId: 9, requestId: 'NGSVC-9', requestedAt: new Date(),
      serviceType: 'INTERNATIONAL_AIRTIME', destination: '+447911123456', productCode: '10', amount: 5, currency: 'USD',
    });
    expect(result.status).toBe('SUCCESS');
    expect(result.externalRef).toBe('90210');
    expect(calls.some((c) => c.url.includes('/oauth/token'))).toBe(true);
    const topup = calls.find((c) => c.url.endsWith('/topups'));
    expect(topup).toBeDefined();
    expect((topup!.body as { customIdentifier?: string }).customIdentifier).toBe('NGSVC-9'); // idempotency forwarding

    // Transport failure → PROCESSING/uncertain for the reconciliation sweep.
    const broken = createReloadlyProvider({
      fetch: async () => { throw new Error('network down'); },
      loadConfig: async () => ({ enabled: true, environment: 'live', clientId: 'cid', clientSecret: 'csec', timeoutMs: 10_000, configured: true }),
    });
    const failed = await broken.purchase({
      orderId: 10, requestId: 'NGSVC-10', requestedAt: new Date(),
      serviceType: 'INTERNATIONAL_AIRTIME', destination: '+447911123456', productCode: '10', amount: 5, currency: 'USD',
    });
    expect(failed.status).toBe('PROCESSING');
    expect(failed.externalRef).toMatch(/^RLX-UNCERTAIN-/);
    expect(failed.raw?.transportUncertain).toBe(true);
  });

  it('exposes sandbox and live endpoints for the configured environment', () => {
    expect(reloadlyEndpoints('sandbox').topups).toContain('sandbox');
    expect(reloadlyEndpoints('live').topups).toContain('https://topups.reloadly.com');
  });
});
