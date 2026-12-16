import { describe, it, expect, vi } from 'vitest';
import { normalizeQuery, tokenize, expandSynonyms, spellCheck, hybridScore, rankResults, successRate, popularQueries, autocompleteSuggest } from '../src/services/searchIntelligence.service.js';
import { canGrant, revokeAllowed, consentValid, grantSummary, privacyRequestStatus } from '../src/services/consentPrivacy.service.js';
import { hasConflict, findFirstFreeSlot, isInAvailability, recurringOccurrences, capacityUtilization, timezoneConvert } from '../src/services/schedulingCalendar.service.js';
import { validateSubmission, evaluateConditional, validateFieldValue, multiStepProgress, aiGenerateForm } from '../src/services/formsBuilder.service.js';
import { encryptSecret, decryptSecret, generateApiKey, rotationDue, nextRotationDate, certificateStatus, policyCompliant, sealWebhookSecret, openWebhookSecret } from '../src/services/secretsKeyManagement.service.js';
import { categoryTotals, costForecast, budgetStatus, cac, roi, vendorProfitability } from '../src/services/finOps.service.js';
import { providerScore, bestProvider, failoverChain, costOptimization, verificationStatus, aiProviderRecommendation } from '../src/services/identityVerification.service.js';
import { trustLevel, clampScore, weightedTrustScore, factorImpact, disputePenalty, deliveryFactor, explainScore } from '../src/services/trustReputation.service.js';
import { assignVariant, conversionRate, liftPercent, significant, recommendRollback, trafficEligible, experimentHealth } from '../src/services/experimentation.service.js';
import { riskScore, riskLevel, checklistProgress, policyVersion, validateMetadata, radarRingApproval, complianceSummary } from '../src/services/governanceRepository.service.js';

// Session 19 — pure-helper verification for all ten Steps 171–180 (no DB)

describe('Step 171 search intelligence', () => {
  it('normalizeQuery + tokenize', () => {
    expect(normalizeQuery('  Wireless   HeadPhones ')).toBe('wireless headphones');
    expect(tokenize('wireless noise cancelling')).toEqual(['wireless', 'noise', 'cancelling']);
  });
  it('expandSynonyms via map', () => {
    const map = { phone: ['telephone', 'mobile'], laptop: ['notebook'] };
    expect(expandSynonyms('mobile', map)).toEqual(expect.arrayContaining(['phone', 'telephone', 'mobile']));
    expect(expandSynonyms('phone', map)).toHaveLength(3);
  });
  it('spellCheck corrects within distance 2', () => {
    const r = spellCheck('headphones', ['headphones', 'speaker', 'earbuds']);
    expect(r.corrected).toBeNull(); // exact hit → no correction
    const c = spellCheck('headphons', ['headphones', 'speaker', 'earbuds']);
    expect(c.corrected).toBe('headphones');
  });
  it('hybridScore + rankResults order', () => {
    const ranked = rankResults('wireless headphones', [
      { entity_type: 'product', entity_id: 1, content: 'Wireless headphones with noise cancelling battery', title: 'Wireless Headphones Pro' },
      { entity_type: 'ticket', entity_id: 9, content: 'billing question about invoice', title: 'Ticket #9' },
    ]);
    expect(ranked[0].entity_id).toBe(1);
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
    expect(hybridScore('zzz', 'abc', null).score).toBe(0);
  });
  it('successRate ctr/zero-result', () => {
    const r = successRate([30], [100]);
    expect(r.ctr).toBe(0.3);
    expect(r.success).toBe(100);
    expect(successRate([0, 0], [10, 0, 0]).zeroResultRate).toBe(20);
  });
  it('popularQueries + autocompleteSuggest', () => {
    const q = popularQueries([{ query: 'shoes', count: 5 }, { query: 'bags', count: 10 }]);
    expect(q[0].query).toBe('bags');
    expect(autocompleteSuggest('hea', ['headphones', 'heater', 'helmet'])).toEqual(['headphones', 'heater']);
    expect(autocompleteSuggest('head', ['headphones', 'heater', 'helmet'])).toEqual(['headphones']);
    expect(autocompleteSuggest('', ['x'])).toEqual([]);
  });
});

describe('Step 172 consent & privacy', () => {
  it('canGrant/revokeAllowed state machine', () => {
    expect(canGrant('REVOKED')).toBe(true);
    expect(canGrant('GRANTED')).toBe(false);
    expect(revokeAllowed('GRANTED')).toBe(true);
    expect(revokeAllowed('REVOKED')).toBe(false);
  });
  it('consentValid respects status + expiry', () => {
    expect(consentValid({ status: 'GRANTED' })).toBe(true);
    expect(consentValid({ status: 'REVOKED' })).toBe(false);
    expect(consentValid({ status: 'GRANTED', expires_at: new Date('2020-01-01') })).toBe(false);
  });
  it('grantSummary splits granted/revoked', () => {
    const s = grantSummary([{ consent_type: 'email', status: 'GRANTED' }, { consent_type: 'sms', status: 'REVOKED' }]);
    expect(s.granted).toEqual(['email']);
    expect(s.revoked).toEqual(['sms']);
  });
  it('privacyRequestStatus complete when no pending', () => {
    expect(privacyRequestStatus([{ name: 'a', done: true }]).complete).toBe(true);
    expect(privacyRequestStatus([{ name: 'a', done: true }, { name: 'b', done: false }]).pending).toEqual(['b']);
  });
});

describe('Step 173 scheduling & calendar', () => {
  it('hasConflict overlap only', () => {
    expect(hasConflict({ start: new Date('2026-08-10T09:00'), end: new Date('2026-08-10T10:00') }, { start: new Date('2026-08-10T09:30'), end: new Date('2026-08-10T10:30') })).toBe(true);
    expect(hasConflict({ start: new Date('2026-08-10T09:00'), end: new Date('2026-08-10T10:00') }, { start: new Date('2026-08-10T10:00'), end: new Date('2026-08-10T11:00') })).toBe(false);
  });
  it('findFirstFreeSlot respects duration', () => {
    const from = new Date('2026-08-10T09:00');
    const slot = findFirstFreeSlot([{ start: new Date('2026-08-10T09:00'), end: new Date('2026-08-10T10:00') }, { start: new Date('2026-08-10T11:30'), end: new Date('2026-08-10T14:00') }], 45, from);
    expect(slot).toEqual(new Date('2026-08-10T09:00'));
    expect(findFirstFreeSlot([{ start: new Date('2026-08-10T09:00'), end: new Date('2026-08-10T09:30') }], 60, from)).toBeNull();
  });
  it('isInAvailability window membership', () => {
    const avail = [{ day_of_week: 1, start_time: '09:00', end_time: '17:00' }];
    expect(isInAvailability(1, '10:30', avail)).toBe(true);
    expect(isInAvailability(1, '17:30', avail)).toBe(false);
    expect(isInAvailability(2, '10:30', avail)).toBe(false);
  });
  it('recurringOccurrences weekly count', () => {
    const occ = recurringOccurrences(new Date('2026-08-10T09:00'), 'WEEKLY', 1, 3, null);
    expect(occ).toHaveLength(3);
    expect(occ[1].getDate()).toBe(17);
  });
  it('capacityUtilization', () => {
    expect(capacityUtilization(8, 5)).toEqual({ utilizationPct: 63, available: 3, isFull: false });
    expect(capacityUtilization(8, 8).isFull).toBe(true);
  });
  it('timezoneConvert deterministic', () => {
    expect(timezoneConvert('2026-08-10T09:00:00Z', 'UTC', 'UTC')).toContain('2026');
  });
});

describe('Step 174 forms & workflow builder', () => {
  it('validateSubmission missing required', () => {
    const fields = [{ name: 'email', required: true }, { name: 'phone', required: false }];
    expect(validateSubmission(fields, { email: 'a@b.com' }).ok).toBe(true);
    expect(validateSubmission(fields, {}).missing).toEqual(['email']);
  });
  it('evaluateConditional ops', () => {
    expect(evaluateConditional('x', 'equals', 'x')).toBe(true);
    expect(evaluateConditional('abc', 'contains', 'b')).toBe(true);
    expect(evaluateConditional('', 'empty', null)).toBe(true);
    expect(evaluateConditional('abc', 'not_empty', null)).toBe(true);
  });
  it('validateFieldValue types + constraints', () => {
    expect(validateFieldValue({ name: 'email', type: 'email', required: true }, 'bad').ok).toBe(false);
    expect(validateFieldValue({ name: 'email', type: 'email', required: true }, 'a@b.com').ok).toBe(true);
    expect(validateFieldValue({ name: 'n', type: 'number' }, '12').ok).toBe(true);
    expect(validateFieldValue({ name: 't', type: 'text', validation: { minLength: 3 } }, 'ab').ok).toBe(false);
  });
  it('multiStepProgress', () => {
    expect(multiStepProgress(3, 2)).toEqual({ pct: 67, next: 3, isLast: false });
    expect(multiStepProgress(3, 3).isLast).toBe(true);
  });
  it('aiGenerateForm extracts fields from prompt', () => {
    const fields = aiGenerateForm('collect email phone feedback rating');
    expect(fields.map(f => f.name)).toEqual(expect.arrayContaining(['email', 'phone', 'comments', 'rating']));
    expect(fields[0].name).toBe('full_name');
  });
});

describe('Step 175 secrets & key management', () => {
  it('encrypt/decrypt roundtrip with master key', () => {
    const enc = encryptSecret('sk_live_secret', 'master-key');
    expect(enc).not.toContain('sk_live_secret');
    expect(decryptSecret(enc, 'master-key')).toBe('sk_live_secret');
  });
  it('wrong master key fails', () => {
    const enc = encryptSecret('x', 'k1');
    expect(() => decryptSecret(enc, 'k2')).toThrow();
  });
  it('encrypts webhook secrets at rest and reads legacy rows for compatible rollout', () => {
    vi.stubEnv('SECRETS_MASTER_KEY', 'webhook-test-master-key');
    try {
      const plaintext = 'whsec_sensitive-signing-key';
      const stored = sealWebhookSecret(plaintext);
      expect(stored).not.toContain(plaintext);
      expect(stored).toMatch(/^wmpc-encrypted:v1:/);
      expect(openWebhookSecret(stored)).toBe(plaintext);
      expect(openWebhookSecret('whsec_legacy-row')).toBe('whsec_legacy-row');
      vi.stubEnv('SECRETS_MASTER_KEY', 'different-key');
      expect(() => openWebhookSecret(stored)).toThrow();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it('generateApiKey format', () => {
    const { key, secret } = generateApiKey('wmpc');
    expect(key.startsWith('wmpc_')).toBe(true);
    expect(secret).toHaveLength(48);
  });
  it('rotationDue + nextRotationDate', () => {
    expect(rotationDue(null, 90)).toBe(true);
    expect(rotationDue(new Date(Date.now() - 100 * 86400000), 90)).toBe(true);
    expect(rotationDue(new Date(), 90)).toBe(false);
    const next = nextRotationDate(new Date('2026-08-08'), 30);
    expect(next.toISOString().slice(0, 10)).toBe('2026-09-07');
  });
  it('certificateStatus warn window', () => {
    expect(certificateStatus(new Date(Date.now() + 10 * 86400000), undefined, 30)).toBe('EXPIRING');
    expect(certificateStatus(new Date(Date.now() - 1000), undefined, 30)).toBe('EXPIRED');
    expect(certificateStatus(null)).toBe('VALID');
  });
  it('policyCompliant', () => {
    expect(policyCompliant({ rotation_days: 90, last_rotated: new Date() }).compliant).toBe(true);
    expect(policyCompliant({ rotation_days: 30, last_rotated: new Date(Date.now() - 40 * 86400000) }).compliant).toBe(false);
  });
});

describe('Step 176 finops', () => {
  it('categoryTotals descending', () => {
    const t = categoryTotals([{ category: 'api', amount: 5 }, { category: 'cloud', amount: 10 }, { category: 'api', amount: 3 }]);
    expect(t[0]).toEqual({ category: 'cloud', total: 10 });
    expect(t[1]).toEqual({ category: 'api', total: 8 });
  });
  it('costForecast avg vs linear', () => {
    expect(costForecast([])).toEqual({ forecast: 0, confidence: 50 });
    const lin = costForecast([8200, 9100, 10500, 11800, 13200], 'linear');
    expect(lin.forecast).toBeGreaterThan(13200);
    expect(lin.confidence).toBe(85);
  });
  it('budgetStatus thresholds', () => {
    expect(budgetStatus(10000, 8600)).toEqual({ spentPct: 86, remaining: 1400, alerted: true, overBudget: false });
    expect(budgetStatus(10000, 12000).overBudget).toBe(true);
    expect(budgetStatus(10000, 5000).alerted).toBe(false);
  });
  it('cac + roi', () => {
    expect(cac(250000, 40)).toBe(6250);
    expect(cac(1000, 0)).toBe(0);
    expect(roi(500000, 850000)).toBe(70);
    expect(roi(0, 5)).toBe(0);
  });
  it('vendorProfitability margin', () => {
    expect(vendorProfitability(1000, 500, 200)).toEqual({ margin: 30, profit: 300 });
  });
});

describe('Step 177 identity verification marketplace', () => {
  it('providerScore balances cost/latency/success', () => {
    const a = providerScore({ cost_per_check: 1, avg_latency_ms: 100, success_rate: 99 });
    const b = providerScore({ cost_per_check: 9, avg_latency_ms: 5000, success_rate: 60 });
    expect(a).toBeGreaterThan(b);
    expect(providerScore({ cost_per_check: 0, avg_latency_ms: null, success_rate: 90 })).toBe(100);
  });
  it('bestProvider returns top score', () => {
    const p = bestProvider([
      { id: 1, name: 'A', provider_type: 'kyc', cost_per_check: 2, avg_latency_ms: 100, success_rate: 95 },
      { id: 2, name: 'B', provider_type: 'kyc', cost_per_check: 5, avg_latency_ms: 3000, success_rate: 70 },
    ]);
    expect(p?.id).toBe(1);
    expect(bestProvider([])).toBeNull();
  });
  it('failoverChain orders primary first', () => {
    const chain = failoverChain([{ id: 1, name: 'A', provider_type: 'kyc' }, { id: 2, name: 'B', provider_type: 'kyc' }, { id: 3, name: 'C', provider_type: 'kyc' }], 2, 3);
    expect(chain[0].name).toBe('B');
    expect(chain).toHaveLength(3);
  });
  it('costOptimization totals + cheapest', () => {
    const c = costOptimization([{ check_type: 'KYC', cost: 350 }, { check_type: 'AML', cost: 500 }, { check_type: 'KYC', cost: 350 }]);
    expect(c.total).toBe(1200);
    expect(c.byType).toEqual({ KYC: 700, AML: 500 });
    expect(c.cheapestType).toBe('AML');
  });
  it('verificationStatus + aiProviderRecommendation', () => {
    expect(verificationStatus([{ name: 'id', verified: true }, { name: 'face', verified: false }]).pending).toEqual(['face']);
    expect(aiProviderRecommendation({ name: 'X', success_rate: 95, avg_latency_ms: 200 }, 5).recommend).toBe(true);
    expect(aiProviderRecommendation({ name: 'X', success_rate: 60, avg_latency_ms: 200 }, 5).recommend).toBe(false);
  });
});

describe('Step 178 trust & reputation', () => {
  it('trustLevel thresholds', () => {
    expect(trustLevel(85)).toBe('EXCELLENT');
    expect(trustLevel(65)).toBe('GOOD');
    expect(trustLevel(50)).toBe('NEUTRAL');
    expect(trustLevel(30)).toBe('LOW');
  });
  it('clampScore bounds', () => {
    expect(clampScore(150)).toBe(100);
    expect(clampScore(-5)).toBe(0);
    expect(clampScore(72.4)).toBe(72);
  });
  it('weightedTrustScore', () => {
    expect(weightedTrustScore([{ weight: 0.5, value: 80 }, { weight: 0.5, value: 60 }])).toBe(70);
    expect(weightedTrustScore([])).toBe(50);
  });
  it('factorImpact direction', () => {
    expect(factorImpact(10, 50).impact).toBe('POSITIVE');
    expect(factorImpact(-10, 50).newScore).toBe(40);
  });
  it('disputePenalty + deliveryFactor', () => {
    expect(disputePenalty(2, 1)).toBe(-(16 + 5));
    expect(deliveryFactor(96, 18)).toBe(89);
    expect(deliveryFactor(80, 72)).toBeLessThan(80);
  });
  it('explainScore includes factors', () => {
    const lines = explainScore(70, [{ factor: 'quality', score: 80, weight: 0.5 }]);
    expect(lines[0]).toContain('70/100');
    expect(lines[1]).toContain('quality');
  });
});

describe('Step 179 experimentation', () => {
  it('assignVariant deterministic buckets', () => {
    const variants = [{ name: 'control', weight: 50 }, { name: 'variant_a', weight: 50 }];
    expect(assignVariant(42, variants)).toBe('control');
    expect(assignVariant(58, variants)).toBe('variant_a');
    expect(assignVariant(42, variants)).toBe('control'); // deterministic
    expect(assignVariant(5, [])).toBe('control');
  });
  it('conversionRate + liftPercent', () => {
    expect(conversionRate(320, 5000)).toBe(6.4);
    expect(conversionRate(0, 0)).toBe(0);
    expect(liftPercent(6.4, 7.42)).toBeCloseTo(15.94, 1);
    expect(liftPercent(0, 5)).toBe(0);
  });
  it('significant + recommendRollback', () => {
    expect(significant(0.031)).toBe(true);
    expect(significant(0.12)).toBe(false);
    const rb = recommendRollback([{ metric: 'conversion', control_value: 6.4, variant_value: 5.1, p_value: 0.02, significant: true }]);
    expect(rb.rollback).toBe(true);
    expect(rb.reasons[0]).toContain('conversion');
    expect(recommendRollback([{ metric: 'x', control_value: 5, variant_value: 6, p_value: 0.01, significant: true }]).rollback).toBe(false);
  });
  it('trafficEligible + experimentHealth', () => {
    expect(trafficEligible(100, 99)).toBe(true);
    expect(trafficEligible(50, 60)).toBe(false);
    expect(experimentHealth(3, 1200).adequate).toBe(true);
    expect(experimentHealth(3, 400).pctOfTarget).toBe(40);
  });
});

describe('Step 180 governance repository', () => {
  it('riskScore + riskLevel', () => {
    expect(riskScore(3, 4)).toBe(12);
    expect(riskLevel(12)).toBe('HIGH');
    expect(riskLevel(6)).toBe('MEDIUM');
    expect(riskLevel(25)).toBe('CRITICAL');
    expect(riskScore(5, 5)).toBe(25);
  });
  it('checklistProgress', () => {
    expect(checklistProgress([{ done: true }, { done: true }, { done: false }])).toEqual({ pct: 67, done: 2, total: 3 });
    expect(checklistProgress([]).pct).toBe(0);
  });
  it('policyVersion bumps', () => {
    expect(policyVersion('patch', 1)).toBe(2);
    expect(policyVersion('minor', 1)).toBe(11);
    expect(policyVersion('major', 1)).toBe(1001);
  });
  it('validateMetadata required fields', () => {
    expect(validateMetadata([{ name: 'sku', required: true }], { sku: 'X' }).ok).toBe(true);
    expect(validateMetadata([{ name: 'sku', required: true }], {}).missing).toEqual(['sku']);
  });
  it('radarRingApproval', () => {
    expect(radarRingApproval('ADOPT').requiresApproval).toBe(true);
    expect(radarRingApproval('ASSESS').requiresApproval).toBe(false);
    expect(radarRingApproval('HOLD').requiresApproval).toBe(true);
  });
  it('complianceSummary', () => {
    const s = complianceSummary([{ regulation: 'GDPR', status: 'PASSED' }, { regulation: 'NDPR', status: 'IN_PROGRESS' }, { regulation: 'PCI', status: 'FAILED' }]);
    expect(s).toEqual({ total: 3, passed: 1, inProgress: 1, failed: 1 });
  });
});
