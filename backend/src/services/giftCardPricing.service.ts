// ============================================================
// WMPC Gift Card pricing — the only place a card value becomes a price.
//
// Three numbers are kept strictly apart, because conflating them is what
// produced the "$5 card shown as ₦5,000" defect:
//
//   1. FACE VALUE   — the card's own value in its issuing currency
//                     (`gift_card_denominations.face_value`). Immutable for the
//                     life of the card. Display currency never changes it.
//   2. DISPLAY VALUE — the face value converted into the currency the buyer
//                     asked to see, at an audited rate, labelled as a
//                     conversion, with the rate/provider/timestamp attached.
//                     Informational: it moves no money.
//   3. PURCHASE PRICE — what the buyer is actually charged: face value +
//                     platform fee + tax + any disclosed conversion charge,
//                     in the CHARGE currency (the card's issuing currency
//                     unless an administrator explicitly enabled charging a
//                     converted amount for that pair).
//
// All arithmetic is integer minor units (giftCardMoney). Every payload this
// module returns carries both the exact minor-unit integer and the canonical
// decimal string, so a receipt, an order row, a ledger entry and an audit log
// can all be compared digit-for-digit.
// ============================================================

import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';
import { env } from '../config/env.js';
import {
  bpsOf,
  fromMinorUnits,
  minorUnitDigits,
  normalizeCurrencyCode,
  toMinorUnits,
  totalCharge,
  type MinorUnits,
} from './giftCardMoney.js';
import {
  convertGiftCardAmount,
  getGiftCardFxConfig,
  type GiftCardConversion,
  type GiftCardFxQuote,
  type GiftCardRateDeps,
} from './giftCardFx.service.js';
import { currencySymbol, formatGiftCardValue } from './giftCardDesign.js';

// ------------------------------------------------------------------
// Payload shapes (JSON-safe: no bigint crosses the API boundary)
// ------------------------------------------------------------------

/** A monetary amount in one currency, exact and displayable. */
export interface MoneyPayload {
  /** Canonical decimal string in major units ("7750.00"). */
  amount: string;
  /** Integer minor units as a decimal string ("775000") — the exact value. */
  minor_units: string;
  currency: string;
  /** ISO-4217 minor-unit exponent used for rounding. */
  digits: number;
  /** Grouped, symbol-prefixed label for the storefront ("₦7,750"). */
  formatted: string;
  symbol: string;
}

export function moneyPayload(minor: MinorUnits, currency: string): MoneyPayload {
  const code = normalizeCurrencyCode(currency);
  const amount = fromMinorUnits(minor, code);
  return {
    amount,
    minor_units: minor.toString(),
    currency: code,
    digits: minorUnitDigits(code),
    formatted: formatGiftCardValue(amount, code),
    symbol: currencySymbol(code),
  };
}

/** Provenance of the rate behind a converted figure. */
export interface FxPayload {
  from: string;
  to: string;
  /** Rate actually applied (market rate + disclosed markup). */
  rate: string;
  /** Market rate before any markup. */
  market_rate: string;
  markup_bps: number;
  provider: string;
  source: string;
  retrieved_at: string;
  converted_at: string;
  age_minutes: number;
  max_rate_age_minutes: number;
  /** Pivot currency when the pair was triangulated (null for a direct row). */
  via: string | null;
}

export function fxPayload(quote: GiftCardFxQuote, markupBps: number, appliedRate: string): FxPayload {
  return {
    from: quote.from,
    to: quote.to,
    rate: appliedRate,
    market_rate: quote.rate,
    markup_bps: markupBps,
    provider: quote.provider,
    source: quote.source,
    retrieved_at: quote.retrievedAt,
    converted_at: quote.resolvedAt,
    age_minutes: quote.ageMinutes,
    max_rate_age_minutes: quote.maxRateAgeMinutes,
    via: quote.via ?? null,
  };
}

/** The face value shown in the buyer's selected currency. */
export interface DisplayValuePayload {
  status: GiftCardConversion['status'];
  /** Currency the buyer asked to see the value in. */
  currency: string;
  value: MoneyPayload | null;
  fx: FxPayload | null;
  /** Human-readable explanation — always present when the value is null. */
  notice: string | null;
}

// ------------------------------------------------------------------
// Purchase-price breakdown
// ------------------------------------------------------------------

export interface GiftCardPriceLine {
  key: 'FACE_VALUE' | 'PLATFORM_FEE' | 'TAX' | 'CONVERSION_CHARGE';
  label: string;
  amount: MoneyPayload;
  /** Basis points this line represents, when it is a percentage charge. */
  bps: number | null;
}

export interface GiftCardPriceBreakdown {
  /** Currency the buyer is charged in. */
  currency: string;
  face_value: MoneyPayload;
  platform_fee: MoneyPayload;
  tax: MoneyPayload;
  conversion_charge: MoneyPayload;
  /** What the buyer pays. This — not the face value — is the charge. */
  total: MoneyPayload;
  lines: GiftCardPriceLine[];
  tax_status: 'RESOLVED' | 'RESOLVED_AT_CHECKOUT';
  /** True when total !== face value, i.e. something is being added on top. */
  has_additional_charges: boolean;
  note: string;
}

export interface BuildPriceInput {
  currency: string;
  /** The card's face value in the CHARGE currency, in minor units. */
  faceValueMinor: MinorUnits;
  platformFeeBps?: number;
  /** Tax already resolved by the tax engine (minor units). Omit → resolved at checkout. */
  taxMinor?: MinorUnits | null;
  conversionChargeBps?: number;
  /** Disclosed conversion charge when it is a flat amount rather than bps. */
  conversionChargeMinor?: MinorUnits | null;
}

/**
 * Compose the price breakdown. Pure and exact: the same call at quote time, at
 * order creation and at payment revalidation must produce the same total, which
 * is what makes the "amount you saw is the amount you paid" guarantee testable.
 */
export function buildGiftCardPrice(input: BuildPriceInput): GiftCardPriceBreakdown {
  const currency = normalizeCurrencyCode(input.currency);
  const faceValue = input.faceValueMinor;
  if (faceValue < 0n) throw createError(400, 'INVALID_AMOUNT', 'Face value cannot be negative');

  const platformFeeBps = Math.max(0, Math.trunc(input.platformFeeBps ?? 0));
  const conversionChargeBps = Math.max(0, Math.trunc(input.conversionChargeBps ?? 0));
  const platformFee = bpsOf(faceValue, platformFeeBps, 'platformFeeBps');
  const conversionCharge = input.conversionChargeMinor ?? bpsOf(faceValue, conversionChargeBps, 'conversionChargeBps');
  const taxMinor = input.taxMinor ?? 0n;
  const taxResolved = input.taxMinor !== undefined && input.taxMinor !== null;
  const total = totalCharge({ faceValue, platformFee, tax: taxMinor, conversionCharge });

  const face = moneyPayload(faceValue, currency);
  const fee = moneyPayload(platformFee, currency);
  const tax = moneyPayload(taxMinor, currency);
  const conversion = moneyPayload(conversionCharge, currency);
  const totalPayload = moneyPayload(total, currency);

  const lines: GiftCardPriceLine[] = [
    { key: 'FACE_VALUE', label: `Card value (${currency})`, amount: face, bps: null },
  ];
  if (platformFee > 0n) lines.push({ key: 'PLATFORM_FEE', label: 'WMPC platform fee', amount: fee, bps: platformFeeBps });
  if (conversionCharge > 0n) lines.push({ key: 'CONVERSION_CHARGE', label: 'Currency conversion charge', amount: conversion, bps: conversionChargeBps });
  if (taxMinor > 0n || taxResolved) lines.push({ key: 'TAX', label: 'Tax', amount: tax, bps: null });

  return {
    currency,
    face_value: face,
    platform_fee: fee,
    tax,
    conversion_charge: conversion,
    total: totalPayload,
    lines,
    tax_status: taxResolved ? 'RESOLVED' : 'RESOLVED_AT_CHECKOUT',
    has_additional_charges: total !== faceValue,
    note: taxResolved
      ? `You pay ${totalPayload.formatted} (${currency}). The card keeps its ${face.formatted} value.`
      : `Card value ${face.formatted}; tax is calculated at checkout. You pay the total shown before you confirm.`,
  };
}

// ------------------------------------------------------------------
// Display conversion (informational, never a charge)
// ------------------------------------------------------------------

/**
 * Convert a card's face value into the buyer's selected display currency.
 *
 * Returns `status: 'UNAVAILABLE'` with a clear notice rather than a number when
 * no fresh, provenanced rate exists — a missing conversion is reported, never
 * guessed and never satisfied by swapping the currency symbol.
 */
export async function resolveDisplayValue(input: {
  faceValueMinor: MinorUnits;
  currency: string;
  displayCurrency?: string | null;
  markupBps?: number;
  deps?: GiftCardRateDeps;
  /** Set when an administrator disabled display conversion for this pair. */
  displayAllowed?: boolean;
}): Promise<DisplayValuePayload> {
  const from = normalizeCurrencyCode(input.currency);
  const to = normalizeCurrencyCode(input.displayCurrency ?? from);
  const value = moneyPayload(input.faceValueMinor, from);

  if (from === to) {
    return { status: 'IDENTITY', currency: to, value, fx: null, notice: null };
  }
  if (input.displayAllowed === false) {
    return {
      status: 'UNAVAILABLE',
      currency: to,
      value: null,
      fx: null,
      notice: `Converted values in ${to} are disabled for ${from} cards. The card is sold and redeemed in ${from} only.`,
    };
  }

  const conversion = await convertGiftCardAmount({
    amount: value.amount,
    from,
    to,
    markupBps: input.markupBps ?? 0,
    deps: input.deps,
  });
  if (conversion.status !== 'CONVERTED' || conversion.outputMinorUnits === null) {
    return {
      status: 'UNAVAILABLE',
      currency: to,
      value: null,
      fx: null,
      notice: conversion.reason
        ?? `No current ${from}→${to} exchange rate is available, so no converted value is shown. The card is still sold for its ${value.formatted} ${from} value.`,
    };
  }

  return {
    status: 'CONVERTED',
    currency: to,
    value: moneyPayload(BigInt(conversion.outputMinorUnits), to),
    fx: conversionToFxPayload(conversion),
    notice: `Indicative value at ${conversion.rate} ${to} per ${from} (rate from ${conversion.provider}, retrieved ${conversion.rateRetrievedAt}). The card’s value stays ${value.formatted} ${from}.`,
  };
}

/** FxPayload straight from a conversion record (no second rate lookup). */
function conversionToFxPayload(conversion: GiftCardConversion): FxPayload | null {
  if (!conversion.rate || !conversion.provider || !conversion.rateRetrievedAt) return null;
  return {
    from: conversion.from,
    to: conversion.to,
    rate: conversion.rate,
    market_rate: conversion.marketRate ?? conversion.rate,
    markup_bps: conversion.markupBps,
    provider: conversion.provider,
    source: conversion.source ?? conversion.provider,
    retrieved_at: conversion.rateRetrievedAt,
    converted_at: conversion.convertedAt,
    age_minutes: conversion.rateAgeMinutes ?? 0,
    max_rate_age_minutes: conversion.maxRateAgeMinutes ?? 0,
    via: conversion.via ?? null,
  };
}

// ------------------------------------------------------------------
// Fee policy (platform_settings-backed)
// ------------------------------------------------------------------

export const GIFT_CARD_PRICING_SETTING_KEY = 'giftcard.pricing';

export interface GiftCardFeePolicy {
  /** Basis points added to the face value as the WMPC platform fee. */
  platformFeeBps: number;
  /** Disclosed basis-point markup applied to a converted charge/display. */
  conversionMarkupBps: number;
  /** How long a quote token stays valid (minutes). */
  quoteTtlMinutes: number;
  /** Currency the canonical ladder is specified in (USD). */
  baseCurrency: string;
}

export const DEFAULT_GIFT_CARD_FEE_POLICY: GiftCardFeePolicy = {
  platformFeeBps: 0,
  conversionMarkupBps: 0,
  quoteTtlMinutes: 30,
  baseCurrency: 'USD',
};

/** Fee policy = pricing settings, with the FX configuration's markups as defaults. */
export async function getGiftCardFeePolicy(): Promise<GiftCardFeePolicy> {
  const fxConfig = await getGiftCardFxConfig().catch(() => null);
  return {
    platformFeeBps: clampBps(fxConfig?.platformFeeBps ?? DEFAULT_GIFT_CARD_FEE_POLICY.platformFeeBps),
    conversionMarkupBps: clampBps(fxConfig?.conversionMarkupBps ?? DEFAULT_GIFT_CARD_FEE_POLICY.conversionMarkupBps),
    quoteTtlMinutes: DEFAULT_GIFT_CARD_FEE_POLICY.quoteTtlMinutes,
    baseCurrency: fxConfig?.baseCurrency ?? DEFAULT_GIFT_CARD_FEE_POLICY.baseCurrency,
  };
}

function clampBps(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(5000, Math.trunc(parsed));
}

// ------------------------------------------------------------------
// Quote tokens — bind the displayed total to the purchase
// ------------------------------------------------------------------

export interface QuoteTokenPayload {
  /** Denomination the quote was for. */
  denominationId: number;
  /** Currency the buyer will be charged in. */
  currency: string;
  /** Exact total, in integer minor units. */
  totalMinorUnits: string;
  /** Face value the quote was built from (guards against a re-derived ladder). */
  faceValueMinorUnits: string;
  /** Rate applied for the display conversion, when there was one. */
  rate: string | null;
  /** Unix ms after which the quote must be re-taken. */
  expiresAt: number;
}

function quoteSecret(): string {
  const secret = process.env.GIFT_CARD_QUOTE_SECRET?.trim();
  if (secret && secret.length >= 32) return secret;
  // Derived from an existing platform secret so no new required env var is
  // introduced; the label keeps the HMAC domain-separated from JWT signing.
  return `wmpc-gift-card-quote:${env.JWT_ACCESS_SECRET}`;
}

function canonical(payload: QuoteTokenPayload): string {
  return [
    payload.denominationId,
    payload.currency,
    payload.totalMinorUnits,
    payload.faceValueMinorUnits,
    payload.rate ?? '',
    payload.expiresAt,
  ].join('|');
}

/** Sign a quote. The token is the buyer's "this is what I was shown" receipt. */
export function signQuoteToken(payload: QuoteTokenPayload): string {
  const body = Buffer.from(canonical(payload), 'utf8').toString('base64url');
  const signature = crypto.createHmac('sha256', quoteSecret()).update(body).digest('base64url');
  return `${body}.${signature}`;
}

/** Verify + decode a quote token. Returns null for anything tampered/expired. */
export function verifyQuoteToken(token: string | null | undefined, now = Date.now()): QuoteTokenPayload | null {
  const raw = String(token ?? '').trim();
  if (!raw || !raw.includes('.')) return null;
  const [body, signature] = raw.split('.');
  if (!body || !signature) return null;
  const expected = crypto.createHmac('sha256', quoteSecret()).update(body).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parts = Buffer.from(body, 'base64url').toString('utf8').split('|');
    if (parts.length !== 6) return null;
    const payload: QuoteTokenPayload = {
      denominationId: Number(parts[0]),
      currency: parts[1],
      totalMinorUnits: parts[2],
      faceValueMinorUnits: parts[3],
      rate: parts[4] ? parts[4] : null,
      expiresAt: Number(parts[5]),
    };
    if (!Number.isInteger(payload.denominationId) || !Number.isFinite(payload.expiresAt)) return null;
    normalizeCurrencyCode(payload.currency);
    BigInt(payload.totalMinorUnits);
    BigInt(payload.faceValueMinorUnits);
    if (payload.expiresAt <= now) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Convenience: minor units for a major-unit amount in a currency. */
export function toMinor(amount: string | number, currency: string): MinorUnits {
  return toMinorUnits(amount, currency, 'amount');
}
