import { describe, expect, it } from 'vitest';
import {
  deriveAvailability,
  desiredGovEnvironment,
  normalizeGovQuery,
  parseGovernmentLevel,
} from '../src/services/governmentCatalogue.service.js';

/**
 * Government Services & Payments — Slice 1 catalogue pure rules (issue #225).
 *
 * Availability is the core safety rule of the directory: purchasable only
 * when agency AND service are AVAILABLE and the provider configuration is
 * active. Everything else must fail closed to UNAVAILABLE. These tests pin
 * that truth table without a database.
 */
describe('government catalogue availability (fail-closed)', () => {
  it('is AVAILABLE only when service, agency and provider are all ready', () => {
    expect(
      deriveAvailability({ serviceStatus: 'AVAILABLE', agencyStatus: 'AVAILABLE', providerActive: true }),
    ).toBe('AVAILABLE');
  });

  it('is UNAVAILABLE when the provider is not active, even for available services', () => {
    expect(
      deriveAvailability({ serviceStatus: 'AVAILABLE', agencyStatus: 'AVAILABLE', providerActive: false }),
    ).toBe('UNAVAILABLE');
  });

  it('is UNAVAILABLE when the service is not available', () => {
    for (const status of ['UNAVAILABLE', 'DISABLED'] as const) {
      expect(
        deriveAvailability({ serviceStatus: status, agencyStatus: 'AVAILABLE', providerActive: true }),
      ).toBe('UNAVAILABLE');
    }
  });

  it('is UNAVAILABLE when the agency is not available', () => {
    for (const status of ['UNAVAILABLE', 'DISABLED'] as const) {
      expect(
        deriveAvailability({ serviceStatus: 'AVAILABLE', agencyStatus: status, providerActive: true }),
      ).toBe('UNAVAILABLE');
    }
  });
});

describe('government level parsing', () => {
  it('accepts the four levels case-insensitively with whitespace trimmed', () => {
    expect(parseGovernmentLevel('FEDERAL')).toBe('FEDERAL');
    expect(parseGovernmentLevel('state')).toBe('STATE');
    expect(parseGovernmentLevel(' fct ')).toBe('FCT');
    expect(parseGovernmentLevel('Local')).toBe('LOCAL');
  });

  it('rejects unknown or non-string levels', () => {
    expect(parseGovernmentLevel('NATIONAL')).toBeNull();
    expect(parseGovernmentLevel('')).toBeNull();
    expect(parseGovernmentLevel(undefined)).toBeNull();
    expect(parseGovernmentLevel(42)).toBeNull();
    expect(parseGovernmentLevel(null)).toBeNull();
  });
});

describe('government search normalisation', () => {
  it('trims and collapses whitespace, nulls empty input', () => {
    expect(normalizeGovQuery('  passport   renewal ')).toBe('passport renewal');
    expect(normalizeGovQuery('   ')).toBeNull();
    expect(normalizeGovQuery(undefined)).toBeNull();
    expect(normalizeGovQuery(7)).toBeNull();
  });

  it('caps over-long terms', () => {
    const term = normalizeGovQuery('a'.repeat(250));
    expect(term).toHaveLength(100);
  });
});

describe('desired government payments environment', () => {
  it('defaults to SANDBOX and only switches on an exact PRODUCTION value', () => {
    expect(desiredGovEnvironment({})).toBe('SANDBOX');
    expect(desiredGovEnvironment({ WMPC_GOV_PAYMENTS_ENVIRONMENT: 'sandbox' })).toBe('SANDBOX');
    expect(desiredGovEnvironment({ WMPC_GOV_PAYMENTS_ENVIRONMENT: 'PRODUCTION' })).toBe('PRODUCTION');
    expect(desiredGovEnvironment({ WMPC_GOV_PAYMENTS_ENVIRONMENT: 'production ' })).toBe('PRODUCTION');
    expect(desiredGovEnvironment({ WMPC_GOV_PAYMENTS_ENVIRONMENT: 'live' })).toBe('SANDBOX');
  });
});
