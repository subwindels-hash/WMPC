import { describe, it, expect } from 'vitest';
import { applyMarkup, defaultCatalog } from '../src/services/nigerianService.service.js';

describe('nigerian services: markup pricing (pure)', () => {
  it('adds a percentage markup and rounds to 2 decimals', () => {
    expect(applyMarkup(100, 0)).toBe(100);
    expect(applyMarkup(100, 5)).toBe(105);
    expect(applyMarkup(1000, 2.5)).toBe(1025);
    expect(applyMarkup(333, 1.5)).toBe(337.99);
  });

  it('ignores negative/non-finite markup and amounts', () => {
    expect(applyMarkup(100, -10)).toBe(100); // negative markup clamped to 0
    expect(applyMarkup(0, 5)).toBe(0);
    expect(applyMarkup(-50, 5)).toBe(0);
    expect(applyMarkup(NaN, 5)).toBe(0);
  });
});

describe('nigerian services: default catalog shape', () => {
  it('seeds the core Nigerian service types', () => {
    const types = defaultCatalog().map((c) => c.service_type);
    expect(types).toContain('AIRTIME');
    expect(types).toContain('DATA');
    expect(types).toContain('ELECTRICITY');
    expect(types).toContain('CABLE_TV');
    expect(types).toContain('EDUCATION');
  });

  it('every entry uses the sandbox provider + has a label + category', () => {
    for (const c of defaultCatalog()) {
      expect(c.provider).toBe('SANDBOX');
      expect(c.label.length).toBeGreaterThan(0);
      expect(c.category.length).toBeGreaterThan(0);
    }
  });
});
