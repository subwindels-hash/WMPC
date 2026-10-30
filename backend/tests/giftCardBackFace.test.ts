import { describe, it, expect } from 'vitest';
import { GIFT_CARD_THEMES, resolveGiftCardTheme } from '../src/services/giftCardDesign.js';
import { buildBackSvg, isDarkFinish, type BuildSvgOptions } from '../src/services/giftCardArtwork.service.js';

// ============================================================
// Gift card BACK face — regression tests for the "washed out grey card" report.
//
// The back used to paint `<rect ... fill="#ffffff" opacity="0.82"/>` over every
// foil finish, which erased BLACK_GOLD_VIP's black and left pale cream ink on
// near-white. These tests pin the replacement: a finish-aware treatment, face
// ink that belongs to the finish, and machine code that is big enough to scan.
// ============================================================

const baseInput: BuildSvgOptions = {
  productName: 'WMPC Gift Card',
  issuer: 'WINDELS Marketplace Community (WMPC)',
  cardNumber: 'WMPC-GC-7F4K-92XQ-1M8D',
  amount: 1000,
  currency: 'USD',
  themeKey: 'BLACK_GOLD_VIP',
  recipientName: 'Chidinma Eze',
  message: 'Enjoy the marketplace.',
  expiresAt: new Date('2028-12-31'),
  orderNumber: 'WMPC-ORD-8213',
  regionRestrictions: ['Redeemable in USD only.', 'Not redeemable for cash.'],
  supportUrl: 'https://www.windelslife.com/help',
  issuedAt: new Date('2026-10-30'),
  codeMasked: 'WMPC-••••-••••-1M8D',
  pinMasked: '••••',
  qrPayload: 'https://www.windelslife.com/gift-cards/verify?ref=opaque',
  barcodePayload: 'WMPC-GC-7F4K-92XQ-1M8D',
};

const back = (themeKey: string) => buildBackSvg({ ...baseInput, themeKey });

describe('isDarkFinish', () => {
  it('classifies each shipped theme by its base colour, not by the foil flag', () => {
    expect(isDarkFinish(GIFT_CARD_THEMES.BLACK_GOLD_VIP)).toBe(true);
    expect(isDarkFinish(GIFT_CARD_THEMES.BLACK_GOLD)).toBe(true);
    expect(isDarkFinish(GIFT_CARD_THEMES.REAL_SILVER)).toBe(false);
    expect(isDarkFinish(GIFT_CARD_THEMES.REAL_GOLD)).toBe(false);
    expect(isDarkFinish(GIFT_CARD_THEMES.PLATINUM_SILVER)).toBe(false);
    expect(isDarkFinish(GIFT_CARD_THEMES.SIGNATURE_GOLD)).toBe(false);
  });
});

describe('gift card back face — finish and contrast', () => {
  it('no longer veils a foil card with an 82% white overlay', () => {
    for (const key of ['BLACK_GOLD_VIP', 'BLACK_GOLD', 'REAL_SILVER', 'REAL_GOLD']) {
      expect(back(key)).not.toContain('fill="#ffffff" opacity="0.82"');
    }
  });

  it('keeps the black gold VIP card black, with a deepening veil rather than a wash', () => {
    const svg = back('BLACK_GOLD_VIP');
    expect(svg).toContain('fill="#000000" opacity="0.34"');
    expect(svg).not.toContain('fill="#ffffff" opacity="0.34"');
  });

  it('softens light finishes with a light veil instead of blackening them', () => {
    const svg = back('PLATINUM_SILVER');
    expect(svg).toContain('fill="#ffffff" opacity="0.1"');
    expect(svg).not.toContain('fill="#000000" opacity="0.34"');
  });

  it('paints back-face text in the finish ink, never the white-plate panel ink', () => {
    for (const theme of Object.values(GIFT_CARD_THEMES)) {
      const svg = back(theme.key);
      const codeFill = /font-size="32" font-weight="700" letter-spacing="2.6" fill="([^"]+)"/.exec(svg)?.[1];
      const labelFill = /font-size="14.5" font-weight="600" letter-spacing="1.9" fill="([^"]+)"/.exec(svg)?.[1];
      expect(codeFill).toBe(theme.ink);
      expect(labelFill).toBe(theme.mutedInk);
    }
  });

  it('carries the premium gold detailing the front has', () => {
    const svg = back('BLACK_GOLD_VIP');
    expect(svg).toContain('-rule');
    expect(svg).toContain('-vip');
    expect(svg).toContain('BLACK GOLD VIP');
    expect(svg).toContain('VALUE');
  });
});

describe('gift card back face — machine readable codes', () => {
  it('gives the QR a white quiet-zone plate so it scans on black', () => {
    const svg = back('BLACK_GOLD_VIP');
    expect(svg).toContain('<rect x="952" y="182" width="192" height="192" rx="12" fill="#ffffff"');
  });

  it('runs the Code 128 strip across the full card width for print resolution', () => {
    const svg = buildBackSvg({ ...baseInput, barcodePng: Buffer.from('png') });
    // 1056px over a 3.375in card keeps each module above the ~7.5 mil minimum.
    expect(svg).toContain('x="72" y="618" width="1056" height="44"');
    expect(svg).toContain('CODE 128');
    expect(svg).toContain('<rect x="56" y="612" width="1088" height="82" rx="12" fill="#ffffff"');
  });

  it('renders the QR payload image on the plate', () => {
    const svg = buildBackSvg({ ...baseInput, qrPng: Buffer.from('png') });
    expect(svg).toContain('x="966" y="196" width="164" height="164"');
  });
});

describe('gift card back face — fields', () => {
  it('prints every required field with the masked identifiers only', () => {
    const svg = back('BLACK_GOLD_VIP');
    for (const marker of [
      'WMPC GIFT CARD',
      'GIFT CARD CODE (MASKED)',
      'WMPC-••••-••••-1M8D',
      'PIN / SECURITY CODE',
      'SERIAL NUMBER',
      'WMPC-GC-7F4K-92XQ-1M8D',
      'HOW TO REDEEM',
      'REGION &amp; RESTRICTIONS',
      'SUPPORT &amp; REDEMPTION',
      'OWNER / RECIPIENT',
      'Chidinma Eze',
      'EXPIRY',
      '2028-12-31',
      'ORDER / RECEIPT',
      'WMPC-ORD-8213',
      'ISSUED ON',
      'ISSUER',
      'WINDELS Marketplace Community (WMPC)',
      '$1,000',
    ]) {
      expect(svg).toContain(marker);
    }
  });

  it('keeps long issuer text readable by truncating at the measured width', () => {
    const svg = buildBackSvg({ ...baseInput, issuer: 'WINDELS Marketplace Community (WMPC) International Holdings Limited' });
    expect(svg).toContain('WINDELS Marketplace Community (WMPC) Int');
    expect(svg).not.toContain('International Holdings');
  });

  it('shows the current finish name so the back matches the selected card', () => {
    expect(back('PLATINUM_SILVER')).toContain('PLATINUM SILVER');
    expect(back('BLACK_GOLD_VIP')).toContain('BLACK GOLD VIP');
    expect(resolveGiftCardTheme('PLATINUM_SILVER').name).toBe('Platinum Silver');
  });
});
