import { describe, expect, it } from 'vitest';
import {
  formatGovAmount,
  formatGovStateCode,
  govAvailabilityLabel,
  govProviderNotice,
  type GovServiceListItem,
} from '@/lib/governmentServices';

/**
 * Government Services & Payments — Slice 1 presentation helpers (issue #225).
 * The honesty rules live here: a null amount is always "as assessed",
 * never an invented figure, and the provider notice never claims a live
 * payment rail that is not configured and active.
 */
const baseItem: GovServiceListItem = {
  id: 1,
  name: 'Test service',
  description: null,
  amount: null,
  amountLabel: null,
  currency: 'NGN',
  status: 'UNAVAILABLE',
  availability: 'UNAVAILABLE',
  source: 'ADMIN_MANAGED',
  isDevFixture: false,
  agency: { id: 1, name: 'Agency', level: 'STATE', stateCode: 'LAGOS', lgaCode: null, status: 'UNAVAILABLE' },
};

describe('formatGovStateCode', () => {
  it('title-cases single and multi-word codes', () => {
    expect(formatGovStateCode('LAGOS')).toBe('Lagos');
    expect(formatGovStateCode('AKWA IBOM')).toBe('Akwa Ibom');
    expect(formatGovStateCode(' fct ')).toBe('Fct');
  });
});

describe('formatGovAmount', () => {
  it('never invents an amount when the charge is provider-assessed', () => {
    expect(formatGovAmount(baseItem)).toBe('As assessed');
  });

  it('prefers an explicit amount label', () => {
    expect(formatGovAmount({ ...baseItem, amountLabel: 'From NGN 500' })).toBe('From NGN 500');
  });

  it('formats a published amount in the service currency', () => {
    const formatted = formatGovAmount({ ...baseItem, amount: '1250.5' });
    expect(formatted).toContain('1,250.50');
  });

  it('falls back to as-assessed for an unparseable amount', () => {
    expect(formatGovAmount({ ...baseItem, amount: 'not-a-number' })).toBe('As assessed');
  });
});

describe('govAvailabilityLabel', () => {
  it('labels availability exactly as the server derived it', () => {
    expect(govAvailabilityLabel('AVAILABLE')).toBe('Available');
    expect(govAvailabilityLabel('UNAVAILABLE')).toBe('Not available yet');
  });
});

describe('govProviderNotice', () => {
  it('is honest in all three provider states', () => {
    expect(govProviderNotice({ configured: false, active: false, environment: 'SANDBOX', status: 'NOT_CONFIGURED' }))
      .toContain('not connected yet');
    expect(govProviderNotice({ configured: true, active: false, environment: 'SANDBOX', status: 'SANDBOX_READY' }))
      .toContain('not active');
    expect(govProviderNotice({ configured: true, active: true, environment: 'SANDBOX', status: 'SANDBOX_READY' }))
      .toContain('sandbox');
  });
});
