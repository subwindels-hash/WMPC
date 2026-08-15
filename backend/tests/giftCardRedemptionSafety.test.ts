import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  redemptionBalance,
  cardStatusByTime,
  cardLifecycle,
} from '../src/services/giftCardPlatform.service.js';

/**
 * Money-safety guards for gift card redemption (STEP 282 / 287).
 *
 * Two defects were found by auditing the platform against the specification
 * and reproduced against real PostgreSQL 17.10 before being fixed:
 *
 *  1. DOUBLE-SPEND. `redeemCard` read the balance and then wrote the
 *     redemption in two separate statements. Two concurrent redemptions both
 *     read the same balance, both passed the check, and both committed --
 *     a 10,000 card was redeemed for 20,000. The checkout path
 *     (`redeemCheckoutGiftCardInTx`) already had a conditional-claim guard;
 *     the admin/API path did not.
 *
 *  2. EXPIRED CARDS WERE REDEEMABLE. `redeemCard` never consulted
 *     `expires_at`, so a card past its expiry stayed spendable as long as its
 *     stored status still said ACTIVE.
 *
 * These are source-contract tests so they run offline in the default suite.
 * The concurrency behaviour itself needs a live database and is covered by the
 * DB-gated suites; what is pinned here is that the guard cannot be removed.
 */
const root = path.resolve(__dirname, '..');
const svc = fs.readFileSync(
  path.join(root, 'src', 'services', 'giftCardPlatform.service.ts'),
  'utf8',
);
const checkout = fs.readFileSync(
  path.join(root, 'src', 'services', 'giftCardCheckout.service.ts'),
  'utf8',
);

function redeemCardBody(src: string): string {
  const start = src.indexOf('export async function redeemCard(');
  expect(start).toBeGreaterThan(-1);
  const next = src.indexOf('export async function', start + 10);
  return src.slice(start, next === -1 ? undefined : next);
}

describe('gift card redemption — money safety', () => {
  const body = redeemCardBody(svc);

  it('claims the balance atomically instead of read-then-write', () => {
    // The conditional UPDATE re-checks the remaining balance inside the
    // statement, so only one concurrent writer can win.
    expect(body).toContain('UPDATE gift_cards');
    expect(body).toMatch(/WHERE id = \$2 AND status = 'ACTIVE'/);
    expect(body).toMatch(/amount - COALESCE\(\(SELECT COALESCE\(SUM\(amount\),0\)/);
    expect(body).toContain('>= $1');
  });

  it('rejects the losing writer rather than silently overspending', () => {
    expect(body).toContain('GIFT_CARD_BALANCE_RACE');
    expect(body).toMatch(/claimed === 0/);
    expect(body).toContain('409');
  });

  it('enforces expiry at redemption time', () => {
    expect(body).toContain('GIFT_CARD_EXPIRED');
    expect(body).toContain('cardStatusByTime');
  });

  it('rejects non-positive redemption amounts', () => {
    expect(body).toContain('INVALID_AMOUNT');
  });

  it('records a partial redemption as PARTIAL, not COMPLETED', () => {
    // balance_after > 0 must not be filed as COMPLETED, or the remaining
    // balance is lost to the `used` sum on the next read.
    expect(body).toMatch(/remaining <= 0 \? 'COMPLETED' : 'PARTIAL'/);
  });

  it('keeps the same guard on the checkout path', () => {
    expect(checkout).toContain('GIFT_CARD_BALANCE_RACE');
    expect(checkout).toContain('UPDATE gift_cards');
  });
});

describe('gift card pure helpers', () => {
  it('counts only COMPLETED and PARTIAL redemptions against the balance', () => {
    const card = {
      amount: 10_000,
      status: 'ACTIVE',
      redemptions: [
        { amount: 3_000, status: 'COMPLETED' },
        { amount: 2_000, status: 'PARTIAL' },
        { amount: 4_000, status: 'FAILED' }, // released -- must not count
        { amount: 1_000, status: 'PENDING' }, // not yet claimed
      ],
    };
    expect(redemptionBalance(card)).toEqual({ balance: 5_000, canRedeem: true });
  });

  it('reports an exhausted card as non-redeemable', () => {
    const card = {
      amount: 5_000,
      status: 'ACTIVE',
      redemptions: [{ amount: 5_000, status: 'COMPLETED' }],
    };
    expect(redemptionBalance(card)).toEqual({ balance: 0, canRedeem: false });
  });

  it('treats a card past expiry as EXPIRED', () => {
    const past = new Date('2020-01-01');
    expect(cardStatusByTime(past, 'ACTIVE')).toBe('EXPIRED');
  });

  it('does not resurrect a REDEEMED or REVOKED card via expiry', () => {
    const past = new Date('2020-01-01');
    expect(cardStatusByTime(past, 'REDEEMED')).toBe('REDEEMED');
    expect(cardStatusByTime(past, 'REVOKED')).toBe('REVOKED');
  });

  it('forbids spending from a terminal state', () => {
    expect(cardLifecycle('REDEEMED', 'ACTIVE').allowed).toBe(false);
    expect(cardLifecycle('REVOKED', 'ACTIVE').allowed).toBe(false);
    expect(cardLifecycle('EXPIRED', 'ACTIVE').allowed).toBe(false);
    // A suspended card may be reinstated -- that is intentional.
    expect(cardLifecycle('SUSPENDED', 'ACTIVE').allowed).toBe(true);
  });
});
