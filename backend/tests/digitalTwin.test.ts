import { describe, it, expect } from 'vitest';
import { forecastCapacity, predictFailure, simulateMaintenance, simulateWhatIf, twinHealthScore, utilizationRate } from '../src/services/digitalTwin.service.js';

describe('Digital Twin simulation engine', () => {
  it('scores twin health from operational metrics', () => {
    expect(twinHealthScore({ cpu: 50, memory: 50, latency: 100, error_rate: 0 })).toBe(100);
    expect(twinHealthScore({ cpu: 95, memory: 95, latency: 900, error_rate: 10 })).toBeLessThan(50);
  });

  it('forecasts capacity saturation', () => {
    const result = forecastCapacity(70, 2, 20);
    expect(result.projectedUtilization).toBe(100);
    expect(result.willExceed).toBe(true);
    expect(result.daysUntilFull).toBe(15);
  });

  it('predicts failure only with enough increasing history', () => {
    const yes = predictFailure([
      { timestamp: new Date('2026-01-01'), value: 60 },
      { timestamp: new Date('2026-01-02'), value: 70 },
      { timestamp: new Date('2026-01-03'), value: 80 },
    ], 90);
    expect(yes.willFail).toBe(true);
    expect(yes.confidence).toBeGreaterThan(0);
  });

  it('simulates maintenance recovery and residual risk', () => {
    const result = simulateMaintenance({ currentHealth: 40, failureRiskPct: 80, redundancy: true });
    expect(result.postHealth).toBeGreaterThan(result.preHealth);
    expect(result.residualRisk).toBeLessThan(80);
    expect(result.priority).toBe('HIGH');
  });

  it('simulates what-if capacity scenarios', () => {
    const result = simulateWhatIf({ baselineUtilization: 60, loadIncreasePct: 50, capacityAddedPct: 20, days: 30 });
    expect(result.projectedUtilization).toBe(75);
    expect(result.atRisk).toBe(false);
    expect(result.recommendation).toContain('No immediate');
  });

  it('calculates utilization safely', () => {
    expect(utilizationRate(75, 100)).toBe(75);
    expect(utilizationRate(1, 0)).toBe(0);
  });
});
