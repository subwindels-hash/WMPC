export const DEFAULT_PRODUCT_CODE = 'WMPC-GIFT-CARD';
/** Shared read-only eligibility policy for pre-provenance catalogue ladders. */
export function legacyLadderDecision(input: {
  currency: string;
  baseCurrency: string;
  activeRows: ReadonlyArray<{ derivation: string | null }>;
  storedRateAvailable: boolean;
}): { retire: boolean; reason: string } {
  const code = String(input.currency).trim().toUpperCase();
  const base = String(input.baseCurrency).trim().toUpperCase();
  if (input.activeRows.length === 0) return { retire: false, reason: 'NOTHING_ON_SALE' };
  if (code === base) {
    return { retire: false, reason: 'BASE_CURRENCY' };
  }
  if (input.activeRows.some((row) => row.derivation !== 'LEGACY_SEED')) {
    return { retire: false, reason: 'ALREADY_DERIVED' };
  }
  if (input.storedRateAvailable) {
    return { retire: false, reason: 'REFRESH_WILL_SUPERSEDE' };
  }
  return { retire: true, reason: 'LEGACY_VALUE_WITHOUT_RATE' };
}

