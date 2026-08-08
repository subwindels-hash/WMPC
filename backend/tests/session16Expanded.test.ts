import { describe, it, expect } from 'vitest';
import { validateErpConfig, mapFields, resolveConflict, retryWithBackoff, buildErpPayload, parseErpResponse } from '../src/services/erpIntegration.service.js';
import { buildCustomerTimeline, calculateLTV, calculateChurnRisk, autoSegmentRFM, aiCustomerScore, suggestCampaign, identifyUpsell } from '../src/services/customer360.service.js';
import { classifyData, evaluateRetention, checkResidency, maskField, anonymize, qualityScore, generateComplianceReport } from '../src/services/dataGovernance.service.js';
import { calculateRpoRto, verifyBackup, planDrDrill, haStatus } from '../src/services/backupRecovery.service.js';
import { aggregateMetrics, traceDuration, buildDependencyMap, healthCheckStatus, performanceP95, groupErrors, detectAnomaly, correlateIncidents, ingestLog } from '../src/services/observability.service.js';
import { isQuietHours, shouldDeliverPriority, optimalChannel, deliveryRetryBackoff } from '../src/services/notificationCenter.service.js';
import { rolloutPercentage, canaryTraffic, evaluateAccessibility, calculateCarbonFootprint, esgScore, killSwitchActive } from '../src/services/featureManagement.service.js';

describe('erp integration', () => {
  it('validateErpConfig', () => {
    expect(validateErpConfig({ endpoint: 'https://api.sap.com' }).ok).toBe(true);
    expect(validateErpConfig({ endpoint: 'invalid' }).ok).toBe(false);
    expect(validateErpConfig({} as any).ok).toBe(false);
  });
  it('mapFields with transformation', () => {
    const source = { name: 'test', price: 100 };
    const rules = [
      { source_field: 'name', target_field: 'product_name', transformation: { type: 'uppercase' } },
      { source_field: 'price', target_field: 'unit_price', transformation: { type: 'multiply', formula: '2' } },
    ];
    const mapped = mapFields(source, rules as any);
    expect(mapped.product_name).toBe('TEST');
    expect(mapped.unit_price).toBe(200);
  });
  it('resolveConflict', () => {
    expect(resolveConflict({ a: 1 }, { b: 2 }, 'local_wins')).toEqual({ a: 1 });
    expect(resolveConflict({ a: 1 }, { b: 2 }, 'remote_wins')).toEqual({ b: 2 });
    expect((resolveConflict({ a: 1 }, { b: 2 }, 'manual') as any).needs_manual).toBe(true);
  });
  it('retryWithBackoff exponential', () => {
    expect(retryWithBackoff(0, 1000)).toBeGreaterThanOrEqual(1000);
    expect(retryWithBackoff(1, 1000)).toBeGreaterThan(1000);
  });
  it('buildErpPayload', () => {
    const p = buildErpPayload('inventory', { id: 1 });
    expect(p.entity_type).toBe('inventory');
  });
  it('parseErpResponse', () => {
    expect(parseErpResponse({ status: 200, data: { ok: true } }).success).toBe(true);
    expect(parseErpResponse({ status: 500, data: null, error: 'fail' }).success).toBe(false);
  });
});

describe('customer 360', () => {
  it('buildCustomerTimeline sorts', () => {
    const events = [{ type: 'purchase', date: '2026-08-02' }, { type: 'view', date: '2026-08-01' }];
    const sorted = buildCustomerTimeline(events as any);
    expect(sorted[0].type).toBe('view');
  });
  it('calculateLTV', () => {
    expect(calculateLTV([{ total: 1000, date: '2026-01-01' }, { total: 2000, date: '2026-02-01' }], 2)).toBe(18000);
  });
  it('calculateChurnRisk', () => {
    const low = calculateChurnRisk(10, 30, 5);
    const high = calculateChurnRisk(90, 30, 2);
    expect(low.level).toBe('LOW');
    expect(high.level).toBe('HIGH');
  });
  it('autoSegmentRFM Champions', () => {
    const seg = autoSegmentRFM(10, 25, 120000);
    expect(seg.segment).toBe('Champions');
  });
  it('aiCustomerScore', () => {
    expect(aiCustomerScore({ ltv: 100000, churnRisk: 10, satisfaction: 5, loyaltyPoints: 1000, supportTickets: 0 })).toBeGreaterThan(80);
  });
  it('suggestCampaign winback for high churn', () => {
    expect(suggestCampaign('HIGH', 'At Risk', 1000).campaignType).toBe('winback');
  });
  it('identifyUpsell top category', () => {
    const upsell = identifyUpsell([{ category: 'electronics', total: 1000 }, { category: 'fashion', total: 500 }]);
    expect(upsell?.category).toBe('electronics');
  });
});

describe('data governance', () => {
  it('classifyData email', () => {
    const c = classifyData('email', 'test@example.com');
    expect(c.pii_type).toBe('email');
    expect(c.confidence).toBeGreaterThan(90);
  });
  it('evaluateRetention', () => {
    const old = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000);
    expect(evaluateRetention('orders', old, { retention_days: 365, action: 'archive' }).shouldAct).toBe(true);
  });
  it('checkResidency violation', () => {
    const rules = [{ entity_type: 'orders', country_code: 'NG', is_allowed: false }];
    expect(checkResidency('orders', 'NG', rules as any).allowed).toBe(false);
  });
  it('maskField partial', () => {
    expect(maskField('1234567890', 'partial')).toContain('**');
  });
  it('anonymize', () => {
    const a = anonymize('test@example.com');
    expect(a.original_hash).toBeDefined();
    expect(a.anonymized).toContain('anon_');
  });
  it('qualityScore', () => {
    expect(qualityScore({ completeness: 0.9, accuracy: 0.9, consistency: 0.9, timeliness: 0.9 })).toBeGreaterThan(0.8);
  });
  it('generateComplianceReport', () => {
    const report = generateComplianceReport('GDPR', [{ control: 'c1', status: 'COMPLIANT' }, { control: 'c2', status: 'COMPLIANT' }, { control: 'c3', status: 'COMPLIANT' }, { control: 'c4', status: 'NON_COMPLIANT' }]);
    expect(report.status).toBe('PARTIAL');
  });
});

describe('backup & recovery', () => {
  it('calculateRpoRto', () => {
    const last = new Date(Date.now() - 60 * 60 * 1000);
    const r = calculateRpoRto(last);
    expect(r.rpoMinutes).toBeGreaterThanOrEqual(60);
  });
  it('verifyBackup', () => {
    expect(verifyBackup('abc', 'abc').ok).toBe(true);
    expect(verifyBackup('abc', 'def').ok).toBe(false);
  });
  it('planDrDrill', () => {
    const plan = planDrDrill('failover', new Date(Date.now() - 100 * 24 * 60 * 60 * 1000));
    expect(plan.shouldTest).toBe(true);
  });
  it('haStatus healthy', () => {
    expect(haStatus([100, 200, 150]).status).toBe('HEALTHY');
    // 90% uptime (9 healthy out of 10) + avg <500 => DEGRADED (uptime <99)
    expect(haStatus([100, 100, 100, 100, 100, 100, 100, 100, 100, 600]).status).toBe('DEGRADED');
  });
});

describe('observability', () => {
  it('aggregateMetrics', () => {
    const agg = aggregateMetrics([{ value: 100 }, { value: 200 }]);
    expect(agg.avg).toBe(150);
    expect(agg.count).toBe(2);
  });
  it('traceDuration', () => {
    const start = new Date(Date.now() - 1000);
    expect(traceDuration(start)).toBeGreaterThanOrEqual(1000);
  });
  it('buildDependencyMap', () => {
    const calls = [{ from: 'api', to: 'db', latency: 100 }, { from: 'api', to: 'db', latency: 200, error: true }];
    const map = buildDependencyMap(calls as any);
    expect(map[0].call_count).toBe(2);
    expect(map[0].error_rate).toBe(50);
  });
  it('healthCheckStatus', () => {
    expect(healthCheckStatus(100, 0)).toBe('UP');
    expect(healthCheckStatus(600, 0)).toBe('DEGRADED');
    expect(healthCheckStatus(100, 15)).toBe('DOWN');
  });
  it('performanceP95', () => {
    expect(performanceP95([100, 200, 300, 400, 500])).toBe(500);
  });
  it('groupErrors', () => {
    const grouped = groupErrors([{ message: 'err', type: 'DB' }, { message: 'err', type: 'DB' }]);
    expect(grouped[0].count).toBe(2);
  });
  it('detectAnomaly', () => {
    expect(detectAnomaly(100, 150, 30).isAnomaly).toBe(true);
    expect(detectAnomaly(100, 105, 30).isAnomaly).toBe(false);
  });
  it('correlateIncidents same service', () => {
    const now = new Date();
    const incidents = [{ id: 1, service: 'api', error: 'timeout', timestamp: now }, { id: 2, service: 'api', error: 'timeout', timestamp: new Date(now.getTime() + 1000) }];
    expect(correlateIncidents(incidents as any).correlationScore).toBeGreaterThan(80);
  });
  it('ingestLog valid level', () => {
    const log = ingestLog('api', 'INVALID', 'test');
    expect(log.level).toBe('INFO');
  });
});

describe('notification center', () => {
  it('isQuietHours overnight', () => {
    const date = new Date(); date.setHours(23, 0, 0, 0);
    expect(isQuietHours(date, { start: '22:00', end: '07:00' })).toBe(true);
    date.setHours(12, 0, 0, 0);
    expect(isQuietHours(date, { start: '22:00', end: '07:00' })).toBe(false);
  });
  it('shouldDeliverPriority', () => {
    expect(shouldDeliverPriority('LOW', 'HIGH')).toBe(true);
    expect(shouldDeliverPriority('HIGH', 'LOW')).toBe(false);
  });
  it('optimalChannel picks highest open rate', () => {
    expect(optimalChannel([{ channel: 'email', enabled: true }, { channel: 'sms', enabled: true }], { email: 0.2, sms: 0.5 })).toBe('sms');
  });
  it('deliveryRetryBackoff exponential', () => {
    expect(deliveryRetryBackoff(0, 1000)).toBeGreaterThanOrEqual(1000);
    expect(deliveryRetryBackoff(1, 1000)).toBeGreaterThan(1000);
  });
});

describe('feature management', () => {
  it('rolloutPercentage deterministic', () => {
    const inRollout = rolloutPercentage(123, 'flag1', 50);
    expect(typeof inRollout).toBe('boolean');
  });
  it('canaryTraffic split', () => {
    expect(canaryTraffic(100, 10)).toEqual({ canary: 10, control: 90 });
  });
  it('evaluateAccessibility fail on critical', () => {
    const result = evaluateAccessibility([{ impact: 'critical' }]);
    expect(result.status).toBe('FAIL');
    expect(result.score).toBeLessThan(100);
  });
  it('calculateCarbonFootprint', () => {
    const cf = calculateCarbonFootprint({ distanceKm: 100, weightKg: 10, transportMode: 'truck', packagingMaterial: 'recycled' });
    expect(cf.co2eKg).toBeGreaterThan(0);
  });
  it('esgScore leader', () => {
    expect(esgScore(90, 85, 95).level).toBe('LEADER');
    expect(esgScore(30, 30, 30).level).toBe('LAGGARD');
  });
  it('killSwitchActive', () => {
    expect(killSwitchActive([{ is_active: true, flag_id: 1 }], 1)).toBe(true);
    expect(killSwitchActive([], 1)).toBe(false);
  });
});
