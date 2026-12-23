import { describe, expect, it } from 'vitest';
import type { GovernmentServiceField } from '@prisma/client';
import {
  evaluateReportedStatus,
  outcomeForProviderError,
  type ReportedPaymentEvidence,
} from '../src/services/government/paymentVerification.service.js';
import { validateCustomFields } from '../src/services/government/paymentLifecycle.service.js';
import { GovProviderError } from '../src/services/government/providerContract.js';

/**
 * Government payment verification — pure evaluation rules (issue #225,
 * Slice 3). PAID settles only on complete matching evidence; every
 * gap is a fail-closed MISMATCH. No database involved.
 */
const EXPECTED = { amount: '1250.50', currency: 'NGN' };

function reported(partial: Partial<ReportedPaymentEvidence>): ReportedPaymentEvidence {
  return {
    status: 'PAID',
    providerStatus: 'PAID',
    amount: '1250.50',
    currency: 'NGN',
    paidAt: null,
    ...partial,
  };
}

describe('evaluateReportedStatus', () => {
  it('confirms PAID when amount and currency match canonically', () => {
    expect(evaluateReportedStatus(EXPECTED, reported({ amount: '1250.5' }))).toEqual({
      outcome: 'PAID_CONFIRMED',
      detail: null,
    });
    // Currency case is normalised by the adapter contract.
    expect(evaluateReportedStatus(EXPECTED, reported({ currency: 'ngn' })).outcome).toBe('PAID_CONFIRMED');
  });

  it('fails closed on amount mismatch', () => {
    expect(evaluateReportedStatus(EXPECTED, reported({ amount: '1250.51' }))).toEqual({
      outcome: 'MISMATCH',
      detail: 'AMOUNT_MISMATCH',
    });
    expect(evaluateReportedStatus(EXPECTED, reported({ amount: 'not-a-number' }))).toEqual({
      outcome: 'MISMATCH',
      detail: 'AMOUNT_MISMATCH',
    });
  });

  it('fails closed on currency mismatch', () => {
    expect(evaluateReportedStatus(EXPECTED, reported({ currency: 'USD' }))).toEqual({
      outcome: 'MISMATCH',
      detail: 'CURRENCY_MISMATCH',
    });
  });

  it('fails closed when a PAID claim does not report amount or currency', () => {
    expect(evaluateReportedStatus(EXPECTED, reported({ amount: null }))).toEqual({
      outcome: 'MISMATCH',
      detail: 'AMOUNT_UNREPORTED',
    });
    expect(evaluateReportedStatus(EXPECTED, reported({ currency: null }))).toEqual({
      outcome: 'MISMATCH',
      detail: 'CURRENCY_UNREPORTED',
    });
  });

  it('maps non-PAID provider statuses without settling', () => {
    expect(evaluateReportedStatus(EXPECTED, reported({ status: 'FAILED' })).outcome).toBe('FAILED_CONFIRMED');
    expect(evaluateReportedStatus(EXPECTED, reported({ status: 'PENDING' })).outcome).toBe('PENDING_CONFIRMED');
    // UNKNOWN must never read as paid, whatever the amounts say.
    expect(
      evaluateReportedStatus(EXPECTED, reported({ status: 'UNKNOWN', providerStatus: 'SOMETHING_NEW' })).outcome,
    ).toBe('UNKNOWN_STATUS');
  });
});

describe('outcomeForProviderError', () => {
  it('maps the closed provider taxonomy onto verification outcomes', () => {
    const cases: Array<[Parameters<typeof outcomeForProviderError>[0]['code'], string]> = [
      ['PROVIDER_UNAVAILABLE', 'PROVIDER_UNAVAILABLE'],
      ['PROVIDER_NOT_CONFIGURED', 'PROVIDER_UNAVAILABLE'],
      ['PROVIDER_REJECTED', 'PROVIDER_REJECTED'],
      ['ENVIRONMENT_FORBIDDEN', 'PROVIDER_REJECTED'],
      ['PROVIDER_RESPONSE_INVALID', 'RESPONSE_INVALID'],
      ['SIGNATURE_INVALID', 'RESPONSE_INVALID'],
    ];
    for (const [code, outcome] of cases) {
      expect(outcomeForProviderError(new GovProviderError(code, 'x'))).toBe(outcome);
    }
  });
});

function field(partial: Partial<GovernmentServiceField>): GovernmentServiceField {
  return {
    id: 1,
    service_id: 1,
    field_key: 'payer_name',
    label: 'Payer name',
    field_type: 'TEXT',
    required: false,
    help_text: null,
    options: null,
    sort_order: 1,
    created_at: new Date(),
    updated_at: new Date(),
    ...partial,
  } as GovernmentServiceField;
}

function thrownCode(fn: () => unknown): string | undefined {
  try {
    fn();
    return undefined;
  } catch (error) {
    return (error as { code?: string }).code;
  }
}

describe('validateCustomFields', () => {
  const fields = [
    field({ field_key: 'payer_name', required: true }),
    field({ id: 2, field_key: 'contact_email', field_type: 'EMAIL' }),
    field({ id: 3, field_key: 'plan', field_type: 'SELECT', options: ['BASIC', 'PRO'] }),
  ];

  it('trims values, drops absent optionals, and returns a clean map', () => {
    expect(validateCustomFields(fields, { payer_name: '  Ada Lovelace ', plan: 'PRO' })).toEqual({
      payer_name: 'Ada Lovelace',
      plan: 'PRO',
    });
  });

  it('rejects missing required fields and unknown keys fail-closed', () => {
    expect(thrownCode(() => validateCustomFields(fields, {}))).toBe('GOVERNMENT_FIELD_REQUIRED');
    expect(thrownCode(() => validateCustomFields(fields, { payer_name: 'Ada', bogus: 'x' }))).toBe(
      'GOVERNMENT_FIELD_UNKNOWN',
    );
  });

  it('validates typed values (email, select membership)', () => {
    expect(
      thrownCode(() => validateCustomFields(fields, { payer_name: 'Ada', contact_email: 'not-an-email' })),
    ).toBe('GOVERNMENT_FIELD_INVALID');
    expect(thrownCode(() => validateCustomFields(fields, { payer_name: 'Ada', plan: 'ENTERPRISE' }))).toBe(
      'GOVERNMENT_FIELD_INVALID',
    );
    expect(
      validateCustomFields(fields, { payer_name: 'Ada', contact_email: 'ada@example.com', plan: 'BASIC' }),
    ).toEqual({ payer_name: 'Ada', contact_email: 'ada@example.com', plan: 'BASIC' });
  });

  it('returns null when nothing was submitted and nothing is required', () => {
    expect(validateCustomFields([field({ required: false })], undefined)).toBeNull();
    expect(validateCustomFields([], {})).toBeNull();
  });
});
