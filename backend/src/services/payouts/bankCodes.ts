// ============================================================
// WMPC — Nigerian bank codes for payout recipient creation (Session 38)
//
// Paystack and Flutterwave both require a numeric bank code when creating a
// transfer recipient. WMPC stores bank *names* on settlement accounts, so this
// map is the documented bridge. A vendor whose bank is not listed must have
// `provider_connection` set to {"bank_code":"…"} (or the deployment-level
// PAYOUT_DEFAULT_BANK_CODE) — the adapters refuse to guess a code rather than
// send money to the wrong institution.
// ============================================================

export const NIGERIAN_BANK_CODES: Record<string, string> = {
  'access bank': '044',
  'access bank plc': '044',
  'citibank': '023',
  'citibank nigeria': '023',
  'ecobank': '050',
  'ecobank nigeria': '050',
  'fidelity bank': '070',
  'first bank': '011',
  'first bank of nigeria': '011',
  'first city monument bank': '214',
  fcmb: '214',
  'globus bank': '00103',
  'gtbank': '058',
  'guaranty trust bank': '058',
  'heritage bank': '030',
  'jaiz bank': '301',
  'keystone bank': '082',
  'kuda bank': '50211',
  kuda: '50211',
  'moniepoint mfb': '50515',
  moniepoint: '50515',
  'opay digital services': '999992',
  opay: '999992',
  'palmpay': '999991',
  'parallex bank': '104',
  'polaris bank': '076',
  'premium trust bank': '105',
  'providus bank': '101',
  'stanbic ibtc bank': '221',
  'standard chartered bank': '068',
  'sterling bank': '232',
  'suntrust bank': '100',
  'union bank': '032',
  'united bank for africa': '033',
  uba: '033',
  'unity bank': '215',
  'wema bank': '035',
  'zenith bank': '057',
  zenith: '057',
};

export function lookupNigerianBankCode(bankName: string | null | undefined): string | null {
  if (!bankName) return null;
  const normalised = bankName.trim().toLowerCase().replace(/\s+plc\.?$/, '').replace(/\s+/g, ' ');
  return NIGERIAN_BANK_CODES[normalised] ?? NIGERIAN_BANK_CODES[normalised.replace(' plc', '')] ?? null;
}
