import { describe, expect, it } from 'vitest';
import {
  assertOrderTotalWithinQuote,
  purchasePricingPayload,
  verifyQuotedCharge,
  type GiftCardChargeContext,
} from '../src/services/giftCardStore.service.js';
import {
  buildGiftCardPrice,
  moneyPayload,
  signQuoteToken,
  verifyQuoteToken,
} from '../src/services/giftCardPricing.service.js';
import { deriveDenominationLadder, type GiftCardFxQuote } from '../src/services/giftCardFx.service.js';
import { applyConversionPolicy, SUPPORTED_GIFT_CARD_CURRENCIES } from '../src/services/giftCardDesign.js';
import {
  bpsOf,
  convertMinorUnits,
  divideRates,
  formatRate,
  fromMinorUnits,
  parseRate,
  toMinorUnits,
  type MinorUnits,
} from '../src/services/giftCardMoney.js';

// ============================================================
// WMPC Gift Cards — end-to-end money flow.
//
// One number, followed all the way through: the derived ladder value → the
// quoted charge → the signed quote token → the order total → the payment → the
// purchase record (order history / receipt) → the wallet redemption. Every step
// is the real production function, driven with an injected rate, so the test
// proves the same amount arrives at every hop in every enabled currency — and
// that a converted figure never becomes the card's value.
// ============================================================

/** Audited market rates for the enabled currencies (1 USD = X). */
const MARKET_RATES: Record<string, string> = {
  NGN: '1550.00000000',
  GBP: '0.79000000',
  EUR: '0.92000000',
  CAD: '1.36500000',
  AUD: '1.51200000',
  GHS: '15.40000000',
  KES: '129.15000000',
  ZAR: '18.30000000',
  AED: '3.67250000',
  INR: '83.20000000',
};

const QUOTE_TTL_MINUTES = 30;

function fxQuote(currency: string, rate: string): GiftCardFxQuote {
  const stamp = new Date('2026-10-26T09:00:00.000Z').toISOString();
  return {
    from: 'USD',
    to: currency,
    rate,
    rateScaled: rate,
    provider: 'open-er-api',
    source: 'api',
    retrievedAt: stamp,
    resolvedAt: stamp,
    ageMinutes: 3,
    maxRateAgeMinutes: 1440,
    identity: currency === 'USD',
    via: null,
  };
}

function ladderFor(currency: string) {
  return deriveDenominationLadder({
    currency,
    quote: fxQuote(currency, currency === 'USD' ? '1' : MARKET_RATES[currency]),
  });
}

interface FlowOptions {
  currency: string;
  /** Tier index in the canonical ladder (0 = $5 … 6 = $1,000). */
  tier: number;
  platformFeeBps?: number;
  taxBps?: number;
  /** Currency the buyer asked to see values in (defaults to the card's own). */
  displayCurrency?: string;
  /** What the order engine finally recorded as its total (defaults to the quote). */
  orderTotal?: string;
}

interface Flow {
  baseValue: string;
  faceValue: string;
  faceValueMinor: MinorUnits;
  rate: string;
  charge: GiftCardChargeContext;
  quoteToken: string;
  verifiedToken: ReturnType<typeof verifyQuoteToken>;
  orderTotalMinor: MinorUnits;
  record: ReturnType<typeof purchasePricingPayload>;
}

/**
 * Walk one purchase through the production code path: derive → price → quote →
 * revalidate → order total → purchase record.
 */
function runFlow(options: FlowOptions): Flow {
  const { currency, tier } = options;
  const ladder = ladderFor(currency);
  const denomination = ladder.denominations[tier];
  const faceValueMinor = toMinorUnits(denomination.faceValue, currency, 'face_value');

  const platformFeeBps = options.platformFeeBps ?? 0;
  const taxBps = options.taxBps ?? 0;
  const platformFeeMinor = bpsOf(faceValueMinor, platformFeeBps, 'platformFeeBps');
  // The tax engine charges tax on value + fee, exactly as createOrder does.
  const taxMinor = taxBps > 0 ? bpsOf(faceValueMinor + platformFeeMinor, taxBps, 'taxBps') : null;

  const price = buildGiftCardPrice({ currency, faceValueMinor, platformFeeBps, taxMinor });
  const displayCurrency = options.displayCurrency ?? currency;
  // rate(currency → display) = rate(USD → display) ÷ rate(USD → currency),
  // computed in fixed point — the same triangulation the FX service performs.
  const displayRate = displayCurrency === currency
    ? null
    : divideRates(
        parseRate(displayCurrency === 'USD' ? '1' : MARKET_RATES[displayCurrency]),
        parseRate(currency === 'USD' ? '1' : MARKET_RATES[currency]),
      );
  const displayRateFormatted = displayRate === null ? null : formatRate(displayRate);
  const display = displayCurrency === currency
    ? {
        status: 'IDENTITY' as const,
        currency,
        value: moneyPayload(faceValueMinor, currency),
        fx: null,
        notice: null,
      }
    : {
        status: 'CONVERTED' as const,
        currency: displayCurrency,
        value: moneyPayload(convertMinorUnits(faceValueMinor, currency, displayCurrency, displayRate!), displayCurrency),
        fx: {
          from: currency,
          to: displayCurrency,
          rate: displayRateFormatted as string,
          market_rate: displayRateFormatted as string,
          markup_bps: 0,
          provider: 'open-er-api',
          source: 'api',
          retrieved_at: '2026-10-26T09:00:00.000Z',
          converted_at: '2026-10-26T09:05:00.000Z',
          age_minutes: 5,
          max_rate_age_minutes: 1440,
          via: currency === 'USD' ? null : 'USD',
        },
        notice: `Indicative value. The card’s value stays ${price.face_value.formatted} ${currency}.`,
      };

  const charge: GiftCardChargeContext = {
    value: moneyPayload(faceValueMinor, currency),
    display,
    price,
    fx: null,
    faceValueMinor,
    platformFeeMinor,
    taxMinor: taxMinor ?? 0n,
    conversionChargeMinor: 0n,
    totalMinor: BigInt(price.total.minor_units),
    currency,
  };

  // ---- the quote the buyer confirms ----
  const expiresAt = Date.now() + QUOTE_TTL_MINUTES * 60_000;
  const quoteToken = signQuoteToken({
    denominationId: 1000 + tier,
    currency,
    totalMinorUnits: charge.totalMinor.toString(),
    faceValueMinorUnits: charge.faceValueMinor.toString(),
    rate: display.fx?.rate ?? null,
    expiresAt,
  });

  // ---- server-side revalidation at order creation ----
  const verifiedToken = verifyQuotedCharge({
    charge,
    denominationId: 1000 + tier,
    quoteToken,
    expectedChargeAmount: price.total.amount,
  });

  // ---- the order engine's total (defaults to exactly the quoted charge) ----
  const orderTotal = options.orderTotal ?? price.total.amount;
  const orderTotalMinor = assertOrderTotalWithinQuote({ orderTotal, orderCurrency: currency, charge });

  // ---- what is written to gift_card_purchases (history, receipt, admin) ----
  const record = purchasePricingPayload({
    currency,
    face_value: price.face_value.amount,
    charge_currency: currency,
    charge_amount: fromMinorUnits(orderTotalMinor, currency),
    charge_minor_units: orderTotalMinor,
    charge_minor_digits: price.total.digits,
    platform_fee_amount: price.platform_fee.amount,
    platform_fee_bps: platformFeeBps,
    tax_amount: price.tax.amount,
    conversion_charge_amount: price.conversion_charge.amount,
    conversion_markup_bps: 0,
    display_currency: display.currency,
    display_amount: display.value?.amount ?? null,
    fx_rate: display.fx?.rate ?? null,
    fx_market_rate: display.fx?.market_rate ?? null,
    fx_rate_provider: display.fx?.provider ?? null,
    fx_rate_source: display.fx?.source ?? null,
    fx_rate_retrieved_at: display.fx ? new Date(display.fx.retrieved_at) : null,
    fx_converted_at: display.fx ? new Date(display.fx.converted_at) : null,
  });

  return {
    baseValue: denomination.baseValue,
    faceValue: denomination.faceValue,
    faceValueMinor,
    rate: ladder.rate,
    charge,
    quoteToken,
    verifiedToken,
    orderTotalMinor,
    record,
  };
}

describe('a $5 USD card, end to end', () => {
  const flow = runFlow({ currency: 'USD', tier: 0 });

  it('keeps its $5.00 face value from ladder to record', () => {
    expect(flow.baseValue).toBe('5.00');
    expect(flow.faceValue).toBe('5.00');
    expect(flow.charge.value.amount).toBe('5.00');
    expect(flow.charge.value.currency).toBe('USD');
    expect(flow.record.value.amount).toBe('5.00');
  });

  it('charges exactly the face value when no fee or tax is configured', () => {
    expect(flow.charge.price.total.amount).toBe('5.00');
    expect(flow.charge.price.total.minor_units).toBe('500');
    expect(flow.orderTotalMinor).toBe(500n);
    expect(flow.record.charge.amount).toBe('5.00');
    expect(flow.record.charge_minor_units).toBe('500');
  });

  it('binds the quote token to that exact total', () => {
    expect(flow.verifiedToken?.totalMinorUnits).toBe('500');
    expect(flow.verifiedToken?.faceValueMinorUnits).toBe('500');
    expect(flow.verifiedToken?.currency).toBe('USD');
    expect(verifyQuoteToken(flow.quoteToken)?.totalMinorUnits).toBe('500');
  });
});

describe('a $5 card shown in NGN — the reported defect', () => {
  const flow = runFlow({ currency: 'NGN', tier: 0, displayCurrency: 'USD' });

  it('is ₦7,750.00 at 1 USD = 1550 NGN, never ₦5,000', () => {
    expect(flow.faceValue).toBe('7750.00');
    expect(flow.charge.value.formatted).toBe('₦7,750');
    expect(flow.record.value.amount).toBe('7750.00');
  });

  it('shows the USD equivalent as a labelled conversion, with the rate attached', () => {
    expect(flow.charge.display.status).toBe('CONVERTED');
    expect(flow.charge.display.value?.amount).toBe('5.00');
    expect(flow.charge.display.value?.currency).toBe('USD');
    expect(flow.record.display?.value.amount).toBe('5.00');
    // NGN → USD is the inverse of the published USD → NGN rate.
    expect(flow.record.fx?.rate).toBe(formatRate(divideRates(parseRate('1'), parseRate(MARKET_RATES.NGN))));
    expect(Number(flow.record.fx?.rate)).toBeCloseTo(1 / 1550, 8);
    expect(flow.record.fx?.provider).toBe('open-er-api');
    expect(flow.record.fx?.retrieved_at).toBe('2026-10-26T09:00:00.000Z');
  });

  it('still charges in the issuing currency — the display value is not the price', () => {
    expect(flow.charge.price.currency).toBe('NGN');
    expect(flow.charge.price.total.amount).toBe('7750.00');
    expect(flow.record.charge.currency).toBe('NGN');
    expect(flow.record.charge.amount).not.toBe(flow.record.display?.value.amount);
  });
});

describe('every denomination in every enabled currency', () => {
  const tiers = [0, 1, 2, 3, 4, 5, 6];
  const usdLadder = ['5.00', '10.00', '20.00', '50.00', '100.00', '500.00', '1000.00'];

  it('covers the seven documented USD face values', () => {
    expect(ladderFor('USD').values).toEqual(usdLadder);
    expect(SUPPORTED_GIFT_CARD_CURRENCIES.length).toBeGreaterThanOrEqual(7);
  });

  for (const currency of ['USD', 'NGN', 'GBP', 'EUR', 'CAD', 'AUD', 'GHS', 'KES', 'ZAR', 'AED', 'INR']) {
    it(`carries the same amount through every hop in ${currency}`, () => {
      expect(SUPPORTED_GIFT_CARD_CURRENCIES, `${currency} must be an enabled currency`).toContain(currency);
      const ladder = ladderFor(currency);
      for (const tier of tiers) {
        const flow = runFlow({ currency, tier, platformFeeBps: 100, taxBps: 750 });
        const denomination = ladder.denominations[tier];
        const faceMinor = toMinorUnits(denomination.faceValue, currency, 'face_value');
        const rate = parseRate(currency === 'USD' ? '1' : MARKET_RATES[currency]);

        // 1. ladder = base value × the audited rate, rounded to the minor unit
        const expectedFace = convertMinorUnits(
          toMinorUnits(usdLadder[tier], 'USD'),
          'USD',
          currency,
          rate,
        );
        expect(flow.faceValueMinor, `${currency} tier ${tier}`).toBe(expectedFace);
        expect(flow.faceValueMinor).toBe(faceMinor);

        // 2. charge = face + 1% platform fee + 7.5% tax on (face + fee)
        const fee = bpsOf(faceMinor, 100);
        const tax = bpsOf(faceMinor + fee, 750);
        expect(flow.charge.price.platform_fee.minor_units, `${currency} tier ${tier} fee`).toBe(fee.toString());
        expect(flow.charge.price.tax.minor_units, `${currency} tier ${tier} tax`).toBe(tax.toString());
        expect(flow.charge.totalMinor).toBe(faceMinor + fee + tax);

        // 3. the quote token binds that exact total
        expect(flow.verifiedToken?.totalMinorUnits).toBe(flow.charge.totalMinor.toString());
        expect(flow.verifiedToken?.faceValueMinorUnits).toBe(faceMinor.toString());

        // 4. the order total equals the quote, and payment pays the order total
        expect(flow.orderTotalMinor).toBe(flow.charge.totalMinor);

        // 5. the purchase record (history / receipt / admin) reconciles digit for digit
        expect(flow.record.value.amount).toBe(denomination.faceValue);
        expect(flow.record.charge.amount).toBe(flow.charge.price.total.amount);
        expect(flow.record.charge_minor_units).toBe(flow.charge.totalMinor.toString());
        expect(flow.record.components.platform_fee.amount).toBe(flow.charge.price.platform_fee.amount);
        expect(flow.record.components.tax.amount).toBe(flow.charge.price.tax.amount);
        expect(
          BigInt(flow.record.value.minor_units)
            + BigInt(flow.record.components.platform_fee.minor_units)
            + BigInt(flow.record.components.tax.minor_units)
            + BigInt(flow.record.components.conversion_charge.minor_units),
        ).toBe(BigInt(flow.record.charge_minor_units));
      }
    });
  }
});

describe('redemption credits the card’s own value', () => {
  it('credits the identical amount in the same currency, in exact minor units', () => {
    for (const currency of ['NGN', 'USD', 'GBP']) {
      const flow = runFlow({ currency, tier: 0 });
      const applied = applyConversionPolicy({
        amount: flow.record.value.amount,
        fromCurrency: currency,
        toCurrency: currency,
        rate: '1',
      });
      expect(applied.converted, currency).toBe(false);
      expect(applied.amountMinorUnits, currency).toBe(flow.record.value.minor_units);
      expect(applied.amountFormatted, currency).toBe(flow.record.value.amount);
    }
  });

  it('converts a cross-currency redemption at the audited rate plus the disclosed markup', () => {
    // A ₦7,750 card (a $5 card) redeemed into a USD wallet at 1 USD = 1550 NGN
    // with a 1.5% disclosed markup: 7750 ÷ 1550 × 1.015 = 5.075 → $5.08.
    const flow = runFlow({ currency: 'NGN', tier: 0 });
    const applied = applyConversionPolicy({
      amount: flow.record.value.amount,
      fromCurrency: 'NGN',
      toCurrency: 'USD',
      rate: '0.00064516',
      markupBps: 150,
      policyEnabled: true,
    });
    expect(applied.converted).toBe(true);
    expect(applied.amountMinorUnits).toBe('508');
    expect(applied.amountFormatted).toBe('5.08');
    expect(applied.markupBps).toBe(150);
    // The card's stored value is untouched by the conversion.
    expect(flow.record.value.amount).toBe('7750.00');
    expect(flow.record.value.currency).toBe('NGN');
  });

  it('refuses to redeem across currencies when no policy enables the pair', () => {
    expect(() => applyConversionPolicy({
      amount: '7750.00',
      fromCurrency: 'NGN',
      toCurrency: 'USD',
      rate: '0.00064516',
      policyEnabled: false,
    })).toThrow('CURRENCY_CONVERSION_NOT_PERMITTED');
  });
});

describe('the guards that keep the quoted price and the charged price identical', () => {
  const flow = runFlow({ currency: 'NGN', tier: 3, platformFeeBps: 100 });

  it('rejects an order total above the quote and never charges it', () => {
    const over = fromMinorUnits(flow.charge.totalMinor + 1n, 'NGN');
    expect(() => assertOrderTotalWithinQuote({ orderTotal: over, orderCurrency: 'NGN', charge: flow.charge }))
      .toThrowError(expect.objectContaining({ code: 'PRICE_CHANGED', statusCode: 409 }));
  });

  it('accepts a lower order total (a discount) and pays that amount', () => {
    const under = fromMinorUnits(flow.charge.totalMinor - 500n, 'NGN');
    const payable = assertOrderTotalWithinQuote({ orderTotal: under, orderCurrency: 'NGN', charge: flow.charge });
    expect(payable).toBe(flow.charge.totalMinor - 500n);
  });

  it('rejects a quote token for a different card, currency or total', () => {
    expect(() => verifyQuotedCharge({ charge: flow.charge, denominationId: 9999, quoteToken: flow.quoteToken }))
      .toThrowError(expect.objectContaining({ code: 'QUOTE_MISMATCH' }));

    const otherCurrency = signQuoteToken({
      denominationId: 1003,
      currency: 'USD',
      totalMinorUnits: flow.charge.totalMinor.toString(),
      faceValueMinorUnits: flow.charge.faceValueMinor.toString(),
      rate: null,
      expiresAt: Date.now() + 60_000,
    });
    expect(() => verifyQuotedCharge({ charge: flow.charge, denominationId: 1003, quoteToken: otherCurrency }))
      .toThrowError(expect.objectContaining({ code: 'QUOTE_MISMATCH' }));

    const cheaper = signQuoteToken({
      denominationId: 1003,
      currency: 'NGN',
      totalMinorUnits: (flow.charge.totalMinor - 1n).toString(),
      faceValueMinorUnits: flow.charge.faceValueMinor.toString(),
      rate: null,
      expiresAt: Date.now() + 60_000,
    });
    expect(() => verifyQuotedCharge({ charge: flow.charge, denominationId: 1003, quoteToken: cheaper }))
      .toThrowError(expect.objectContaining({ code: 'PRICE_CHANGED' }));
  });

  it('rejects an expired token and an expected amount that no longer matches', () => {
    const expired = signQuoteToken({
      denominationId: 1003,
      currency: 'NGN',
      totalMinorUnits: flow.charge.totalMinor.toString(),
      faceValueMinorUnits: flow.charge.faceValueMinor.toString(),
      rate: null,
      expiresAt: Date.now() - 1,
    });
    expect(() => verifyQuotedCharge({ charge: flow.charge, denominationId: 1003, quoteToken: expired }))
      .toThrowError(expect.objectContaining({ code: 'QUOTE_EXPIRED' }));

    expect(() => verifyQuotedCharge({
      charge: flow.charge,
      denominationId: 1003,
      expectedChargeAmount: fromMinorUnits(flow.charge.totalMinor + 1n, 'NGN'),
    })).toThrowError(expect.objectContaining({ code: 'PRICE_CHANGED' }));
  });

  it('accepts a purchase with no token, because the server recomputed the charge itself', () => {
    expect(verifyQuotedCharge({ charge: flow.charge, denominationId: 1003 })).toBeNull();
  });

  it('refuses a re-derived ladder value silently changing a confirmed quote', () => {
    // The rate moved, so the ladder was re-derived: the same tier now costs more.
    const moved = { ...flow.charge, totalMinor: flow.charge.totalMinor + 25000n };
    expect(() => verifyQuotedCharge({ charge: moved, denominationId: 1003, quoteToken: flow.quoteToken }))
      .toThrowError(expect.objectContaining({ code: 'PRICE_CHANGED' }));
  });
});

describe('the recorded purchase separates value, charge and conversion', () => {
  it('states both numbers in its own note', () => {
    const flow = runFlow({ currency: 'NGN', tier: 6, platformFeeBps: 100, taxBps: 750, displayCurrency: 'USD' });
    expect(flow.record.note).toContain('₦1,550,000');
    expect(flow.record.note).toContain('₦');
    expect(flow.record.note).toMatch(/Card value .* amount charged/);
    expect(flow.record.display?.currency).toBe('USD');
    expect(flow.record.display?.value.amount).toBe('1000.00');
    expect(flow.record.value.amount).toBe('1550000.00');
    expect(flow.record.charge.amount).not.toBe('1000.00');
  });

  it('never reports a conversion charge unless one was actually applied', () => {
    const flow = runFlow({ currency: 'NGN', tier: 0, displayCurrency: 'USD' });
    expect(flow.record.components.conversion_charge.amount).toBe('0.00');
    expect(flow.record.conversion_markup_bps).toBe(0);
  });
});
