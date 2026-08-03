import { describe, it, expect } from 'vitest';
import {
  validatePrepTime,
  validateSpicyLevel,
  PREP_TIME_MIN,
  PREP_TIME_MAX,
  KITCHEN_TRANSITIONS,
  canTransition,
} from '../src/services/food.service.js';
import { createError } from '../src/middleware/errorHandler.js';

describe('food: prep-time validation', () => {
  it('accepts integers within range', () => {
    expect(validatePrepTime(15)).toBe(15);
    expect(validatePrepTime(PREP_TIME_MIN)).toBe(PREP_TIME_MIN);
    expect(validatePrepTime(PREP_TIME_MAX)).toBe(PREP_TIME_MAX);
  });

  it('rejects out-of-range, fractional, and non-numeric values with 400', () => {
    const cases = [0, -5, PREP_TIME_MAX + 1, 12.5, 'x', NaN, null, undefined];
    for (const c of cases) {
      try {
        validatePrepTime(c);
        throw new Error(`should have thrown for ${String(c)}`);
      } catch (e) {
        expect((e as ReturnType<typeof createError>).statusCode).toBe(400);
        expect((e as { code?: string }).code).toBe('INVALID_PREP_TIME');
      }
    }
  });
});

describe('food: spicy-level validation', () => {
  it('accepts 0–3', () => {
    [0, 1, 2, 3].forEach((l) => expect(validateSpicyLevel(l)).toBe(l));
  });
  it('rejects 4 and -1', () => {
    expect(() => validateSpicyLevel(4)).toThrow();
    expect(() => validateSpicyLevel(-1)).toThrow();
  });
});

describe('food: kitchen workflow state machine', () => {
  it('allows the documented forward path', () => {
    expect(canTransition('PREPARING', 'READY')).toBe(true);
    expect(canTransition('READY', 'OUT_FOR_DELIVERY')).toBe(true);
    expect(canTransition('OUT_FOR_DELIVERY', 'DELIVERED')).toBe(true);
  });

  it('allows cancellation while preparing/ready', () => {
    expect(canTransition('PREPARING', 'CANCELLED')).toBe(true);
    expect(canTransition('READY', 'CANCELLED')).toBe(true);
  });

  it('forbids skipping steps and backward moves', () => {
    expect(canTransition('PREPARING', 'DELIVERED')).toBe(false); // can't skip
    expect(canTransition('DELIVERED', 'PREPARING')).toBe(false); // terminal
    expect(canTransition('OUT_FOR_DELIVERY', 'READY')).toBe(false); // no backward
  });

  it('treats terminal states as having no exits', () => {
    expect(KITCHEN_TRANSITIONS.DELIVERED).toEqual([]);
    expect(KITCHEN_TRANSITIONS.CANCELLED).toEqual([]);
  });
});
