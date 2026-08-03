import { describe, it, expect } from 'vitest';
import { cycleMonths } from '../src/services/subscription.service.js';
import { optimizeRoute } from '../src/services/shipment.service.js';

describe('subscription billing cycles', () => {
  it('maps cycles to months', () => {
    expect(cycleMonths('MONTHLY')).toBe(1);
    expect(cycleMonths('QUARTERLY')).toBe(3);
    expect(cycleMonths('ANNUAL')).toBe(12);
  });
});

describe('route optimization (nearest neighbour)', () => {
  it('orders waypoints by proximity', () => {
    const waypoints = [
      { lat: 0, lng: 0, label: 'start' },
      { lat: 5, lng: 5, label: 'far' },
      { lat: 1, lng: 0, label: 'near' },
    ];
    const route = optimizeRoute(waypoints);
    // Starts with the first waypoint, then the nearest next
    expect(route[0].label).toBe('start');
    expect(route[1].label).toBe('near');
    expect(route[2].label).toBe('far');
  });

  it('returns input unchanged for <= 2 waypoints', () => {
    expect(optimizeRoute([{ lat: 1, lng: 1 }])).toHaveLength(1);
    const two = [{ lat: 0, lng: 0 }, { lat: 2, lng: 2 }];
    expect(optimizeRoute(two)).toHaveLength(2);
  });
});
