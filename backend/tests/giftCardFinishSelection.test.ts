import { describe, expect, it } from 'vitest';
import {
  approvedFinishes,
  assertApprovedFinish,
  availableThemes,
  adminUpdateDenomination,
  getGiftCardDesignConfig,
  getStoreCatalogue,
  resolveDenominationForPurchase,
  updateGiftCardDesignConfig,
  DEFAULT_GIFT_CARD_DESIGN_CONFIG,
  GIFT_CARD_DESIGN_SETTING_KEY,
  type ApprovedFinishes,
  type GiftCardDesignConfig,
} from '../src/services/giftCardCatalog.service.js';
import { quoteGiftCard } from '../src/services/giftCardStore.service.js';
import { DEFAULT_TIER_THEMES, themeForTier } from '../src/services/giftCardDesign.js';
import { afterAllDb, beforeAllDb, describeDb, itDb, tenantPrisma } from './dbGate.js';

// ============================================================
// WMPC Gift Cards — premium finish selection.
//
// Every denomination owns ONE configured finish (the tier-indexed premium
// black / real silver / real gold ladder). Nothing is assigned at random and
// nothing is inferred from the price. Administrators decide which alternative
// finishes are approved, whether customers may choose one, and which finishes
// are withdrawn from sale — and those decisions reach the customer page without
// a deployment.
//
// The same resolved finish must appear in the preview, the quote, the order
// summary and the issued card, so `assertApprovedFinish` is the single answer
// every one of those paths uses.
// ============================================================

/** The seven denominations on the USD ladder, in tier order. */
const USD_LADDER = ['5', '10', '20', '50', '100', '500', '1000'];

const OPEN: GiftCardDesignConfig = { unavailableThemes: [], customerFinishChoice: true };
const NO_CHOICE: GiftCardDesignConfig = { unavailableThemes: [], customerFinishChoice: false };

function finishesFor(input: {
  themeKey?: string;
  alternates?: unknown;
  tierIndex?: number | null;
  config?: GiftCardDesignConfig;
}): ApprovedFinishes {
  return approvedFinishes({
    themeKey: input.themeKey ?? 'PREMIUM_BLACK',
    alternateThemeKeys: input.alternates ?? [],
    tierIndex: input.tierIndex ?? 0,
    config: input.config ?? OPEN,
  });
}

/** The error shape every refusal must have: a 400 with a stable code. */
function refusal(fn: () => unknown): { statusCode: number; code: string; message: string } {
  try {
    fn();
  } catch (e) {
    const err = e as { statusCode?: number; code?: string; message?: string };
    return { statusCode: err.statusCode ?? 0, code: err.code ?? '', message: err.message ?? '' };
  }
  throw new Error('expected the finish to be refused');
}

describe('premium finishes — the denomination→finish mapping is configuration, never chance', () => {
  it('gives every tier its own configured default finish', () => {
    DEFAULT_TIER_THEMES.forEach((key, tierIndex) => {
      const finishes = finishesFor({ themeKey: key, tierIndex });
      expect(finishes.default_key).toBe(key);
      expect(finishes.default.name).toBeTruthy();
      // A configured default is also the tier finish — the ladder is the source
      // of truth, so the two can never disagree.
      expect(finishes.default_key).toBe(themeForTier(tierIndex));
      expect(finishes.alternatives).toEqual([]);
      expect(finishes.selectable_keys).toEqual([key]);
      // No approved alternative means nothing to choose.
      expect(finishes.customer_selectable).toBe(false);
    });
  });

  it('maps the seven USD denominations $5…$1,000 onto the premium black / silver / gold ladder', () => {
    const expected = [
      ['5', 'PREMIUM_BLACK', 'Premium Black'],
      ['10', 'REAL_SILVER', 'Real Silver'],
      ['20', 'REAL_GOLD', 'Real Gold'],
      ['50', 'BLACK_GOLD', 'Black & Gold'],
      ['100', 'PLATINUM_SILVER', 'Platinum Silver'],
      ['500', 'SIGNATURE_GOLD', 'Signature Gold'],
      ['1000', 'BLACK_GOLD_VIP', 'Black Gold VIP'],
    ] as const;
    expect(USD_LADDER).toEqual(expected.map(([value]) => value));
    expected.forEach(([value, key, name], tierIndex) => {
      const finishes = finishesFor({ themeKey: key, tierIndex });
      expect(finishes.default_key).toBe(key);
      expect(finishes.default.name).toBe(name);
      expect(DEFAULT_TIER_THEMES[tierIndex]).toBe(key);
    });
  });

  it('offers administrator-approved alternatives and switches the choice on', () => {
    const finishes = finishesFor({ themeKey: 'PREMIUM_BLACK', alternates: ['REAL_GOLD', 'BLACK_GOLD'] });
    expect(finishes.default_key).toBe('PREMIUM_BLACK');
    expect(finishes.alternatives.map((t) => t.key)).toEqual(['REAL_GOLD', 'BLACK_GOLD']);
    expect(finishes.selectable_keys).toEqual(['PREMIUM_BLACK', 'REAL_GOLD', 'BLACK_GOLD']);
    expect(finishes.customer_selectable).toBe(true);
  });

  it('never offers a finish an administrator has withdrawn', () => {
    const finishes = finishesFor({
      themeKey: 'PREMIUM_BLACK',
      alternates: ['REAL_GOLD', 'BLACK_GOLD'],
      config: { unavailableThemes: ['REAL_GOLD'], customerFinishChoice: true },
    });
    expect(finishes.alternatives.map((t) => t.key)).toEqual(['BLACK_GOLD']);
    expect(finishes.selectable_keys).toEqual(['PREMIUM_BLACK', 'BLACK_GOLD']);
    expect(finishes.unavailable_keys).toContain('REAL_GOLD');
    // The published library follows the same configuration.
    expect(availableThemes({ unavailableThemes: ['REAL_GOLD'], customerFinishChoice: true }).map((t) => t.key))
      .not.toContain('REAL_GOLD');
  });

  it('falls back along the tier ladder when the configured default itself is withdrawn', () => {
    // The denomination is never offered with no design at all — and never with
    // the finish an administrator just withdrew.
    const finishes = finishesFor({
      themeKey: 'REAL_GOLD',
      tierIndex: 2,
      config: { unavailableThemes: ['REAL_GOLD'], customerFinishChoice: true },
    });
    expect(finishes.default_key).not.toBe('REAL_GOLD');
    expect(finishes.default_key).toBe('BLACK_GOLD'); // the next tier up
    expect(finishes.selectable_keys).not.toContain('REAL_GOLD');

    // With every finish withdrawn the ladder still answers with the tier finish
    // rather than nothing at all.
    const allWithdrawn = finishesFor({
      themeKey: 'REAL_GOLD',
      tierIndex: 2,
      config: { unavailableThemes: [...DEFAULT_TIER_THEMES], customerFinishChoice: true },
    });
    expect(allWithdrawn.default_key).toBe('REAL_GOLD');
  });

  it('never invents a finish from corrupt or missing configuration', () => {
    for (const broken of ['NOPE', '', 'premium-black', null, undefined, 42]) {
      const finishes = approvedFinishes({
        themeKey: broken as string,
        alternateThemeKeys: [],
        tierIndex: 4,
        config: OPEN,
      });
      expect(finishes.default_key).toBe(themeForTier(4));
      expect(finishes.default_key).toBe('PLATINUM_SILVER');
    }
    // A non-array alternative list is treated as "none approved".
    for (const broken of [null, undefined, 'REAL_GOLD', { key: 'REAL_GOLD' }, 7]) {
      expect(finishesFor({ alternates: broken }).alternatives).toEqual([]);
    }
  });

  it('normalises the approved list: canonical case, no duplicates, never the default twice', () => {
    const finishes = finishesFor({
      themeKey: 'PREMIUM_BLACK',
      alternates: ['real_gold', 'REAL_GOLD', ' Real Gold ', 'PREMIUM_BLACK', 'NOT_A_FINISH', 'BLACK_GOLD'],
    });
    expect(finishes.alternatives.map((t) => t.key)).toEqual(['REAL_GOLD', 'BLACK_GOLD']);
    expect(finishes.selectable_keys.filter((k) => k === 'PREMIUM_BLACK')).toHaveLength(1);
  });

  it('keeps alternatives approved but unselectable while customer choice is off', () => {
    const finishes = finishesFor({ alternates: ['REAL_GOLD'], config: NO_CHOICE });
    expect(finishes.alternatives.map((t) => t.key)).toEqual(['REAL_GOLD']);
    expect(finishes.customer_selectable).toBe(false);
  });

  it('publishes only the finishes that are available', () => {
    expect(availableThemes(DEFAULT_GIFT_CARD_DESIGN_CONFIG).map((t) => t.key)).toEqual([...DEFAULT_TIER_THEMES]);
    const withoutGold = availableThemes({ unavailableThemes: ['REAL_GOLD'], customerFinishChoice: true });
    expect(withoutGold.map((t) => t.key)).not.toContain('REAL_GOLD');
    expect(withoutGold).toHaveLength(DEFAULT_TIER_THEMES.length - 1);
  });
});

describe('assertApprovedFinish — one answer for the preview, the quote, the order and the card', () => {
  const finishes = finishesFor({ themeKey: 'PREMIUM_BLACK', alternates: ['REAL_GOLD', 'BLACK_GOLD'] });

  it('returns the configured default when the customer makes no choice', () => {
    for (const requested of [undefined, null, '', '   ']) {
      const resolved = assertApprovedFinish({ requested, finishes });
      expect(resolved).toEqual({ themeKey: 'PREMIUM_BLACK', isDefault: true });
    }
  });

  it('accepts the default finish explicitly and still calls it the default', () => {
    expect(assertApprovedFinish({ requested: 'PREMIUM_BLACK', finishes })).toEqual({ themeKey: 'PREMIUM_BLACK', isDefault: true });
    expect(assertApprovedFinish({ requested: 'premium black'.replace(' ', '_').toUpperCase(), finishes })).toEqual({
      themeKey: 'PREMIUM_BLACK',
      isDefault: true,
    });
  });

  it('accepts an approved alternative in any case and marks it as a choice', () => {
    expect(assertApprovedFinish({ requested: 'REAL_GOLD', finishes })).toEqual({ themeKey: 'REAL_GOLD', isDefault: false });
    expect(assertApprovedFinish({ requested: ' real_gold ', finishes })).toEqual({ themeKey: 'REAL_GOLD', isDefault: false });
    expect(assertApprovedFinish({ requested: 'Black_Gold', finishes })).toEqual({ themeKey: 'BLACK_GOLD', isDefault: false });
  });

  it('refuses a finish the administrator has not approved for this denomination', () => {
    const err = refusal(() => assertApprovedFinish({ requested: 'SIGNATURE_GOLD', finishes }));
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('THEME_NOT_APPROVED');
    // The refusal names what IS approved, so the page and the API agree.
    expect(err.message).toContain('Real Gold');
    expect(err.message).toContain('Black & Gold');
  });

  it('refuses a withdrawn finish even when it was approved', () => {
    const withdrawn = finishesFor({
      themeKey: 'PREMIUM_BLACK',
      alternates: ['REAL_GOLD'],
      config: { unavailableThemes: ['REAL_GOLD'], customerFinishChoice: true },
    });
    const err = refusal(() => assertApprovedFinish({ requested: 'REAL_GOLD', finishes: withdrawn }));
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('THEME_UNAVAILABLE');
  });

  it('refuses an alternative while customer choice is switched off', () => {
    const locked = finishesFor({ themeKey: 'PREMIUM_BLACK', alternates: ['REAL_GOLD'], config: NO_CHOICE });
    const err = refusal(() => assertApprovedFinish({ requested: 'REAL_GOLD', finishes: locked }));
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('THEME_CHOICE_DISABLED');
    // The default is always allowed, whatever the switch says.
    expect(assertApprovedFinish({ requested: 'PREMIUM_BLACK', finishes: locked })).toEqual({ themeKey: 'PREMIUM_BLACK', isDefault: true });
  });

  it('refuses a finish that does not exist instead of substituting one', () => {
    const err = refusal(() => assertApprovedFinish({ requested: 'RAINBOW_FOIL', finishes }));
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('INVALID_THEME');
  });

  it('refuses every bad choice as a 400 — never a silent swap', () => {
    const cases: Array<[string, ApprovedFinishes]> = [
      ['SIGNATURE_GOLD', finishes],
      ['RAINBOW_FOIL', finishes],
      ['REAL_GOLD', finishesFor({ alternates: ['REAL_GOLD'], config: NO_CHOICE })],
      ['REAL_GOLD', finishesFor({ alternates: ['REAL_GOLD'], config: { unavailableThemes: ['REAL_GOLD'], customerFinishChoice: true } })],
    ];
    for (const [requested, set] of cases) {
      const err = refusal(() => assertApprovedFinish({ requested, finishes: set }));
      expect(err.statusCode).toBe(400);
      expect(err.code).toMatch(/^(THEME_NOT_APPROVED|INVALID_THEME|THEME_CHOICE_DISABLED|THEME_UNAVAILABLE)$/);
    }
  });
});

// ------------------------------------------------------------------
// Against a real database: the configuration an administrator saves is
// what the customer page serves on the very next read.
// ------------------------------------------------------------------

const prisma = tenantPrisma();

describeDb('premium finishes — administrator configuration reaches the live page', () => {
  let usd5Id = 0;
  let savedAlternates: string[] = [];

  beforeAllDb(async () => {
    const rows = await prisma.giftCardDenomination.findMany({
      where: { currency: 'USD', is_active: true },
      orderBy: { sort_order: 'asc' },
    });
    usd5Id = rows[0].id;
    savedAlternates = Array.isArray(rows[0].alternate_theme_keys) ? (rows[0].alternate_theme_keys as string[]) : [];
  });

  afterAllDb(async () => {
    // Leave the database exactly as the suite found it.
    await adminUpdateDenomination(usd5Id, { alternateThemeKeys: savedAlternates });
    await updateGiftCardDesignConfig({ unavailableThemes: [], customerFinishChoice: true }, null);
  });

  itDb('reads back a normalised configuration and stores it under the gift-card design key', async () => {
    const saved = await updateGiftCardDesignConfig(
      { unavailableThemes: ['real_gold', 'REAL_GOLD', 'NOT_A_FINISH'], customerFinishChoice: false },
      null,
    );
    expect(saved).toEqual({ unavailableThemes: ['REAL_GOLD'], customerFinishChoice: false });
    expect(await getGiftCardDesignConfig()).toEqual(saved);

    const row = await prisma.platformSetting.findUnique({ where: { key: GIFT_CARD_DESIGN_SETTING_KEY } });
    expect(row?.category).toBe('giftcard');
    expect(row?.value).toMatchObject({ unavailableThemes: ['REAL_GOLD'], customerFinishChoice: false });

    // A partial update keeps the untouched half.
    const reopened = await updateGiftCardDesignConfig({ customerFinishChoice: true }, null);
    expect(reopened).toEqual({ unavailableThemes: ['REAL_GOLD'], customerFinishChoice: true });
    await updateGiftCardDesignConfig({ unavailableThemes: [] }, null);
  });

  itDb('stops publishing a withdrawn finish on the next catalogue read — no deployment', async () => {
    await adminUpdateDenomination(usd5Id, { alternateThemeKeys: ['REAL_GOLD', 'BLACK_GOLD'] });

    const before = await getStoreCatalogue({ country: 'US', currency: 'USD' });
    const beforeRow = before.denominations.find((d) => d.id === usd5Id);
    expect(before?.themes.map((t) => t.key)).toContain('REAL_GOLD');
    expect(beforeRow?.alternate_themes.map((t) => t.key)).toEqual(['REAL_GOLD', 'BLACK_GOLD']);
    expect(beforeRow?.finish_choice).toBe(true);
    expect(before?.design.customer_finish_choice).toBe(true);

    await updateGiftCardDesignConfig({ unavailableThemes: ['REAL_GOLD'] }, null);
    const after = await getStoreCatalogue({ country: 'US', currency: 'USD' });
    const afterRow = after.denominations.find((d) => d.id === usd5Id);
    expect(after.themes.map((t) => t.key)).not.toContain('REAL_GOLD');
    expect(afterRow?.alternate_themes.map((t) => t.key)).toEqual(['BLACK_GOLD']);
    expect(afterRow?.theme.key).toBe('PREMIUM_BLACK');
    expect(after.design.unavailable_themes).toEqual(['REAL_GOLD']);

    // ...and the withdrawn finish cannot be quoted either.
    await expect(quoteGiftCard({ denominationId: usd5Id, country: 'US', themeKey: 'REAL_GOLD' }))
      .rejects.toMatchObject({ statusCode: 400, code: 'THEME_UNAVAILABLE' });

    await updateGiftCardDesignConfig({ unavailableThemes: [] }, null);
  });

  itDb('prices the chosen finish and marks it as the default or an approved alternative', async () => {
    await adminUpdateDenomination(usd5Id, { alternateThemeKeys: ['REAL_GOLD'] });

    const standard = await quoteGiftCard({ denominationId: usd5Id, country: 'US' });
    expect(standard.denomination.theme_key).toBe('PREMIUM_BLACK');
    expect(standard.denomination.theme_is_default).toBe(true);
    expect(standard.denomination.theme.name).toBe('Premium Black');
    expect(standard.denomination.preview_url).toBe(`/api/v1/gift-cards/store/designs/${usd5Id}/front.png`);
    expect(standard.denomination.finishes.selectable_keys).toEqual(['PREMIUM_BLACK', 'REAL_GOLD']);

    const chosen = await quoteGiftCard({ denominationId: usd5Id, country: 'US', themeKey: 'real_gold' });
    expect(chosen.denomination.theme_key).toBe('REAL_GOLD');
    expect(chosen.denomination.theme_is_default).toBe(false);
    expect(chosen.denomination.theme.name).toBe('Real Gold');
    // The artwork the buyer is shown is rendered in the finish being bought.
    expect(chosen.denomination.preview_url).toBe(`/api/v1/gift-cards/store/designs/${usd5Id}/front.png?theme=REAL_GOLD`);
    expect(chosen.denomination.back_preview_url).toContain('?theme=REAL_GOLD');

    // The finish never changes the money: value and charge are identical in both
    // quotes, and both are exact decimal strings in the issuing currency.
    expect(chosen.value.formatted).toBe(standard.value.formatted);
    expect(chosen.price.total.minor_units).toBe(standard.price.total.minor_units);
    expect(chosen.price.currency).toBe('USD');
    expect(chosen.charge.can_purchase).toBe(standard.charge.can_purchase);
  });

  itDb('resolves the finish that will be issued, and refuses one that was not approved', async () => {
    await adminUpdateDenomination(usd5Id, { alternateThemeKeys: ['REAL_GOLD'] });

    const standard = await resolveDenominationForPurchase({ denominationId: usd5Id, country: 'US' });
    expect(standard.resolved.themeKey).toBe('PREMIUM_BLACK');
    expect(standard.resolved.themeIsDefault).toBe(true);
    expect(standard.resolved.label).toContain('Premium Black');

    const chosen = await resolveDenominationForPurchase({ denominationId: usd5Id, country: 'US', themeKey: 'REAL_GOLD' });
    // This is the value the purchase row and the issued card are stamped with.
    expect(chosen.resolved.themeKey).toBe('REAL_GOLD');
    expect(chosen.resolved.themeIsDefault).toBe(false);
    expect(chosen.resolved.label).toContain('Real Gold');
    expect(chosen.finishes.selectable_keys).toEqual(['PREMIUM_BLACK', 'REAL_GOLD']);

    await expect(resolveDenominationForPurchase({ denominationId: usd5Id, country: 'US', themeKey: 'SIGNATURE_GOLD' }))
      .rejects.toMatchObject({ statusCode: 400, code: 'THEME_NOT_APPROVED' });
    await expect(quoteGiftCard({ denominationId: usd5Id, country: 'US', themeKey: 'SIGNATURE_GOLD' }))
      .rejects.toMatchObject({ statusCode: 400, code: 'THEME_NOT_APPROVED' });
  });

  itDb('holds the finish choice while the customer cannot choose at all', async () => {
    await adminUpdateDenomination(usd5Id, { alternateThemeKeys: ['REAL_GOLD'] });
    await updateGiftCardDesignConfig({ customerFinishChoice: false }, null);

    const catalogue = await getStoreCatalogue({ country: 'US', currency: 'USD' });
    const row = catalogue.denominations.find((d) => d.id === usd5Id);
    expect(row?.finish_choice).toBe(false);
    expect(catalogue.design.customer_finish_choice).toBe(false);
    // Still approved (so it can be switched back on), just not offered.
    expect(row?.alternate_themes.map((t) => t.key)).toEqual(['REAL_GOLD']);

    await expect(quoteGiftCard({ denominationId: usd5Id, country: 'US', themeKey: 'REAL_GOLD' }))
      .rejects.toMatchObject({ statusCode: 400, code: 'THEME_CHOICE_DISABLED' });
    // The default is always purchasable.
    const standard = await quoteGiftCard({ denominationId: usd5Id, country: 'US' });
    expect(standard.denomination.theme_is_default).toBe(true);

    await updateGiftCardDesignConfig({ customerFinishChoice: true }, null);
  });
});
