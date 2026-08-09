import { describe, it, expect } from 'vitest';
import { isInclusivePricing, reverseChargeApplicable, calculateTaxAmount, taxExemptionCheck, validateTaxJurisdiction } from '../src/services/taxIntelligence.service.js';
import { sanctionsMatch, pepMatch, adverseMediaMatch, transactionRiskScore, networkRiskScore } from '../src/services/financialCrime.service.js';
import { leadTimeForecast, inventoryOptimization, vendorScorecard } from '../src/services/supplyChain.service.js';
import { optimizeRoute, etaCalculation, coldChainAlert } from '../src/services/logisticsNetwork.service.js';
import { evaluateBid, approvalWorkflow, contractStatus } from '../src/services/procurement.service.js';
import { multiAgencyWorkflow, publicRecordsRetention, accessibilityCompliance } from '../src/services/governmentEdition.service.js';
import { learningProgressPct, assessmentScore, ceCredits, certificationEligibility } from '../src/services/learningPlatform.service.js';
import { reputationScore, badgeEarned, moderationAction, eventAttendance } from '../src/services/communityPlatform.service.js';
import { etlStatus, pipelineHealth, datasetSize, selfServiceQuery, dataSharingPermission } from '../src/services/dataPlatform.service.js';
import { apiGatewayRouting, lifecycleStage, marketplacePricing, cryptoAgility, adrStatus, sdlChecklist } from '../src/services/integrationGateway.service.js';

// Session 18 Batch 2 — pure-helper verification for all ten Steps 161–170 (no DB)

describe('Step 161 tax intelligence', () => {
  it('exclusive: tax added on top', () => {
    const r = isInclusivePricing(1000, 7.5, false);
    expect(r.net).toBe(1000); expect(r.tax).toBe(75); expect(r.gross).toBe(1075);
  });
  it('inclusive: tax extracted from gross', () => {
    const r = isInclusivePricing(1075, 7.5, true);
    expect(r.net).toBe(1000); expect(r.tax).toBe(75); expect(r.gross).toBe(1075);
  });
  it('reverse charge only cross-border B2B with VAT ID for VAT/GST', () => {
    expect(reverseChargeApplicable('NG', 'US', true, 'VAT')).toBe(true);
    expect(reverseChargeApplicable('NG', 'NG', true, 'VAT')).toBe(false);
    expect(reverseChargeApplicable('NG', 'US', false, 'VAT')).toBe(false);
    expect(reverseChargeApplicable('NG', 'US', true, 'SALES')).toBe(false);
  });
  it('exemption reduces effective rate; calculateTaxAmount honors exemptionRate', () => {
    expect(calculateTaxAmount(1000, 7.5, false, 2.5)).toBe(50);
    expect(calculateTaxAmount(1000, 7.5, true, 7.5)).toBe(0);
  });
  it('taxExemptionCheck matches user + active window only', () => {
    const ex = [{ user_id: 1, exemption_type: 'EXPORT', is_active: true, valid_from: new Date('2026-01-01'), valid_until: null }];
    expect(taxExemptionCheck(ex, 1).exempt).toBe(true);
    expect(taxExemptionCheck(ex, 2).exempt).toBe(false);
  });
  it('validateTaxJurisdiction rejects bad rate/type', () => {
    expect(validateTaxJurisdiction('NG', 'VAT', 7.5).ok).toBe(true);
    expect(validateTaxJurisdiction('', 'VAT', 7.5).ok).toBe(false);
    expect(validateTaxJurisdiction('NG', 'VAT', 101).ok).toBe(false);
    expect(validateTaxJurisdiction('NG', 'NOPE', 7.5).ok).toBe(false);
  });
});

describe('Step 162 financial crime', () => {
  it('sanctionsMatch hits by substring both directions', () => {
    expect(sanctionsMatch('ACME MERCHANT', [{ name: 'ACME MERCHANT' }]).matched).toBe(true);
    expect(sanctionsMatch('Acme', [{ name: 'ACME MERCHANT' }]).matched).toBe(true);
    expect(sanctionsMatch('OTHER', [{ name: 'ACME MERCHANT' }]).matched).toBe(false);
  });
  it('pepMatch flags positions', () => {
    expect(pepMatch('Amina Bello', [{ name: 'Amina Bello', position: 'Governor' }]).matched).toBe(true);
  });
  it('adverseMediaMatch risks rise with negative sentiment', () => {
    expect(adverseMediaMatch('fraud', [{ title: 'fraud allegations', sentiment: 'negative' }]).matched).toBe(true);
    expect(adverseMediaMatch('fraud', [{ title: 'fraud allegations', sentiment: 'positive' }]).riskScore).toBeLessThan(60);
  });
  it('transactionRiskScore thresholds (amount/currency/freq/cross-border/round)', () => {
    expect(transactionRiskScore(2_000_000, 'NGN', 15, true, true).score).toBe(85);
    expect(transactionRiskScore(500, 'NGN', 1, false, false).score).toBe(0);
    expect(transactionRiskScore(600_000, 'USD', 1, false, false).score).toBe(25); // medium amount + major currency
  });
  it('networkRiskScore capped and weighted', () => {
    expect(networkRiskScore(0, 0, 0, 0)).toBe(0);
    expect(networkRiskScore(4, 2, 3, 1)).toBe(63); // 20 + 20 + 15 + 8
    expect(networkRiskScore(100, 100, 100, 100)).toBe(100);
  });
});

describe('Step 163 supply chain', () => {
  it('leadTimeForecast avg/min/max/p95', () => {
    const f = leadTimeForecast([7, 10, 12, 14, 14, 15, 18, 21]);
    expect(f.min).toBe(7); expect(f.max).toBe(21); expect(f.avg).toBe(14); expect(f.p95).toBe(21);
    expect(leadTimeForecast([]).avg).toBe(0);
  });
  it('inventoryOptimization reorder point and order qty', () => {
    const o = inventoryOptimization(80, 10, 14, 1.5);
    expect(o.reorderPoint).toBe(210); expect(o.optimalStock).toBe(420); expect(o.suggestedOrderQty).toBe(340);
  });
  it('vendorScorecard weighted overall', () => {
    expect(vendorScorecard(85, 90, 78).overall).toBe(Math.round(85 * 0.3 + 90 * 0.3 + 78 * 0.2 + 80 * 0.2));
  });
});

describe('Step 164 logistics network', () => {
  it('optimizeRoute sorts nearest-neighbor and computes distance', () => {
    const r = optimizeRoute([{ lat: 0, lng: 0 }, { lat: 1, lng: 1 }, { lat: 0, lng: 1 }]);
    expect(r.optimized).toHaveLength(3);
    expect(r.distanceKm).toBeGreaterThan(0); expect(r.durationMin).toBeGreaterThan(0);
    r.optimized.forEach(s => expect(s.eta).toBeTruthy());
  });
  it('etaCalculation math', () => {
    const e = etaCalculation(42, 42);
    expect(e.durationMin).toBe(60);
    expect(e.eta instanceof Date).toBe(true);
  });
  it('coldChainAlert severity + window', () => {
    expect(coldChainAlert(6, 2, 8).alert).toBe(false);
    expect(coldChainAlert(1, 2, 8).alert).toBe(true);
    expect(coldChainAlert(1, 2, 8).severity).toBe('LOW');   // diff 1 → LOW
    expect(coldChainAlert(-1, 2, 8).severity).toBe('MEDIUM'); // diff 3 → MEDIUM
    expect(coldChainAlert(-5, 2, 8).severity).toBe('HIGH');   // diff 7 → HIGH
  });
});

describe('Step 165 procurement', () => {
  it('evaluateBid scores and passes', () => {
    const r = evaluateBid({ amount: 500_000, deliveryTimeDays: 14, qualityScore: 88 }, { maxAmount: 600_000, maxDeliveryDays: 21, minQuality: 70 });
    expect(r.passed).toBe(true); expect(r.score).toBe(100);
    const fail = evaluateBid({ amount: 800_000, deliveryTimeDays: 30, qualityScore: 40 }, { maxAmount: 600_000, maxDeliveryDays: 21, minQuality: 70 });
    expect(fail.passed).toBe(false); expect(fail.score).toBe(25);
  });
  it('approvalWorkflow advances levels', () => {
    expect(approvalWorkflow(1, 3)).toEqual({ nextLevel: 2, isFinal: false });
    expect(approvalWorkflow(3, 3)).toEqual({ nextLevel: 4, isFinal: true });
  });
  it('contractStatus by dates', () => {
    const now = new Date('2026-08-08');
    expect(contractStatus(new Date('2026-09-01'), undefined, now)).toBe('DRAFT');
    expect(contractStatus(new Date('2026-01-01'), new Date('2026-12-31'), now)).toBe('ACTIVE');
    expect(contractStatus(new Date('2026-01-01'), new Date('2026-02-01'), now)).toBe('EXPIRED');
  });
});

describe('Step 166 government edition', () => {
  it('multiAgencyWorkflow validates all agencies covered', () => {
    const steps = [{ agency: 'FMoH', action: 'spec', order: 1 }, { agency: 'BPP', action: 'approve', order: 2 }];
    expect(multiAgencyWorkflow(['FMoH', 'BPP'], steps).valid).toBe(true);
    expect(multiAgencyWorkflow(['FMoH', 'AGF'], steps).missingAgencies).toEqual(['AGF']);
  });
  it('publicRecordsRetention archive window', () => {
    expect(publicRecordsRetention(new Date('2020-01-01'), 365).shouldArchive).toBe(true);
    expect(publicRecordsRetention(new Date('2026-08-08'), 3650).shouldArchive).toBe(false);
  });
  it('accessibilityCompliance fails on critical issues', () => {
    expect(accessibilityCompliance([{ impact: 'minor' }]).compliant).toBe(true);
    expect(accessibilityCompliance([{ impact: 'critical' }]).compliant).toBe(false);
    expect(accessibilityCompliance([{ impact: 'critical' }]).score).toBe(75);
  });
});

describe('Step 167 learning platform', () => {
  it('learningProgressPct', () => {
    expect(learningProgressPct(6, 8)).toBe(75);
    expect(learningProgressPct(0, 0)).toBe(0);
  });
  it('assessmentScore pass at 70', () => {
    expect(assessmentScore(7, 10)).toEqual({ score: 70, passed: true });
    expect(assessmentScore(6, 10).passed).toBe(false);
  });
  it('ceCredits accumulate', () => {
    expect(ceCredits(4)).toBe(8);
  });
  it('certificationEligibility requires 80% + passed', () => {
    expect(certificationEligibility(85, true)).toBe(true);
    expect(certificationEligibility(79, true)).toBe(false);
    expect(certificationEligibility(85, false)).toBe(false);
  });
});

describe('Step 168 community platform', () => {
  it('reputationScore levels', () => {
    expect(reputationScore(100, 10, 2).level).toBe('EXPERT');   // 560
    expect(reputationScore(5, 10, 0).level).toBe('NEWBIE');     // 45
  });
  it('badgeEarned threshold check', () => {
    expect(badgeEarned({ posts: 20, likes: 100 }, { posts: 25, likes: 150 })).toBe(true);
    expect(badgeEarned({ posts: 20, likes: 100 }, { posts: 25, likes: 50 })).toBe(false);
  });
  it('moderationAction severity mapping', () => {
    expect(moderationAction('high')).toBe('ban');
    expect(moderationAction('medium')).toBe('remove');
    expect(moderationAction('low')).toBe('warn');
    expect(moderationAction('positive')).toBe('feature');
  });
  it('eventAttendance occupancy', () => {
    expect(eventAttendance(100, 100)).toEqual({ occupancy: 100, isFull: true });
    expect(eventAttendance(100, 50).isFull).toBe(false);
  });
});

describe('Step 169 data platform', () => {
  it('etlStatus overdue/idle', () => {
    expect(etlStatus(null, '0 2 * * *')).toBe('IDLE');
    expect(etlStatus(new Date(Date.now() - 3_600_000), '0 2 * * *')).toBe('IDLE');
    expect(etlStatus(new Date(Date.now() - 30 * 3_600_000), '0 2 * * *')).toBe('OVERDUE');
    expect(etlStatus(new Date(), null)).toBe('IDLE');
  });
  it('pipelineHealth', () => {
    expect(pipelineHealth([{ status: 'SUCCESS' }, { status: 'SUCCESS' }])).toEqual({ healthy: true, failedSteps: 0 });
    expect(pipelineHealth([{ status: 'SUCCESS' }, { status: 'FAILED' }]).healthy).toBe(false);
  });
  it('datasetSize human-readable', () => {
    expect(datasetSize(2_500_000_000).size).toBe('2.3 GB');
    expect(datasetSize(5_000_000).size).toBe('4.8 MB');
  });
  it('selfServiceQuery detects primary from table', () => {
    const q = selfServiceQuery('SELECT o.id FROM orders o JOIN users u ON u.id = o.user_id');
    expect(q.valid).toBe(true); expect(q.tables).toEqual(['orders']);
    expect(selfServiceQuery('hi').valid).toBe(false); // too short to be a query
  });
  it('dataSharingPermission expiry', () => {
    expect(dataSharingPermission('view', null).allowed).toBe(true);
    expect(dataSharingPermission('view', new Date('2020-01-01')).expired).toBe(true);
    expect(dataSharingPermission('view', new Date('2020-01-01')).allowed).toBe(false);
  });
});

describe('Step 170 integration gateway', () => {
  it('apiGatewayRouting auth protection', () => {
    expect(apiGatewayRouting('orders', 'order-service', { auth: 'jwt' }).protected).toBe(true);
    expect(apiGatewayRouting('health', 'order-service', {}).protected).toBe(false);
  });
  it('lifecycleStage production/deprecated', () => {
    expect(lifecycleStage('v2', 'production').isProduction).toBe(true);
    expect(lifecycleStage('v1', 'deprecated').isDeprecated).toBe(true);
  });
  it('marketplacePricing models', () => {
    expect(marketplacePricing('free').free).toBe(true);
    expect(marketplacePricing('usage_based').usageBased).toBe(true);
    expect(marketplacePricing('paid').paid).toBe(true);
    expect(marketplacePricing('free').paid).toBe(false);
  });
  it('cryptoAgility flags classic RSA for migration, post-quantum types ready', () => {
    expect(cryptoAgility('RSA-2048', 'classic', 'ACTIVE').shouldMigrate).toBe(true);
    expect(cryptoAgility('ML-DSA-65', 'post_quantum', 'ACTIVE').isPostQuantum).toBe(true);
    expect(cryptoAgility('ML-DSA-65', 'post_quantum', 'ACTIVE').shouldMigrate).toBe(false);
  });
  it('adrStatus accepted/deprecated', () => {
    expect(adrStatus('ACCEPTED').isAccepted).toBe(true);
    expect(adrStatus('DEPRECATED').isDeprecated).toBe(true);
  });
  it('sdlChecklist returns phase checklist', () => {
    expect(sdlChecklist('requirements').checklist).toContain('threat modeling');
    expect(sdlChecklist('nope').checklist).toEqual([]);
  });
});
