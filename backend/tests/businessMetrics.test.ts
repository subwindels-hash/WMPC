// ============================================================
// Business / financial observability metrics.
//
// The property under test is not "the numbers are right" — it is that the
// monitoring cannot lie. Specifically:
//
//   * a collector that has never run must NOT render as healthy zeros;
//   * a collection failure must degrade to the last snapshot plus a visible
//     error counter, never to an empty response or a thrown scrape;
//   * the alert rules that page on money must exist and be volume-guarded.
//
// Financial monitoring that goes quiet when it breaks is worse than none,
// because a flat green line is read as "no problems".
// ============================================================

import { beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  renderBusinessMetrics,
  getBusinessMetricsSnapshot,
  resetBusinessMetricsCache,
  PAYMENT_WINDOW_MINUTES,
  type BusinessMetricsSnapshot,
} from '../src/services/businessMetrics.service.js';

const root = path.resolve(__dirname, '../..');
const NOW = Date.parse('2026-09-27T12:00:00.000Z');

function snapshot(overrides: Partial<BusinessMetricsSnapshot> = {}): BusinessMetricsSnapshot {
  return {
    collectedAtMs: NOW,
    payments: { windowMinutes: PAYMENT_WINDOW_MINUTES, succeeded: 90, failed: 10, pending: 3, failureRatePct: 10 },
    settlements: { stuck: 0, failed: 0, onHold: 0, oldestUnpaidAgeSeconds: 0 },
    refunds: { pending: 2, agedBeyondPromise: 0, oldestPendingAgeSeconds: 3600 },
    orders: { awaitingFulfilment: 5, agedBeyondPromise: 0 },
    providers: [{ provider: 'PAYSTACK', successRate: 99.5, availability: 100 }],
    alerts: { activeBySeverity: { CRITICAL: 0, HIGH: 2 } },
    support: { openTickets: 4 },
    ...overrides,
  };
}

function metric(text: string, name: string): number | undefined {
  const line = text.split('\n').find((row) => row.startsWith(`${name} `));
  return line ? Number(line.slice(name.length + 1)) : undefined;
}

beforeEach(() => resetBusinessMetricsCache());

describe('business metrics exposition', () => {
  it('emits staleness and error metrics even when nothing has ever been collected', () => {
    const text = renderBusinessMetrics(null, { now: NOW, errors: 2 });
    expect(metric(text, 'wmpc_business_metrics_stale')).toBe(1);
    expect(metric(text, 'wmpc_business_metrics_age_seconds')).toBe(-1);
    expect(metric(text, 'wmpc_business_metrics_collection_errors_total')).toBe(2);
    // Crucially it must NOT publish zeroed business gauges, which would read
    // as "no failed payments, no stuck settlements" — a false all-clear.
    expect(text).not.toContain('wmpc_payment_failure_rate');
    expect(text).not.toContain('wmpc_settlements_stuck');
  });

  it('renders every commerce gauge from a fresh snapshot', () => {
    const text = renderBusinessMetrics(snapshot(), { now: NOW });
    expect(metric(text, 'wmpc_business_metrics_stale')).toBe(0);
    expect(metric(text, 'wmpc_business_metrics_age_seconds')).toBe(0);
    expect(metric(text, 'wmpc_payment_failure_rate')).toBe(10);
    expect(text).toContain('wmpc_payments_total{outcome="succeeded"} 90');
    expect(text).toContain('wmpc_payments_total{outcome="failed"} 10');
    expect(text).toContain('wmpc_provider_availability{provider="PAYSTACK"} 100');
    expect(text).toContain('wmpc_operational_alerts_active{severity="CRITICAL"} 0');
    expect(metric(text, 'wmpc_support_tickets_open')).toBe(4);
  });

  it('marks an old snapshot stale rather than presenting it as current', () => {
    const old = snapshot({ collectedAtMs: NOW - 10 * 60_000 });
    const text = renderBusinessMetrics(old, { now: NOW });
    expect(metric(text, 'wmpc_business_metrics_stale')).toBe(1);
    expect(metric(text, 'wmpc_business_metrics_age_seconds')).toBe(600);
    // The last known values are still published so an operator can see what
    // the platform looked like when monitoring was last trustworthy.
    expect(metric(text, 'wmpc_payment_failure_rate')).toBe(10);
  });

  it('escapes provider labels so a hostile name cannot corrupt exposition', () => {
    const text = renderBusinessMetrics(snapshot({
      providers: [{ provider: 'EVIL"\nwmpc_fake_metric 1', successRate: 50, availability: 50 }],
    }), { now: NOW });
    expect(text).not.toContain('\nwmpc_fake_metric 1');
    expect(text).toContain('EVIL\\"');
  });
});

describe('business metrics collection resilience', () => {
  it('caches within the TTL and does not re-query per scrape', async () => {
    let calls = 0;
    const collector = async (now: number) => { calls += 1; return snapshot({ collectedAtMs: now }); };
    await getBusinessMetricsSnapshot(NOW, collector);
    await getBusinessMetricsSnapshot(NOW + 1_000, collector);
    await getBusinessMetricsSnapshot(NOW + 5_000, collector);
    expect(calls).toBe(1);
  });

  it('serves the previous snapshot and counts the error when collection fails', async () => {
    const good = async (now: number) => snapshot({ collectedAtMs: now });
    await getBusinessMetricsSnapshot(NOW, good);

    const failing = async () => { throw new Error('database unreachable'); };
    const result = await getBusinessMetricsSnapshot(NOW + 60_000, failing);

    expect(result.errors).toBe(1);
    expect(result.lastError).toContain('database unreachable');
    expect(result.snapshot?.collectedAtMs).toBe(NOW);

    // One failed collection must not immediately declare the platform blind —
    // that would page on a single transient blip. The error counter rises
    // straight away, and staleness only trips once the snapshot has aged past
    // the tolerance window (4 cache intervals).
    const soon = renderBusinessMetrics(result.snapshot, { now: NOW + 60_000, errors: result.errors });
    expect(metric(soon, 'wmpc_business_metrics_stale')).toBe(0);
    expect(metric(soon, 'wmpc_business_metrics_age_seconds')).toBe(60);
    expect(metric(soon, 'wmpc_business_metrics_collection_errors_total')).toBe(1);

    // Sustained failure must become visible rather than serving an ageing
    // financial picture as if it were current.
    const later = renderBusinessMetrics(result.snapshot, { now: NOW + 10 * 60_000, errors: result.errors });
    expect(metric(later, 'wmpc_business_metrics_stale')).toBe(1);
    expect(metric(later, 'wmpc_business_metrics_age_seconds')).toBe(600);
  });

  it('never throws out of the snapshot accessor when the collector rejects', async () => {
    const failing = async () => { throw new Error('boom'); };
    await expect(getBusinessMetricsSnapshot(NOW, failing)).resolves.toMatchObject({ snapshot: null, errors: 1 });
    const text = renderBusinessMetrics(null, { now: NOW, errors: 1 });
    expect(metric(text, 'wmpc_business_metrics_stale')).toBe(1);
  });
});

describe('commerce alert rules', () => {
  const rules = fs.readFileSync(path.join(root, 'infra/observability/prometheus/rules/wmpc-alerts.yml'), 'utf8');

  it('pages on commercial failure, not only infrastructure failure', () => {
    for (const alert of [
      'WmpcPaymentFailureRateHigh', 'WmpcPaymentsAllFailing', 'WmpcSettlementsStuck', 'WmpcSettlementFailures',
      'WmpcRefundBacklogAging', 'WmpcFulfilmentBacklogAging', 'WmpcProviderDegraded', 'WmpcProviderOutage',
      'WmpcCriticalOperationalAlerts',
    ]) {
      expect(rules, `${alert} missing`).toContain(`alert: ${alert}`);
    }
  });

  it('guards the payment failure rate against low-volume false pages', () => {
    const line = rules.split('\n').find((row) => row.includes('wmpc_payment_failure_rate >'));
    expect(line).toBeDefined();
    expect(line).toContain('wmpc_payments_total');
    expect(line).toMatch(/>=\s*10/);
  });

  it('alerts when the business metric collector itself goes blind', () => {
    expect(rules).toContain('alert: WmpcBusinessMetricsStale');
    expect(rules).toContain('wmpc_business_metrics_stale == 1');
    expect(rules).toContain('alert: WmpcBusinessMetricsCollectionFailing');
  });

  it('routes money alerts to accountable teams', () => {
    const commerce = rules.slice(rules.indexOf('name: wmpc-commerce'), rules.indexOf('name: wmpc-observability-integrity'));
    for (const team of ['payments', 'finance-operations', 'customer-operations', 'integrations']) {
      expect(commerce).toContain(`team: ${team}`);
    }
  });
});
