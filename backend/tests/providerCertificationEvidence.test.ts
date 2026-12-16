import { describe, expect, it } from 'vitest';
import { splitNigeriaCertificationResults } from '../scripts/provider-certification-evidence.js';

describe('per-provider certification evidence partitioning', () => {
  it('emits a separate evidence slice for every Nigerian integration and maps Truphone to 1GLOBAL', () => {
    const checks = [
      'nigeria.vtpass.balance',
      'nigeria.twilio.account-reachable',
      'nigeria.vonage.account-balance',
      'nigeria.airalo.oauth-and-packages',
      'nigeria.truphone.oauth-and-offerings',
      'nigeria.reloadly.oauth',
      'nigeria.herosms.balance',
    ].map((check) => ({ check, status: 'passed' as const, durationMs: 1, detail: 'synthetic test' }));

    const slices = splitNigeriaCertificationResults(checks);
    expect(slices.map(({ provider }) => provider)).toEqual([
      'vtpass', 'twilio', 'vonage', 'airalo', '1global', 'reloadly', 'herosms',
    ]);
    expect(slices.map(({ results }) => results.map(({ check }) => check))).toEqual(
      checks.map(({ check }) => [check]),
    );
  });

  it('includes shared capability evidence in every provider report while keeping permanent mutation skips provider-local', () => {
    const shared = {
      check: 'nigeria.capability-registry-has-evidence-path',
      status: 'passed' as const,
      durationMs: 1,
      detail: 'all advertised operations mapped',
    };
    const twilioMutation = {
      check: 'nigeria.twilio.number-provision-release',
      status: 'skipped' as const,
      durationMs: 0,
      detail: 'never executed by certification',
    };
    const checks = [shared, twilioMutation];
    const slices = splitNigeriaCertificationResults(checks);

    expect(slices.every(({ results }) => results.some(({ check }) => check === shared.check))).toBe(true);
    expect(slices.find(({ provider }) => provider === 'twilio')?.results).toContain(twilioMutation);
    expect(slices.filter(({ provider }) => provider !== 'twilio')
      .every(({ results }) => !results.includes(twilioMutation))).toBe(true);
  });
});
