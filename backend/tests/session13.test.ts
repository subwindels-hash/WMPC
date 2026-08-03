import { describe, it, expect } from 'vitest';
import { scanMessageContent } from '../src/services/securityComm.service.js';
import { generateSeoMetadata, seoHealthScore } from '../src/services/seoIntelligence.service.js';

describe('Step 126: AI conversation intelligence scanner', () => {
  it('flags payment-outside-platform attempts', () => {
    const result = scanMessageContent('Please pay to my bank account directly, not through the platform');
    expect(result.flags).toContain('PAYMENT_OUTSIDE_PLATFORM');
    expect(result.riskIncrement).toBeGreaterThan(0);
  });

  it('flags suspicious short links', () => {
    const result = scanMessageContent('Check this out: https://bit.ly/suspicious');
    expect(result.flags).toContain('SUSPICIOUS_LINK');
  });

  it('flags phishing indicators', () => {
    const result = scanMessageContent('Click here to claim your prize and verify your account');
    expect(result.flags).toContain('PHISHING_INDICATOR');
  });

  it('flags advance-fee scams', () => {
    const result = scanMessageContent('Just a small processing fee and I will send the goods');
    expect(result.flags).toContain('ADVANCE_FEE');
  });

  it('returns no flags for clean content', () => {
    const result = scanMessageContent('Hello! Is this product still available?');
    expect(result.flags).toHaveLength(0);
    expect(result.riskIncrement).toBe(0);
  });

  it('caps risk increment at 100', () => {
    const result = scanMessageContent('Pay to my bank transfer via crypto BTC and pay processing fee upfront and verify your account at https://bit.ly/x');
    expect(result.riskIncrement).toBeLessThanOrEqual(100);
    expect(result.flags.length).toBeGreaterThanOrEqual(3);
  });
});

describe('Step 128: AI SEO metadata generation', () => {
  it('generates title, description, keywords, and JSON-LD from a product', () => {
    const seo = generateSeoMetadata({
      name: 'Ankara Cotton Dress', description: 'Beautiful handmade Ankara dress in size M.',
      price: '15000', currency: 'NGN', category: { name: 'Fashion' }, average_rating: '4.5', rating_count: 10, tags: ['ankara', 'cotton'],
    });
    expect(seo.title).toContain('Ankara Cotton Dress');
    expect(seo.description.length).toBeLessThanOrEqual(160);
    expect(seo.keywords).toContain('Fashion');
    expect(seo.keywords).toContain('ankara');
    expect(seo.jsonLd['@type']).toBe('Product');
    expect((seo.jsonLd as { offers: { price: number } }).offers.price).toBe(15000);
    expect((seo.jsonLd as { aggregateRating: { ratingValue: number } }).aggregateRating.ratingValue).toBe(4.5);
  });

  it('omits aggregateRating when no reviews', () => {
    const seo = generateSeoMetadata({ name: 'New Product', price: '1000', rating_count: 0 });
    expect((seo.jsonLd as { aggregateRating?: unknown }).aggregateRating).toBeUndefined();
  });

  it('caps title at 60 chars', () => {
    const seo = generateSeoMetadata({ name: 'A'.repeat(100), price: '100' });
    expect(seo.title.length).toBeLessThanOrEqual(60);
  });
});

describe('Step 128: SEO health score', () => {
  it('scores a complete product at 100', () => {
    const result = seoHealthScore({ name: 'Great Product', description: 'A'.repeat(60), images: { images: ['x'] }, tags: ['a'], category_id: 1 });
    expect(result.score).toBe(100);
    expect(Object.values(result.checks).every(Boolean)).toBe(true);
  });

  it('scores a sparse product lower', () => {
    const result = seoHealthScore({ name: 'X', description: null, images: null, tags: [], category_id: null });
    expect(result.score).toBeLessThan(50);
    expect(result.checks.hasName).toBe(false);
    expect(result.checks.hasDescription).toBe(false);
  });
});
