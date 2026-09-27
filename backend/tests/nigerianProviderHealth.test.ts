import { describe, it, expect } from 'vitest';
import {
  certificationSummary, certifyPlatform, certifyProvider, healthPeriodKey, healthSeverity,
  rollupProviderHealth, type OrderOutcomeSample,
} from '../src/services/nigeria-providers/health.js';
import { classifyProviderError } from '../src/services/nigerianService.service.js';
import { sandboxProvider } from '../src/services/nigeria-providers/sandbox.provider.js';

// Provider health feed (§15), go-live certification (§13) and the top-up /
// refund capabilities (§14).

function sample(partial: Partial<OrderOutcomeSample> = {}): OrderOutcomeSample {
  return { provider: 'VTPASS', status: 'SUCCESS', latencyMs: 500, createdAt: new Date('2026-08-19T14:05:00Z'), ...partial };
}

describe('nigerian providers: health rollup', () => {
  it('computes success, failure and latency per provider', () => {
    const [rollup] = rollupProviderHealth([
      sample({ status: 'SUCCESS', latencyMs: 200 }),
      sample({ status: 'SUCCESS', latencyMs: 400 }),
      sample({ status: 'FAILED', latencyMs: 600, errorCode: 'PROVIDER_ERROR' }),
    ], '2026-08-19T14:00');
    expect(rollup.provider).toBe('VTPASS');
    expect(rollup.total).toBe(3);
    expect(rollup.successRate).toBe(66.67);
    expect(rollup.failureRate).toBe(33.33);
    expect(rollup.avgLatencyMs).toBe(400);
    expect(rollup.errorTypes).toEqual([{ code: 'PROVIDER_ERROR', count: 1 }]);
  });

  it('excludes in-flight orders from the rates so a busy hour does not look broken', () => {
    const [rollup] = rollupProviderHealth([
      sample({ status: 'SUCCESS' }),
      sample({ status: 'PROCESSING' }),
      sample({ status: 'PENDING' }),
    ]);
    expect(rollup.total).toBe(3);
    expect(rollup.pending).toBe(2);
    // One settled order, and it succeeded — not 33%.
    expect(rollup.successRate).toBe(100);
  });

  it('reports 100% for a provider with no settled traffic — absence of evidence is not failure', () => {
    const [rollup] = rollupProviderHealth([sample({ status: 'PENDING', latencyMs: null })]);
    expect(rollup.successRate).toBe(100);
    expect(rollup.failureRate).toBe(0);
    expect(rollup.avgLatencyMs).toBeNull();
  });

  it('separates availability (did it answer?) from success (did it work?)', () => {
    const declined = rollupProviderHealth([
      sample({ status: 'FAILED', errorCode: 'INSUFFICIENT_FUNDS' }),
      sample({ status: 'SUCCESS' }),
    ])[0];
    // A decline is a healthy provider giving a clear answer.
    expect(declined.availability).toBe(100);
    expect(declined.successRate).toBe(50);

    const unreachable = rollupProviderHealth([
      sample({ status: 'FAILED', errorCode: 'TIMEOUT' }),
      sample({ status: 'SUCCESS' }),
    ])[0];
    expect(unreachable.availability).toBe(50);
  });

  it('groups by provider and sorts deterministically', () => {
    const rollups = rollupProviderHealth([
      sample({ provider: 'twilio' }),
      sample({ provider: 'AIRALO' }),
      sample({ provider: 'twilio' }),
    ]);
    expect(rollups.map((rollup) => rollup.provider)).toEqual(['AIRALO', 'TWILIO']);
    expect(rollups[1].total).toBe(2);
  });

  it('grades severity from the numbers the dashboard shows', () => {
    expect(healthSeverity({ successRate: 100, availability: 100, total: 10 })).toBe('ok');
    expect(healthSeverity({ successRate: 85, availability: 100, total: 10 })).toBe('degraded');
    expect(healthSeverity({ successRate: 40, availability: 100, total: 10 })).toBe('critical');
    expect(healthSeverity({ successRate: 100, availability: 80, total: 10 })).toBe('critical');
    expect(healthSeverity({ successRate: 100, availability: 100, total: 0 })).toBe('idle');
  });

  it('uses an hour-resolution UTC period key', () => {
    expect(healthPeriodKey('2026-08-19T14:37:12Z')).toBe('2026-08-19T14:00');
  });

  it('classifies adapter throws into groupable codes', () => {
    expect(classifyProviderError(new Error('The operation was aborted'))).toBe('TIMEOUT');
    expect(classifyProviderError(new Error('ECONNRESET'))).toBe('NETWORK');
    expect(classifyProviderError(new Error('1GLOBAL outcome uncertain'))).toBe('UNCERTAIN');
    expect(classifyProviderError(new Error('HTTP 401 Unauthorized'))).toBe('AUTH');
    expect(classifyProviderError(new Error('HTTP 429'))).toBe('RATE_LIMIT');
    expect(classifyProviderError(new Error('HTTP 503 upstream'))).toBe('PROVIDER_5XX');
    expect(classifyProviderError(new Error('weird'))).toBe('PROVIDER_ERROR');
  });
});

describe('nigerian providers: go-live certification', () => {
  it('blocks a provider with no credentials and no traffic', () => {
    const checks = certifyProvider({
      provider: 'VTPASS', configured: false, enabled: false, sandboxOnly: true,
      capabilities: ['AIRTIME'], health: null, lastSuccessAt: null,
    });
    const summary = certificationSummary(checks);
    expect(summary.status).toBe('BLOCKED');
    expect(checks.find((check) => check.id === 'VTPASS.credentials')?.status).toBe('BLOCKED');
    expect(checks.find((check) => check.id === 'VTPASS.traffic')?.status).toBe('BLOCKED');
    // Every blocked check must say what a human should do about it.
    for (const check of checks.filter((entry) => entry.status !== 'READY')) {
      expect(check.action, `${check.id} needs an action`).toBeTruthy();
    }
  });

  it('passes a fully configured, healthy, proven provider', () => {
    const checks = certifyProvider({
      provider: 'TWILIO', configured: true, enabled: true, sandboxOnly: false,
      capabilities: ['SMS'], health: { successRate: 99.5, availability: 100, total: 250 },
      lastSuccessAt: '2026-08-19T10:00:00Z',
    });
    expect(certificationSummary(checks).status).toBe('READY');
  });

  it('flags a sandbox-pointed provider for attention rather than passing it', () => {
    const checks = certifyProvider({
      provider: 'AIRALO', configured: true, enabled: true, sandboxOnly: true,
      capabilities: ['ESIM'], health: { successRate: 100, availability: 100, total: 5 },
      lastSuccessAt: '2026-08-19T10:00:00Z',
    });
    expect(checks.find((check) => check.id === 'AIRALO.environment')?.status).toBe('ATTENTION');
    expect(certificationSummary(checks).status).toBe('ATTENTION');
  });

  it('derives platform readiness from real configuration, not a document', () => {
    const blocked = certifyPlatform({
      nativeAiConfigured: false, streamIngestConfigured: false, objectStorageConfigured: false,
      tenantBackfillExecuted: false, stagingMigrationsVerified: false,
    });
    expect(certificationSummary(blocked).blocked).toBe(5);
    expect(blocked.every((check) => check.action)).toBe(true);

    const ready = certifyPlatform({
      nativeAiConfigured: true, streamIngestConfigured: true, objectStorageConfigured: true,
      tenantBackfillExecuted: true, stagingMigrationsVerified: true,
    });
    expect(certificationSummary(ready).status).toBe('READY');
  });

  it('lets one blocker outrank any number of passes', () => {
    const summary = certificationSummary([
      { id: 'a', label: 'a', status: 'READY', detail: '' },
      { id: 'b', label: 'b', status: 'ATTENTION', detail: '' },
      { id: 'c', label: 'c', status: 'BLOCKED', detail: '' },
    ]);
    expect(summary).toMatchObject({ status: 'BLOCKED', ready: 1, attention: 1, blocked: 1, total: 3 });
  });
});

describe('nigerian providers: top-up and refund capabilities', () => {
  it('exposes deterministic sandbox top-up and refund so the flow is exercisable offline', async () => {
    const topUp = await sandboxProvider.topUpResource!({
      orderId: 5, requestId: 'NGSVC-5', resourceId: '8991000000000000001', packageCode: 'DATA-1GB',
    });
    expect(topUp.status).toBe('SUCCESS');
    expect(topUp.externalRef).toBe('SBX-TOPUP-NGSVC-5');
    expect(topUp.fulfillment).toMatchObject({ toppedUp: true, packageCode: 'DATA-1GB' });

    const refund = await sandboxProvider.refundOrder!({
      orderId: 5, requestId: 'NGSVC-REFUND-5', externalRef: 'SBX-NGSVC-5', amount: 1000, currency: 'NGN', reason: 'test',
    });
    expect(refund.status).toBe('SUCCESS');
    expect(refund.externalRef).toBe('SBX-REFUND-NGSVC-REFUND-5'); // ref is namespaced by the caller's requestId
  });

  it('keeps the capability optional so an adapter without it fails closed', async () => {
    const { getProvider } = await import('../src/services/nigeria-providers/index.js');
    // VTPass has no top-up contract; capability routing rejects the request
    // before any wallet debit rather than pretending the call succeeded.
    expect(getProvider('VTPASS').topUpResource).toBeUndefined();
    expect(getProvider('VTPASS').refundOrder).toBeUndefined();
  });
});
