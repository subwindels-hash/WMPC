/**
 * Health benefits & insurance information — deliberately conservative.
 *
 * WMPC claims NO insurer/HMO partnership until one is configured by an
 * operator in HEALTHCARE_INSURER_INTEGRATIONS (JSON array of
 * { id, name, countries, type }). With none configured, coverage checks
 * return NOT_INTEGRATED and tell the user exactly how cover is confirmed
 * today (directly with the insurer/provider, receipts for reimbursement
 * where the insurer allows it). Nothing fabricated, nothing implied.
 */

export interface InsurerIntegration {
  id: string;
  name: string;
  countries: string[];
  type: 'INSURER' | 'HMO' | 'EMPLOYER_PROGRAMME' | 'PUBLIC_SCHEME';
}

export function configuredInsurerIntegrations(): InsurerIntegration[] {
  const raw = process.env.HEALTHCARE_INSURER_INTEGRATIONS;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is InsurerIntegration =>
        x && typeof x.id === 'string' && typeof x.name === 'string' && Array.isArray(x.countries),
    );
  } catch {
    return [];
  }
}

export function benefitsOverview(country?: string) {
  const integrations = configuredInsurerIntegrations().filter(
    (i) => !country || i.countries.includes(country.toUpperCase()),
  );
  return {
    country: country?.toUpperCase() ?? null,
    directBillingAvailable: integrations.length > 0,
    integrations,
    howCoverWorksToday: integrations.length
      ? 'The integrations listed settle eligible claims directly. For anything else, pay the provider and use your itemised WMPC receipt to claim from your insurer where your policy allows it.'
      : 'WMPC has no direct insurer or HMO billing integration in place yet, so WMPC cannot check your cover or bill an insurer for you. You pay the verified provider directly; your itemised order receipt can be submitted to your insurer for reimbursement where your policy allows it.',
    steps: [
      'Check your policy documents or insurer app for outpatient, pharmacy and telehealth cover.',
      'Confirm with the WMPC provider before booking whether they work with your insurer directly.',
      'Keep your WMPC receipts and prescription records from your account for any reimbursement claim.',
      'If your employer offers a health programme, ask HR which providers you must use — WMPC enrolment does not replace an employer scheme.',
    ],
    notice: 'WMPC is a marketplace, not an insurer. Coverage decisions are made solely by your insurer under your policy.',
  };
}

export function checkBenefitsCover(input: { insurer?: string; country?: string; serviceCategory?: string }) {
  const integrations = configuredInsurerIntegrations();
  const wanted = String(input.insurer ?? '').trim().toLowerCase();
  const match = wanted
    ? integrations.find((i) => i.id.toLowerCase() === wanted || i.name.toLowerCase() === wanted)
    : undefined;
  if (match && (!input.country || match.countries.includes(input.country.toUpperCase()))) {
    return {
      status: 'INTEGRATION_AVAILABLE' as const,
      insurer: match,
      message: `${match.name} has a configured WMPC integration for ${match.countries.join(', ')}. Present your member details to the provider before booking so eligibility can be confirmed at source.`,
      disclaimer: 'Final eligibility and coverage are confirmed by the insurer, not WMPC.',
    };
  }
  return {
    status: 'NOT_INTEGRATED' as const,
    insurer: null,
    message:
      'WMPC cannot check cover with this insurer yet because no direct integration is in place. Confirm cover with your insurer before booking, pay the verified provider directly, and keep your itemised WMPC receipt for a reimbursement claim where your policy allows it.',
    disclaimer: 'WMPC is not an insurer and cannot guarantee reimbursement.',
  };
}
