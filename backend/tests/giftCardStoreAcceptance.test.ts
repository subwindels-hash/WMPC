import { describe, it, expect } from 'vitest';
import {
  CURRENCY_DENOMINATIONS,
  CURRENCY_SYMBOLS,
  DEFAULT_TIER_THEMES,
  DEFAULT_USD_DENOMINATIONS,
  GIFT_CARD_THEMES,
  SUPPORTED_GIFT_CARD_CURRENCIES,
  defaultThemeForDenomination,
  formatGiftCardValue,
  maskGiftCardCode,
  maskGiftCardPin,
  metallicGradientCss,
  resolveGiftCardTheme,
  themeForTier,
} from '../src/services/giftCardDesign.js';
import {
  ALL_THEMES,
  REGION_SEEDS,
  buildRestrictionSummary,
  denominationsForCurrency,
  isSupportedGiftCardCurrency,
} from '../src/services/giftCardCatalog.service.js';
import { buildBackSvg, buildFrontSvg, type BuildSvgOptions } from '../src/services/giftCardArtwork.service.js';
import {
  generateQrReference,
  generateSecureGiftCardCode,
  generateSecureGiftCardPin,
  hashGiftCardCodeValue,
  hashGiftCardPinValue,
} from '../src/services/giftCardSecrets.js';

// ============================================================
// WMPC Gift Card store — acceptance tests that need no database.
//
// Covers the catalogue/design/credential invariants of the eleven acceptance
// areas: the seven denominations and their default finishes, premium gradient
// themes (never flat gold/silver), front/back consistency, currency formatting
// and region restrictions, and the guarantee that no artwork, QR payload or
// public identifier ever carries the redeemable secret.
// ============================================================

const SAMPLE: BuildSvgOptions = {
  productName: 'WMPC Gift Card',
  issuer: 'WINDELS Marketplace Community (WMPC)',
  cardNumber: 'WMPC-GC-0123456789AB',
  amount: 5000,
  currency: 'NGN',
  themeKey: 'BLACK_GOLD',
  codeMasked: maskGiftCardCode('WMPC-AAAA-BBBB-CCCC'),
  pinMasked: maskGiftCardPin('908172'),
  redemptionUrl: 'https://app.windels.com/gift-cards',
  supportUrl: 'https://app.windels.com/help',
  qrPayload: 'https://app.windels.com/gift-cards/verify/abc123',
  barcodePayload: 'WMPC-GC-0123456789AB',
  regionRestrictions: ['Issued and redeemable in NGN only.', 'Redeemable on the WMPC marketplace in Nigeria.'],
};

describe('1 — the seven default denominations', () => {
  it('ships exactly the seven documented USD face values', () => {
    expect([...DEFAULT_USD_DENOMINATIONS]).toEqual([5, 10, 20, 50, 100, 500, 1000]);
  });

  it('configures seven denominations for every supported currency', () => {
    for (const currency of SUPPORTED_GIFT_CARD_CURRENCIES) {
      expect(denominationsForCurrency(currency), currency).toHaveLength(7);
      expect(CURRENCY_DENOMINATIONS[currency], currency).toHaveLength(7);
    }
  });

  it('supports the six required currencies plus configured extras', () => {
    for (const required of ['USD', 'NGN', 'GBP', 'EUR', 'CAD', 'AUD']) {
      expect(isSupportedGiftCardCurrency(required), required).toBe(true);
    }
    expect(SUPPORTED_GIFT_CARD_CURRENCIES.length).toBeGreaterThan(6);
  });

  it('publishes the configured ladder for a market that uses it', () => {
    expect(denominationsForCurrency('NGN')).toEqual([5000, 10000, 20000, 50000, 100000, 500000, 1000000]);
    expect(denominationsForCurrency('XYZ')).toEqual([]);
  });
});

describe('2 — the default premium finish for every denomination', () => {
  it('maps each of the seven USD tiers to its documented finish', () => {
    expect([...DEFAULT_TIER_THEMES]).toEqual([
      'PREMIUM_BLACK',
      'REAL_SILVER',
      'REAL_GOLD',
      'BLACK_GOLD',
      'PLATINUM_SILVER',
      'SIGNATURE_GOLD',
      'BLACK_GOLD_VIP',
    ]);
    expect([...DEFAULT_USD_DENOMINATIONS].map((face) => defaultThemeForDenomination(face, 'USD'))).toEqual([
      'PREMIUM_BLACK',
      'REAL_SILVER',
      'REAL_GOLD',
      'BLACK_GOLD',
      'PLATINUM_SILVER',
      'SIGNATURE_GOLD',
      'BLACK_GOLD_VIP',
    ]);
  });

  it('keeps the same tier-to-finish mapping for every currency', () => {
    for (const currency of SUPPORTED_GIFT_CARD_CURRENCIES) {
      CURRENCY_DENOMINATIONS[currency].forEach((face, index) => {
        expect(defaultThemeForDenomination(face, currency), `${currency} ${face}`).toBe(themeForTier(index));
      });
    }
  });

  it('exposes seven distinct finishes with the documented names', () => {
    expect(ALL_THEMES).toHaveLength(7);
    expect(new Set(ALL_THEMES.map((t) => t.key)).size).toBe(7);
    const names = ALL_THEMES.map((t) => t.name);
    for (const expected of ['Premium Black', 'Real Silver', 'Real Gold', 'Black & Gold', 'Platinum Silver', 'Signature Gold', 'Black Gold VIP']) {
      expect(names).toContain(expected);
    }
  });
});

describe('3 — metallic finishes are gradients, never flat swatches', () => {
  const themes = Object.values(GIFT_CARD_THEMES);
  const gold = themes.filter((t) => /gold/i.test(t.key));
  const silver = themes.filter((t) => /silver|platinum/i.test(t.key));

  it('every finish has a multi-stop gradient, specular sheen and a bevel edge', () => {
    for (const theme of themes) {
      expect(theme.gradient.length, theme.key).toBeGreaterThanOrEqual(4);
      expect(new Set(theme.gradient).size, theme.key).toBe(theme.gradient.length);
      expect(theme.sheen, theme.key).toMatch(/rgba?\(/);
      expect(theme.edge, theme.key).toMatch(/^#/);
      expect(metallicGradientCss(theme)).toMatch(/^linear-gradient\(115deg, /);
    }
  });

  it('gold finishes are warm metal, not flat yellow', () => {
    expect(gold.length).toBeGreaterThanOrEqual(2);
    for (const theme of gold) {
      expect(theme.gradient.join(' '), theme.key).not.toMatch(/#ffff00|#ffd700|#ffcc00|#f5c518/i);
    }
  });

  it('silver and platinum finishes are cool metal, not flat gray', () => {
    expect(silver.length).toBeGreaterThanOrEqual(2);
    for (const theme of silver) {
      expect(theme.gradient.join(' '), theme.key).not.toMatch(/#808080|#c0c0c0|#999999|#a9a9a9/i);
    }
  });

  it('resolves an unknown theme key to a real finish instead of failing', () => {
    expect(resolveGiftCardTheme('NOT_A_THEME').key).toBe(themes[0].key);
  });
});

describe('4 — fronts and backs belong to the same card', () => {
  const front = buildFrontSvg(SAMPLE);
  const back = buildBackSvg(SAMPLE);

  it('renders both faces as a 1200x720 card image', () => {
    for (const svg of [front, back]) {
      expect(svg).toContain('width="1200"');
      expect(svg).toContain('height="720"');
      expect(svg.startsWith('<svg')).toBe(true);
    }
  });

  it('carries the same serial and the same finish ink on both faces', () => {
    expect(front).toContain(SAMPLE.cardNumber);
    expect(back).toContain(SAMPLE.cardNumber);
    const theme = resolveGiftCardTheme(SAMPLE.themeKey);
    expect(front).toContain(theme.ink);
    expect(back).toContain(theme.ink);
  });

  it('never prints the redeemable code or PIN on either face', () => {
    for (const svg of [front, back]) {
      expect(svg).not.toContain('WMPC-AAAA-BBBB-CCCC');
      expect(svg).not.toContain('908172');
    }
    // The front never shows a code at all; the back shows only the masked form.
    expect(front).not.toContain('WMPC-\u2022');
    expect(back).toContain('\u2022');
  });

  it('prints all thirteen back-of-card fields', () => {
    // 1 name, 2 code, 3 PIN, 4 value, 5 currency, 6 issuer, 7 instructions,
    // 8 expiry, 9 serial, 10 order/receipt, 11 barcode+QR, 12 restrictions,
    // 13 support/redemption URL.
    const svg = buildBackSvg({
      ...SAMPLE,
      orderNumber: 'WMPC-20261024-ABCDEF',
      expiresAt: new Date('2027-10-24T00:00:00Z'),
      qrPng: Buffer.from('qr'),
      barcodePng: Buffer.from('bc'),
    });
    for (const marker of [
      'WMPC GIFT CARD',
      'GIFT CARD CODE (MASKED)',
      'PIN / SECURITY CODE',
      'VALUE',
      'NGN',
      'ISSUER',
      'HOW TO REDEEM',
      'EXPIRY',
      'SERIAL NUMBER',
      'ORDER / RECEIPT',
      'CODE 128',
      'REGION &amp; RESTRICTIONS',
      'SUPPORT &amp; REDEMPTION',
      '2027-10-24',
      'WMPC-20261024-ABCDEF',
      'data:image/png;base64,',
    ]) {
      expect(svg, `missing back-of-card field: ${marker}`).toContain(marker);
    }
  });

  it('states "No Expiry" when the card does not expire', () => {
    expect(buildBackSvg({ ...SAMPLE, expiresAt: null })).toContain('No Expiry');
  });
});

describe('4/5 — formatting and region restrictions', () => {
  it('formats values with the issuing currency symbol', () => {
    expect(formatGiftCardValue(5000, 'NGN')).toMatch(/5,000/);
    expect(formatGiftCardValue(5, 'USD')).toMatch(/5/);
    expect(formatGiftCardValue(1000, 'EUR')).toMatch(/1,000/);
    expect(formatGiftCardValue(5000, 'NGN')).toContain(CURRENCY_SYMBOLS.NGN);
    expect(formatGiftCardValue(5, 'USD')).toContain('$');
  });

  it('shows currency, region and no-conversion rules before purchase', () => {
    const nigeria = REGION_SEEDS.find((r) => r.country_code === 'NG')!;
    const text = buildRestrictionSummary({
      countryName: nigeria.country_name,
      currency: nigeria.currency,
      note: nigeria.restriction_note,
      redemptionEnabled: true,
    }).join(' ');
    expect(text).toMatch(/NGN/);
    expect(text).toMatch(/Nigeria/);
    expect(text).toMatch(/not automatically converted/);
    expect(text).toMatch(/cannot be exchanged for cash/);
  });

  it('never claims a card is globally redeemable', () => {
    for (const region of REGION_SEEDS) {
      const text = buildRestrictionSummary({
        countryName: region.country_name,
        currency: region.currency,
        note: region.restriction_note,
        redemptionEnabled: true,
      }).join(' ');
      expect(text, region.country_code).not.toMatch(/redeemable (worldwide|everywhere|globally|in any country)/i);
      expect(text, region.country_code).toContain(region.currency);
    }
  });

  it('ships a region row for every supported market, each with one supported currency', () => {
    expect(REGION_SEEDS.length).toBeGreaterThanOrEqual(11);
    for (const code of ['NG', 'US', 'GB', 'DE', 'CA', 'AU']) {
      expect(REGION_SEEDS.some((r) => r.country_code === code), code).toBe(true);
    }
    for (const region of REGION_SEEDS) {
      expect(region.currency, region.country_code).toMatch(/^[A-Z]{3}$/);
      expect(isSupportedGiftCardCurrency(region.currency), region.country_code).toBe(true);
    }
  });
});

describe('5 — credentials are CSPRNG, masked in art and hashed for storage', () => {
  it('generates a formatted, high-entropy code', () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateSecureGiftCardCode()));
    expect(codes.size).toBe(200);
    for (const code of codes) expect(code).toMatch(/^WMPC-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  });

  it('generates a six-digit PIN', () => {
    for (let i = 0; i < 50; i += 1) expect(generateSecureGiftCardPin()).toMatch(/^\d{6}$/);
  });

  it('masks the code to its last four characters and hides the PIN entirely', () => {
    const masked = maskGiftCardCode('WMPC-AAAA-BBBB-CCCC');
    expect(masked).toMatch(/CCCC$/);
    expect(masked).not.toContain('AAAA');
    expect(masked).not.toContain('BBBB');
    expect(maskGiftCardPin('123456')).not.toContain('123456');
  });

  it('hashes the code and PIN with one canonical scheme', () => {
    expect(hashGiftCardCodeValue('wmPc-AAAA-BBBB-CCCC')).toBe(hashGiftCardCodeValue('WMPC-AAAA-BBBB-CCCC'));
    expect(hashGiftCardPinValue('123456')).toBe(hashGiftCardPinValue(' 123456 '));
    expect(hashGiftCardPinValue('123456')).not.toBe(hashGiftCardPinValue('654321'));
    expect(hashGiftCardCodeValue('WMPC-AAAA-BBBB-CCCC')).toMatch(/^[a-f0-9]{64}$/);
  });

  it('builds an unguessable QR reference that carries no credential', () => {
    const refs = new Set(Array.from({ length: 100 }, () => generateQrReference()));
    expect(refs.size).toBe(100);
    for (const ref of refs) {
      expect(ref.length).toBeGreaterThanOrEqual(20);
      expect(ref).toMatch(/^[A-Za-z0-9_-]+$/);
    }
  });
});
