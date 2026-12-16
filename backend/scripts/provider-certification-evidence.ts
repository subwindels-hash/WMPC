export interface ProviderCertificationCheck {
  check: string;
  status: 'passed' | 'failed' | 'skipped';
  durationMs: number;
  detail: string;
}

export interface ProviderEvidenceSlice {
  provider: string;
  results: ProviderCertificationCheck[];
}

/**
 * The Nigeria certification job exercises multiple independent adapters. Keep
 * its historical combined report, but also split its checks into auditable
 * provider-level evidence files. The 1GLOBAL integration is named `truphone`
 * in the existing adapter/check identifiers; its evidence is labelled by the
 * commercial provider name used by the certification plan.
 */
const NIGERIAN_PROVIDER_REPORTS = [
  { provider: 'vtpass', checkPrefix: 'nigeria.vtpass.' },
  { provider: 'twilio', checkPrefix: 'nigeria.twilio.' },
  { provider: 'vonage', checkPrefix: 'nigeria.vonage.' },
  { provider: 'airalo', checkPrefix: 'nigeria.airalo.' },
  { provider: '1global', checkPrefix: 'nigeria.truphone.' },
  { provider: 'reloadly', checkPrefix: 'nigeria.reloadly.' },
  { provider: 'herosms', checkPrefix: 'nigeria.herosms.' },
] as const;

const SHARED_NIGERIAN_CHECKS = new Set([
  'nigeria.capability-registry-has-evidence-path',
]);

export function splitNigeriaCertificationResults(
  results: readonly ProviderCertificationCheck[],
): ProviderEvidenceSlice[] {
  return NIGERIAN_PROVIDER_REPORTS.map(({ provider, checkPrefix }) => ({
    provider,
    results: results.filter((result) =>
      result.check.startsWith(checkPrefix) || SHARED_NIGERIAN_CHECKS.has(result.check),
    ),
  }));
}
