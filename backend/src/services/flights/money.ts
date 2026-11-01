// ============================================================
// WMPC Flight Platform — pricing, FX and markup
//
// Money rules:
//   · supplier amounts are kept EXACTLY as the supplier quoted,
//     in the supplier's currency — they are the cost basis and are
//     never silently rounded to NGN;
//   · the customer charge is computed from the supplier total plus
//     the matched markup rule, converted to the charge currency at
//     a snapshotted reference rate;
//   · the snapshot (rate + both amounts) is persisted on the offer
//     and on the booking, so a later FX move cannot change what the
//     customer agreed to pay;
//   · totals are computed in integer minor units (kobo/cents) so
//     float noise can never create a one-cent discrepancy.
// ============================================================

import { getCurrencyRates, REFERENCE_CURRENCY_RATES } from '../currencyRates.service.js';
import type { CabinClass, FlightCategory } from './types.js';

export const DEFAULT_CHARGE_CURRENCY = 'NGN';

/** Currencies each gateway can actually charge in (see gateway adapters). */
export const GATEWAY_CURRENCIES: Record<string, string[]> = {
  WALLET: ['NGN'],
  PAYSTACK: ['NGN', 'GHS', 'ZAR', 'USD', 'KES'],
  FLUTTERWAVE: ['NGN', 'USD', 'EUR', 'GBP', 'GHS', 'KES', 'ZAR'],
  STRIPE: ['NGN', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'CHF'],
  PAYPAL: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'],
};

export const CHECKOUT_METHODS = ['WALLET', 'PAYSTACK', 'FLUTTERWAVE', 'STRIPE', 'PAYPAL'] as const;
export type CheckoutMethod = (typeof CHECKOUT_METHODS)[number];

export function isCheckoutMethod(value: unknown): value is CheckoutMethod {
  return typeof value === 'string' && (CHECKOUT_METHODS as readonly string[]).includes(value);
}

/** Flight money is fiat only; every supported currency has 2 minor digits. */
export function moneyScale(currency: string): number {
  void currency;
  return 2;
}

export function toMinor(value: number | string): number {
  return Math.round(Number(value) * 100);
}

export function fromMinor(minor: number): number {
  return Math.round(minor) / 100;
}

export function round(value: number | string): number {
  return fromMinor(toMinor(Number(value)));
}

export function ceilMoney(value: number | string): number {
  return Math.ceil(Number(value) * 100 - 1e-6) / 100;
}

/** NGN per 1 unit of `currency`. */
export async function ngnPerUnit(currency: string): Promise<number> {
  const code = String(currency || 'NGN').toUpperCase();
  if (code === 'NGN') return 1;
  const { rates } = await getCurrencyRates();
  const rate = rates.find((r) => r.code === code);
  if (!rate) {
    const err = new Error(`Unsupported currency: ${code}`) as Error & { statusCode?: number; code?: string };
    err.statusCode = 400;
    err.code = 'UNSUPPORTED_CURRENCY';
    throw err;
  }
  return 1 / rate.perNgn;
}

export interface ConversionResult {
  amount: number;
  rate: number;
  from: string;
  to: string;
}

/** Convert between any two currencies in the reference table (through NGN). */
export async function convertMoney(amount: number, from: string, to: string): Promise<ConversionResult> {
  const src = String(from || 'NGN').toUpperCase();
  const dst = String(to || 'NGN').toUpperCase();
  if (src === dst) return { amount: round(amount), rate: 1, from: src, to: dst };
  const { rates } = await getCurrencyRates();
  const source = rates.find((r) => r.code === src);
  const target = rates.find((r) => r.code === dst);
  if (!source || !target) {
    const err = new Error(`Unsupported currency pair: ${src}→${dst}`) as Error & { statusCode?: number; code?: string };
    err.statusCode = 400;
    err.code = 'UNSUPPORTED_CURRENCY';
    throw err;
  }
  // perNgn = value of 1 NGN in that currency.
  const rate = target.perNgn / source.perNgn;
  return { amount: fromMinor(Math.round(toMinor(amount) * rate)), rate, from: src, to: dst };
}

export interface MarkupRuleInput {
  id?: number;
  supplierId?: number | null;
  airlineCode?: string | null;
  origin?: string | null;
  destination?: string | null;
  cabin?: string | null;
  category?: string | null;
  commissionPercent: number | string;
  markupPercent: number | string;
  markupFixed: number | string;
  priority?: number;
}

export interface MarkupResult {
  markupAmount: number;
  commissionAmount: number;
  supplierTotal: number;
  customerTotal: number;
  ruleId?: number;
}

/**
 * A rule matches when every non-null dimension equals the quote's value
 * (null = wildcard). Specificity wins over priority: more matched
 * dimensions, then lower priority number.
 */
export function ruleSpecificity(rule: MarkupRuleInput): number {
  return [rule.supplierId, rule.airlineCode, rule.origin, rule.destination, rule.cabin, rule.category]
    .filter((v) => v !== null && v !== undefined && v !== '').length;
}

export function selectMarkupRule(
  rules: Array<MarkupRuleInput & { id: number }>,
  quote: {
    supplierId: number;
    airlineCode: string;
    origin: string;
    destination: string;
    cabin: CabinClass;
    category: FlightCategory;
  },
): (MarkupRuleInput & { id: number }) | null {
  const candidates = rules.filter((rule) => {
    if (rule.supplierId != null && Number(rule.supplierId) !== quote.supplierId) return false;
    if (rule.airlineCode && rule.airlineCode.toUpperCase() !== quote.airlineCode.toUpperCase()) return false;
    if (rule.origin && rule.origin.toUpperCase() !== quote.origin.toUpperCase()) return false;
    if (rule.destination && rule.destination.toUpperCase() !== quote.destination.toUpperCase()) return false;
    if (rule.cabin && rule.cabin.toUpperCase() !== quote.cabin.toUpperCase()) return false;
    if (rule.category && rule.category.toUpperCase() !== quote.category.toUpperCase()) return false;
    return true;
  });
  if (candidates.length === 0) return null;
  candidates.sort((a, b) =>
    ruleSpecificity(b) - ruleSpecificity(a)
    || Number(a.priority ?? 100) - Number(b.priority ?? 100)
    || (a.id ?? 0) - (b.id ?? 0),
  );
  return candidates[0];
}

export function applyMarkup(
  supplierTotal: number,
  rule: MarkupRuleInput | null,
  fallback: { commissionPercent?: number; markupPercent?: number; markupFixed?: number } = {},
): MarkupResult {
  const commissionPercent = Number(rule?.commissionPercent ?? fallback.commissionPercent ?? 0);
  const markupPercent = Number(rule?.markupPercent ?? fallback.markupPercent ?? 0);
  const markupFixed = Number(rule?.markupFixed ?? fallback.markupFixed ?? 0);

  const baseMinor = toMinor(supplierTotal);
  const percentMarkupMinor = Math.round((baseMinor * markupPercent) / 100);
  const commissionMinor = Math.round((baseMinor * commissionPercent) / 100);
  const markupMinor = percentMarkupMinor + toMinor(markupFixed);

  return {
    markupAmount: fromMinor(markupMinor),
    commissionAmount: fromMinor(commissionMinor),
    supplierTotal: fromMinor(baseMinor),
    customerTotal: fromMinor(baseMinor + markupMinor),
    ruleId: rule?.id,
  };
}

/** Price quote in the charge currency and the supplier currency. */
export interface PricedQuote {
  supplierTotal: number;
  supplierCurrency: string;
  markupAmountSupplierCurrency: number;
  commissionAmountSupplierCurrency: number;
  customerTotalSupplierCurrency: number;
  chargeCurrency: string;
  chargeAmount: number;
  markupAmountChargeCurrency: number;
  commissionAmountChargeCurrency: number;
  fxRate: number;
}

export async function priceQuote(input: {
  supplierTotal: number;
  supplierCurrency: string;
  chargeCurrency: string;
  rule: MarkupRuleInput | null;
  fallback?: { commissionPercent?: number; markupPercent?: number; markupFixed?: number };
}): Promise<PricedQuote> {
  const applied = applyMarkup(input.supplierTotal, input.rule, input.fallback);
  const chargeCurrency = String(input.chargeCurrency || DEFAULT_CHARGE_CURRENCY).toUpperCase();
  const supplierCurrency = String(input.supplierCurrency || chargeCurrency).toUpperCase();
  const converted = await convertMoney(applied.customerTotal, supplierCurrency, chargeCurrency);
  const rate = converted.rate;
  return {
    supplierTotal: applied.supplierTotal,
    supplierCurrency,
    markupAmountSupplierCurrency: applied.markupAmount,
    commissionAmountSupplierCurrency: applied.commissionAmount,
    customerTotalSupplierCurrency: applied.customerTotal,
    chargeCurrency,
    chargeAmount: ceilMoney(converted.amount),
    markupAmountChargeCurrency: fromMinor(Math.round(toMinor(applied.markupAmount) * rate)),
    commissionAmountChargeCurrency: fromMinor(Math.round(toMinor(applied.commissionAmount) * rate)),
    fxRate: rate,
  };
}

/** Currencies available in the storefront (charge currencies with a real rail). */
export function supportedChargeCurrencies(): string[] {
  const set = new Set<string>(['NGN']);
  for (const currencies of Object.values(GATEWAY_CURRENCIES)) currencies.forEach((c) => set.add(c));
  return [...set].sort();
}

export function referenceRate(currency: string): number | undefined {
  return REFERENCE_CURRENCY_RATES.find((r) => r.code === currency.toUpperCase())?.perNgn;
}

/** Payment-method availability for a charge currency. */
export function methodsForCurrency(currency: string): CheckoutMethod[] {
  const code = String(currency || 'NGN').toUpperCase();
  return CHECKOUT_METHODS.filter((method) => (GATEWAY_CURRENCIES[method] ?? []).includes(code));
}
