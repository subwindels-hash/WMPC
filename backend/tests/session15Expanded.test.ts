import { describe, it, expect } from 'vitest';
import { calculateDiscount, validatePromotion, detectAbuse, predictPerformance, calculateROI, PROMOTION_TYPES } from '../src/services/promotion.service.js';
import { scoreFrequentlyBought, scoreAlsoViewed, scoreTrendingNearYou, scorePersonalized, feedbackDownrank, generateAssistantRecommendations } from '../src/services/aiRecommendation.service.js';
import { scoreVendorHealth, benchmarkVendor } from '../src/services/vendorSuccess.service.js';
import { planAgentRequest } from '../src/services/aiAgentRuntime.service.js';
import { calculateCLV, predictChurn, revenueForecastConfidence, marketplaceHealthScore, aggregateHeatmap, nextRunAt } from '../src/services/biReporting.service.js';
import { channelSyncStatus, mergeInventory, isValidChannelType } from '../src/services/omnichannel.service.js';
import { calculateAbTestWinner, personalizationScore } from '../src/services/cms.service.js';
import { isRtlLanguage, convertCurrency, resolveTaxJurisdiction, isHoliday, isCountryBlocked, formatCurrency } from '../src/services/localization.service.js';
import { canTransitionReturn, auditEntry } from '../src/services/returnRequest.service.js';
import { nextBillingDate, calculateProrated } from '../src/services/subscriptionCommerce.service.js';
import { retryBackoff, canRollback, validateWorkflowNodes, EXAMPLE_WORKFLOWS } from '../src/services/workflow.service.js';
import { validateCredit } from '../src/services/b2b.service.js';

describe('promotion engine', () => {
  it('has 20 promotion types', () => {
    expect(PROMOTION_TYPES.length).toBeGreaterThanOrEqual(20);
  });
  it('calculateDiscount PERCENTAGE', () => {
    expect(calculateDiscount(1000, { discount_type: 'PERCENTAGE', discount_value: 20 } as any)).toBe(200);
  });
  it('calculateDiscount FIXED caps at base', () => {
    expect(calculateDiscount(500, { discount_type: 'FIXED', discount_value: 1000 } as any)).toBe(500);
  });
  it('calculateDiscount BOGO', () => {
    expect(calculateDiscount(1000, { discount_type: 'BOGO', discount_value: 0 } as any, 2)).toBe(500);
  });
  it('validatePromotion checks active + dates + limit', () => {
    expect(validatePromotion({ is_active: false, used_count: 0 }).valid).toBe(false);
    expect(validatePromotion({ is_active: true, used_count: 0, usage_limit: 5 }).valid).toBe(true);
    expect(validatePromotion({ is_active: true, used_count: 5, usage_limit: 5 }).valid).toBe(false);
  });
  it('detectAbuse finds velocity', () => {
    const now = new Date();
    const usages = Array(6).fill(0).map(() => ({ user_id: 1, created_at: now }));
    expect(detectAbuse(usages, 60, 5).abused).toBe(true);
  });
  it('predictPerformance gives high for BOGO', () => {
    const p = predictPerformance({ type: 'BOGO', discount_value: 20, scope: 'GLOBAL' });
    expect(p.predicted_performance).toBeGreaterThan(60);
  });
  it('calculateROI', () => {
    expect(calculateROI(10000, 2000, 1000)).toBeGreaterThan(0);
  });
});

describe('ai recommendations', () => {
  it('scoreFrequentlyBought', () => {
    expect(scoreFrequentlyBought(10, 100)).toBe(20);
  });
  it('scoreAlsoViewed', () => {
    expect(scoreAlsoViewed(50, 100)).toBe(50);
  });
  it('scoreTrendingNearYou with distance factor', () => {
    const close = scoreTrendingNearYou(50, 100, 10);
    const far = scoreTrendingNearYou(50, 100, 400);
    expect(close).toBeGreaterThan(far);
  });
  it('scorePersonalized', () => {
    expect(scorePersonalized(30, 100)).toBe(30);
  });
  it('feedbackDownrank', () => {
    expect(feedbackDownrank(100, 1)).toBe(90);
  });
  it('assistant recommendations', () => {
    const recs = generateAssistantRecommendations('shoe', [{ id: 1, name: 'Running Shoe', tags: ['sport'] }, { id: 2, name: 'Hat', tags: ['fashion'] }]);
    expect(recs[0].product_id).toBe(1);
  });
});

describe('vendor success', () => {
  it('scoreVendorHealth healthy', () => {
    const h = scoreVendorHealth({ onTimeRate: 95, fulfillmentRate: 98, responseTimeHours: 12, rating: 4.5, revenueTrend: 20 });
    expect(h.overall).toBeGreaterThan(75);
    expect(h.level).toBe('HEALTHY');
  });
  it('scoreVendorHealth critical', () => {
    const h = scoreVendorHealth({ onTimeRate: 40, fulfillmentRate: 50, responseTimeHours: 72, rating: 2, revenueTrend: -30 });
    expect(h.level).toBe('CRITICAL');
  });
  it('benchmarkVendor', () => {
    const b = benchmarkVendor(200000, 100000);
    expect(b.vs_avg).toBe(100);
    expect(b.rank).toBe('TOP_10');
  });
});

describe('WMPC native AI Agent planner', () => {
  it('plans catalog and order requests', () => {
    expect(planAgentRequest('I want to buy shoes').intent).toBe('search_catalog');
    expect(planAgentRequest('find my order delivery').intent).toBe('find_orders');
  });
  it('selects registered tools', () => {
    expect(planAgentRequest('search for shoes').steps[0].tool).toBe('catalog.search');
  });
});

describe('bi reporting', () => {
  it('calculateCLV', () => {
    expect(calculateCLV(100, 2, 12)).toBe(2400);
  });
  it('predictChurn', () => {
    const low = predictChurn(10, 30);
    const high = predictChurn(90, 30);
    expect(low.level).toBe('LOW');
    expect(high.level).toBe('HIGH');
  });
  it('revenueForecastConfidence', () => {
    expect(revenueForecastConfidence(90, 50)).toBeGreaterThan(80);
  });
  it('marketplaceHealthScore', () => {
    expect(marketplaceHealthScore({ vendorHealthAvg: 80, inventoryHealth: 85, orderFulfillmentRate: 90, fraudRate: 2, uptime: 99 })).toBeGreaterThan(70);
  });
  it('aggregateHeatmap', () => {
    const agg = aggregateHeatmap([{ region: 'Lagos', revenue: 100 }, { region: 'Lagos', revenue: 200 }, { region: 'Abuja', revenue: 150 }]);
    expect(agg.find(r => r.region === 'Lagos')?.revenue).toBe(300);
  });
  it('nextRunAt DAILY', () => {
    const next = nextRunAt('DAILY', new Date('2026-08-01'));
    expect(next.getDate()).toBe(2);
  });
});

describe('omnichannel', () => {
  it('channelSyncStatus', () => {
    expect(channelSyncStatus(new Date())).toBe('SYNCED');
    expect(channelSyncStatus(null)).toBe('NEVER');
  });
  it('mergeInventory', () => {
    expect(mergeInventory(100, [{ channel_id: 1, quantity: 20 }])).toBe(80);
  });
  it('isValidChannelType', () => {
    expect(isValidChannelType('facebook')).toBe(true);
    expect(isValidChannelType('invalid')).toBe(false);
  });
});

describe('cms', () => {
  it('ab test winner', () => {
    const winner = calculateAbTestWinner([{ name: 'A', conversions: 10, views: 100 }, { name: 'B', conversions: 20, views: 100 }]);
    expect(winner.winner).toBe('B');
  });
  it('personalizationScore', () => {
    expect(personalizationScore(['vip', 'lagos'], ['vip', 'abuja'])).toBe(50);
  });
});

describe('localization', () => {
  it('isRtlLanguage', () => {
    expect(isRtlLanguage('ar')).toBe(true);
    expect(isRtlLanguage('en')).toBe(false);
  });
  it('convertCurrency', () => {
    expect(convertCurrency(100, 1.5)).toBe(150);
  });
  it('resolveTaxJurisdiction picks city > state > country', () => {
    const jurisdictions = [
      { country_code: 'NG', state_code: null, city: null, rate: 5, tax_type: 'VAT', is_active: true },
      { country_code: 'NG', state_code: 'LA', city: null, rate: 7, tax_type: 'VAT', is_active: true },
      { country_code: 'NG', state_code: 'LA', city: 'Ikeja', rate: 10, tax_type: 'VAT', is_active: true },
    ];
    const city = resolveTaxJurisdiction(jurisdictions as any, { country_code: 'NG', state_code: 'LA', city: 'Ikeja' });
    expect(city?.rate).toBe(10);
  });
  it('isHoliday', () => {
    const holidays = [{ date: new Date('2026-12-25'), country_code: 'NG' }];
    expect(isHoliday(new Date('2026-12-25'), holidays as any, 'NG')).toBe(true);
  });
  it('isCountryBlocked', () => {
    expect(isCountryBlocked('NG', [{ country_code: 'NG', restriction_type: 'shipping', is_blocked: true }], 'shipping')).toBe(true);
  });
});

describe('returns', () => {
  it('canTransitionReturn', () => {
    expect(canTransitionReturn('REQUESTED', 'APPROVED')).toBe(true);
    expect(canTransitionReturn('REQUESTED', 'REFUNDED')).toBe(false);
  });
  it('auditEntry', () => {
    const e = auditEntry('APPROVED', 'admin:1', 'Looks good');
    expect(e.action).toBe('APPROVED');
  });
});

describe('subscription commerce', () => {
  it('nextBillingDate', () => {
    const d = nextBillingDate(new Date('2026-08-01'), 'MONTHLY');
    expect(d.getMonth()).toBe(8); // Aug (7) -> Sep (8)
  });
  it('calculateProrated', () => {
    expect(calculateProrated(1000, 2000, 15, 30)).toBe(500);
  });
});

describe('workflow enhanced', () => {
  it('validateWorkflowNodes accepts new types', () => {
    expect(validateWorkflowNodes([{ type: 'human_approval' }, { type: 'event' }]).ok).toBe(true);
  });
  it('retryBackoff exponential', () => {
    expect(retryBackoff(1)).toBe(2000);
    expect(retryBackoff(2)).toBe(4000);
  });
  it('canRollback', () => {
    expect(canRollback('FAILED')).toBe(true);
    expect(canRollback('PENDING')).toBe(false);
  });
  it('example workflows exist', () => {
    expect(EXAMPLE_WORKFLOWS.VENDOR_REGISTRATION.nodes.length).toBeGreaterThan(0);
    expect(EXAMPLE_WORKFLOWS.COMMERCE.trigger).toBe('ORDER_CREATED');
    expect(EXAMPLE_WORKFLOWS.FRAUD.nodes.length).toBeGreaterThan(0);
  });
  it('validateCredit', () => {
    expect(validateCredit(5000, 3000, 10000).ok).toBe(true);
    expect(validateCredit(9000, 2000, 10000).ok).toBe(false);
  });
});
