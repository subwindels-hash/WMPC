import { describe, it, expect } from 'vitest';
import { shouldSendReminder } from '../src/services/cartRecovery.service.js';

describe('Abandoned cart recovery', () => {
  const HOUR = 60 * 60 * 1000;

  it('sends reminder exactly after threshold and never twice', () => {
    expect(shouldSendReminder(HOUR, HOUR, null)).toBe(true);
    expect(shouldSendReminder(HOUR - 1, HOUR, null)).toBe(false);
    expect(shouldSendReminder(24 * HOUR, HOUR, new Date())).toBe(false);
  });
});
