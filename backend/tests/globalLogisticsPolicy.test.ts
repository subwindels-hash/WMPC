import { describe, expect, it } from 'vitest';
import { selectAgent, type AgentCandidate, type DispatchRequest } from '../src/services/delivery/global/dispatch.js';
import { resolveAgentRate, type AgentRate, type AgentRateRequest } from '../src/services/delivery/global/agentRates.js';

const request: DispatchRequest = { country: 'NG', regionId: 'ng-lagos', level: 'LOCAL', weightGrams: 1000 };
const agent: AgentCandidate = { id: 1, country: 'NG', regionIds: ['ng-lagos'], supportedLevels: ['LOCAL'], verified: true, available: true, vehicleVerified: true, paymentAccountVerified: true, capacityGrams: 3000, reservedGrams: 1000, maxActiveDeliveries: 3, activeDeliveries: 1, performanceScore: 90 };

describe('global agent selection', () => {
  it('enforces geography, capabilities, verification, availability and capacity', () => {
    const invalid: Partial<AgentCandidate>[] = [
      { country: 'GH' }, { regionIds: ['ng-abuja'] }, { supportedLevels: ['NATIONAL'] },
      { verified: false }, { available: false }, { vehicleVerified: false }, { paymentAccountVerified: false },
      { reservedGrams: 2001 }, { activeDeliveries: 3 }, { performanceScore: NaN },
    ];
    for (const patch of invalid) expect(selectAgent(request, [{ ...agent, ...patch }])).toBeNull();
    expect(selectAgent(request, [agent])?.id).toBe(1);
  });
  it('ranks deterministically without mutating candidates', () => {
    const candidates = [{ ...agent, id: 3 }, { ...agent, id: 2, activeDeliveries: 0 }, { ...agent, id: 1, activeDeliveries: 0 }];
    expect(selectAgent(request, candidates)?.id).toBe(1);
    expect(candidates.map((c) => c.id)).toEqual([3, 2, 1]);
  });
  it('rejects invalid demand', () => {
    expect(() => selectAgent({ ...request, weightGrams: -1 }, [agent])).toThrow();
    expect(() => selectAgent({ ...request, country: 'ng' }, [agent])).toThrow();
  });
});

const at = new Date('2026-11-05T00:00:00Z');
const rate: AgentRate = { id: 'country-rate', country: 'NG', cityId: null, level: 'LOCAL', currency: 'NGN', minDistanceMeters: 0, maxDistanceMeters: 10000, amountMinor: 80000, priority: 10, active: true, effectiveFrom: new Date('2026-01-01T00:00:00Z'), effectiveTo: null };
const rateRequest: AgentRateRequest = { country: 'NG', cityId: 'ng-lagos', level: 'LOCAL', currency: 'NGN', distanceMeters: 5000, at };

describe('agent rate resolution', () => {
  it('uses city-specific rates first, then explicit priority', () => {
    const city = { ...rate, id: 'city', cityId: 'ng-lagos', amountMinor: 90000, priority: 50 };
    expect(resolveAgentRate(rateRequest, [rate, city])).toEqual({ status: 'matched', rateId: 'city', currency: 'NGN', amountMinor: 90000 });
    expect(resolveAgentRate(rateRequest, [rate, { ...rate, id: 'higher-priority', priority: 1 }])).toMatchObject({ status: 'matched', rateId: 'higher-priority' });
  });
  it('fails closed for ambiguous, missing, expired or wrong-currency rates', () => {
    expect(resolveAgentRate(rateRequest, [rate, { ...rate, id: 'other' }])).toEqual({ status: 'ambiguous' });
    expect(resolveAgentRate(rateRequest, [])).toEqual({ status: 'unconfigured' });
    expect(resolveAgentRate(rateRequest, [{ ...rate, currency: 'GHS' }])).toEqual({ status: 'unconfigured' });
    expect(resolveAgentRate(rateRequest, [{ ...rate, effectiveTo: at }])).toEqual({ status: 'unconfigured' });
    expect(resolveAgentRate(rateRequest, [{ ...rate, amountMinor: 1.5 }])).toEqual({ status: 'unconfigured' });
  });
  it('uses half-open distance and time bands', () => {
    expect(resolveAgentRate({ ...rateRequest, distanceMeters: 9999 }, [rate]).status).toBe('matched');
    expect(resolveAgentRate({ ...rateRequest, distanceMeters: 10000 }, [rate]).status).toBe('unconfigured');
    expect(resolveAgentRate({ ...rateRequest, at: rate.effectiveFrom }, [rate]).status).toBe('matched');
  });
  it('supports other countries, currencies and delivery levels without default rates', () => {
    const ghana = { ...rate, id: 'gh', country: 'GH', currency: 'GHS', level: 'CROSS_BORDER' as const, amountMinor: 1000 };
    expect(resolveAgentRate({ ...rateRequest, country: 'GH', cityId: 'gh-accra', currency: 'GHS', level: 'CROSS_BORDER' }, [ghana])).toMatchObject({ status: 'matched', amountMinor: 1000 });
    expect(resolveAgentRate({ ...rateRequest, country: 'GB', currency: 'GBP' }, [rate]).status).toBe('unconfigured');
  });
});
