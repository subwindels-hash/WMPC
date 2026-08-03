import { describe, it, expect } from 'vitest';
import { DISPUTE_TRANSITIONS, canTransitionDispute } from '../src/services/dispute.service.js';

describe('disputes: workflow state machine', () => {
  it('allows the documented resolution paths', () => {
    expect(canTransitionDispute('OPEN', 'UNDER_REVIEW')).toBe(true);
    expect(canTransitionDispute('OPEN', 'RESOLVED')).toBe(true);
    expect(canTransitionDispute('OPEN', 'ESCALATED')).toBe(true);
    expect(canTransitionDispute('UNDER_REVIEW', 'RESOLVED')).toBe(true);
    expect(canTransitionDispute('ESCALATED', 'RESOLVED')).toBe(true);
    expect(canTransitionDispute('RESOLVED', 'CLOSED')).toBe(true);
  });

  it('forbids reopening closed disputes and backward moves', () => {
    expect(canTransitionDispute('CLOSED', 'OPEN')).toBe(false);
    expect(canTransitionDispute('RESOLVED', 'OPEN')).toBe(false);
    expect(canTransitionDispute('CLOSED', 'RESOLVED')).toBe(false);
  });

  it('treats CLOSED as terminal', () => {
    expect(DISPUTE_TRANSITIONS.CLOSED).toEqual([]);
  });
});
