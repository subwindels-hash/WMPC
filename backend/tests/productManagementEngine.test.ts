import { describe, expect, it } from 'vitest';
import { computeListingQuality } from '../src/services/productQuality.service.js';
import { sanitizeProductHtml, htmlToText } from '../src/utils/productHtml.js';
import { validateWizardPricing, generateVariationCombinations } from '../src/services/vendorProduct.service.js';
import { canTransitionStatus } from '../src/services/productApproval.service.js';
import { hasValidGs1CheckDigit } from '../src/services/productBarcode.service.js';

describe('listing quality score', () => {
  it('scores a bare name+price listing low (never inflated)', () => {
    const q = computeListingQuality({ name: 'Shoes', price: 5000, imageCount: 0 });
    expect(q.score).toBeLessThan(25);
    expect(q.checks.find((c) => c.key === 'images')?.fix).toBeTruthy();
  });
  it('scores a complete listing high with every check passed', () => {
    const q = computeListingQuality({
      name: 'Samsung Galaxy A55 5G 256GB Dual SIM — Awesome Navy',
      shortDescription: 'Flagship-grade camera, 120Hz display and two-day battery in a slim metal body.',
      description: `<p>${'Detailed feature copy for buyers. '.repeat(30)}</p>`,
      categoryId: 12, manufacturer: 'Samsung', sku: 'SAM-A55',
      price: 450000, salePrice: 420000,
      imageCount: 6, imagesWithAlt: 6, attributeCount: 5,
      requiredAttributeCount: 3, filledRequiredAttributeCount: 3,
      hasWeightOrDigitalFile: true,
      seoTitle: 'Galaxy A55 5G 256GB — Buy Online', seoDescription: 'Shop the Galaxy A55.',
      tagCount: 4, keywordCount: 3, barcodeCount: 1,
    });
    expect(q.score).toBeGreaterThanOrEqual(95);
    expect(q.checks.every((c) => c.passed)).toBe(true);
  });
  it('penalises missing required category specifications proportionally', () => {
    const q = computeListingQuality({ name: 'x'.repeat(40), price: 1, imageCount: 5, requiredAttributeCount: 4, filledRequiredAttributeCount: 2 });
    expect(q.checks.find((c) => c.key === 'specifications')?.points).toBe(5);
  });
});

describe('HTML sanitization (stored-XSS guard)', () => {
  it('strips scripts, event handlers and javascript: URLs', () => {
    const out = sanitizeProductHtml('<p onclick="steal()">Hi<script>alert(1)</script><a href="javascript:alert(1)">x</a><img src="https://a/b.jpg" onerror="pwn()"></p>');
    expect(out).not.toMatch(/script|onclick|onerror|javascript:/i);
    expect(out).toContain('Hi');
  });
  it('keeps allowed formatting, tables and YouTube embeds only', () => {
    const out = sanitizeProductHtml('<h2>Specs</h2><table><tr><td>RAM</td></tr></table><iframe src="https://www.youtube.com/embed/abc"></iframe><iframe src="https://evil.example/x"></iframe>');
    expect(out).toContain('<h2>Specs</h2>');
    expect(out).toContain('youtube.com/embed/abc');
    expect(out).not.toContain('evil.example');
  });
  it('htmlToText flattens markup', () => {
    expect(htmlToText('<p>A <strong>bold</strong> claim</p>')).toBe('A bold claim');
  });
});

describe('wizard pricing validation', () => {
  it('rejects sale price above regular price', () => {
    expect(validateWizardPricing({ name: 'x', price: 100, salePrice: 150 }).join(' ')).toMatch(/Sale price must be lower/);
  });
  it('rejects overlapping tiers and open-ended middle tiers', () => {
    const errors = validateWizardPricing({ name: 'x', price: 25000, pricingTiers: [
      { minQty: 1, maxQty: 9, price: 25000 },
      { minQty: 5, maxQty: 49, price: 23000 },
    ] });
    expect(errors.join(' ')).toMatch(/overlap/);
    const open = validateWizardPricing({ name: 'x', price: 25000, pricingTiers: [
      { minQty: 1, price: 25000 },
      { minQty: 10, price: 23000 },
    ] });
    expect(open.join(' ')).toMatch(/open-ended/);
  });
  it('accepts the documented wholesale tiers', () => {
    expect(validateWizardPricing({ name: 'x', price: 25000, pricingTiers: [
      { minQty: 1, maxQty: 9, price: 25000 },
      { minQty: 10, maxQty: 49, price: 23000 },
      { minQty: 50, maxQty: 99, price: 21000 },
      { minQty: 100, price: 19000 },
    ] })).toEqual([]);
  });
});

describe('variation combination generator', () => {
  it('builds Colour × Size combinations without duplicates', () => {
    const combos = generateVariationCombinations([
      { name: 'Color', values: ['Black', 'White', 'Black'] },
      { name: 'Size', values: ['S', 'M'] },
    ]);
    expect(combos).toHaveLength(4);
    expect(combos.map((c) => c.name)).toContain('Black / S');
  });
  it('rejects explosive combinations', () => {
    expect(() => generateVariationCombinations([
      { name: 'A', values: Array.from({ length: 20 }, (_, i) => `a${i}`) },
      { name: 'B', values: Array.from({ length: 20 }, (_, i) => `b${i}`) },
    ])).toThrow(/250/);
  });
});

describe('approval state machine (APPROVED/SCHEDULED/SUSPENDED)', () => {
  it('allows the full moderation lifecycle', () => {
    expect(canTransitionStatus('PENDING_REVIEW', 'APPROVED')).toBe(true);
    expect(canTransitionStatus('APPROVED', 'ACTIVE')).toBe(true);
    expect(canTransitionStatus('DRAFT', 'SCHEDULED')).toBe(true);
    expect(canTransitionStatus('SCHEDULED', 'ACTIVE')).toBe(true);
    expect(canTransitionStatus('ACTIVE', 'SUSPENDED')).toBe(true);
    expect(canTransitionStatus('SUSPENDED', 'ACTIVE')).toBe(true);
  });
  it('still forbids nonsense transitions', () => {
    expect(canTransitionStatus('ARCHIVED', 'ACTIVE')).toBe(false);
    expect(canTransitionStatus('REJECTED', 'ACTIVE')).toBe(false);
  });
});

describe('GS1 check digit', () => {
  it('validates a known-good EAN-13 and rejects a corrupted one', () => {
    expect(hasValidGs1CheckDigit('4006381333931')).toBe(true);
    expect(hasValidGs1CheckDigit('4006381333932')).toBe(false);
    expect(hasValidGs1CheckDigit('ABC')).toBe(false);
  });
});
