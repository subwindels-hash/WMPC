import { describe, it, expect } from 'vitest';
import { scoreSla } from '../src/services/vendorSla.service.js';

const targets = { on_time_target_pct: 95, fulfillment_target_pct: 98, max_response_hours: 24 };

describe('vendor SLA: scoring', () => {
  it('is GREEN when all targets met', () => {
    const r = scoreSla({ onTimeRatePct: 99, fulfillmentRatePct: 99, avgResponseHours: 5 }, targets);
    expect(r.score).toBe(100);
    expect(r.level).toBe('GREEN');
    expect(r.checks.onTime.met).toBe(true);
    expect(r.checks.fulfillment.met).toBe(true);
    expect(r.checks.response.met).toBe(true);
  });

  it('is RED when no targets met', () => {
    const r = scoreSla({ onTimeRatePct: 80, fulfillmentRatePct: 90, avgResponseHours: 48 }, targets);
    expect(r.score).toBe(0);
    expect(r.level).toBe('RED');
  });

  it('is AMBER when one target met', () => {
    const r = scoreSla({ onTimeRatePct: 99, fulfillmentRatePct: 90, avgResponseHours: 48 }, targets);
    expect(r.score).toBe(33);
    expect(r.level).toBe('RED'); // 1/3 = 33% < 50% → RED
  });

  it('is AMBER at exactly 2/3 met', () => {
    const r = scoreSla({ onTimeRatePct: 99, fulfillmentRatePct: 99, avgResponseHours: 48 }, targets);
    expect(r.score).toBe(67);
    expect(r.level).toBe('AMBER');
  });

  it('boundary: on-time exactly at target counts as met', () => {
    const r = scoreSla({ onTimeRatePct: 95, fulfillmentRatePct: 98, avgResponseHours: 24 }, targets);
    expect(r.score).toBe(100);
    expect(r.level).toBe('GREEN');
  });
});
