import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

// ============================================================
// §42 — every route that accepts a gift card code must be rate limited.
//
// POST /checkout/quote accepts a giftCardCode and reports how much of the
// order it would cover. Being read-only it has none of the friction of a
// real checkout — no order, no redemption, no stock movement — which makes
// it a *cheaper* brute-force oracle for codes and PINs than redemption is.
// It shipped without the gift-card limiter; this pins it on, and pins the
// general rule so a future code-accepting route cannot quietly skip it.
// ============================================================

const ROUTES_DIR = path.join(__dirname, '../src/routes');

function routeFiles(): string[] {
  return fs.readdirSync(ROUTES_DIR).filter((f) => f.endsWith('.ts'));
}

describe('gift card code exposure', () => {
  it('the checkout quote route carries the gift card limiter', () => {
    const source = fs.readFileSync(path.join(ROUTES_DIR, 'checkoutPaymentPlan.routes.ts'), 'utf8');
    expect(source).toContain('giftCardRedemptionLimiter');
    expect(source).toMatch(/router\.post\(\s*'\/quote',[^)]*giftCardRedemptionLimiter/);
  });

  it('the quote is authenticated, so an anonymous caller cannot probe at all', () => {
    const source = fs.readFileSync(path.join(ROUTES_DIR, 'checkoutPaymentPlan.routes.ts'), 'utf8');
    expect(source).toMatch(/router\.post\(\s*'\/quote',\s*authenticate/);
  });

  it('the quote validates through the shared gift card validator, not its own logic', () => {
    const service = fs.readFileSync(
      path.join(__dirname, '../src/services/checkoutPaymentPlan.service.ts'),
      'utf8'
    );
    expect(service).toContain('validateCheckoutGiftCard');
  });

  it('no route file accepts a gift card code without a limiter', () => {
    const offenders: string[] = [];
    for (const file of routeFiles()) {
      const source = fs.readFileSync(path.join(ROUTES_DIR, file), 'utf8');
      const mentionsCode = /giftCardCode|gift_card_code/.test(source);
      if (!mentionsCode) continue;
      if (!source.includes('giftCardRedemptionLimiter')) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  it('the quote never redeems — redemption stays in the atomic checkout path', () => {
    const service = fs.readFileSync(
      path.join(__dirname, '../src/services/checkoutPaymentPlan.service.ts'),
      'utf8'
    );
    // A quote must not debit a wallet or mark a gift card used.
    expect(service).not.toContain('redeemGiftCard(');
    expect(service).not.toContain('debitWallet(');
  });
});
