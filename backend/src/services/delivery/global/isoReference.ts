// ISO reference validation for the global logistics registry.
//
// Country: ISO 3166-1 alpha-2. Currency: ISO 4217 alphabetic.
// Sources are the runtime ICU data (Node >= 18 full-icu): currency codes
// come from Intl.supportedValuesOf('currency'); region validity is checked
// through Intl.DisplayNames, which echoes the code back for unknown regions.
// Limitation: results depend on the ICU/CLDR version shipped with the Node
// runtime, and no country<->currency association or currency minor-unit
// exponent is inferred here — rates store integer minor units supplied by
// the administrator, and no payment calculation consumes them yet.

const currencyCodes: ReadonlySet<string> | null = (() => {
  try {
    return new Set(Intl.supportedValuesOf('currency'));
  } catch {
    return null;
  }
})();

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

export function isValidCountryCode(value: string): boolean {
  if (!/^[A-Z]{2}$/.test(value)) return false;
  try {
    const name = regionNames.of(value);
    // `of()` is typed `string | undefined` (TS 5.7 lib) — treat "no CLDR name"
    // as an invalid region and fail closed, matching the currency guard below.
    return name !== undefined && name !== value && !/unknown/i.test(name);
  } catch {
    return false;
  }
}

export function isValidCurrencyCode(value: string): boolean {
  if (!/^[A-Z]{3}$/.test(value)) return false;
  // Fail closed if the runtime lacks ICU currency data.
  if (!currencyCodes) return false;
  return currencyCodes.has(value);
}
