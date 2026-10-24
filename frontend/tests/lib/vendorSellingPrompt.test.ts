import { describe, expect, it } from 'vitest';
import { vendorSellingPrompt, hasSellingAnswer, composeSellingAnswer, SERVICE_CATALOG } from '@/lib/vendorSellingPrompt';

describe('vendorSellingPrompt', () => {
  it('asks service providers what services they render', () => {
    expect(vendorSellingPrompt('SERVICE').label).toBe('What services do you render?');
  });

  it('asks product vendors what they are selling', () => {
    for (const type of ['GENERAL', 'FOOD', 'DIGITAL'] as const) {
      expect(vendorSellingPrompt(type).label).toBe('What are you selling?');
    }
  });
});

describe('SERVICE_CATALOG', () => {
  it('mirrors the backend SERVICE_CATEGORIES catalogue (discoveryIntent.ts)', () => {
    expect(SERVICE_CATALOG.map(c => c.slug)).toEqual([
      'repairs', 'home-services', 'tech-digital', 'business-legal', 'beauty-wellness',
      'events-catering', 'education', 'health-care', 'logistics', 'construction', 'other-services',
    ]);
    expect(SERVICE_CATALOG).toHaveLength(11);
    for (const category of SERVICE_CATALOG) {
      expect(category.name.length).toBeGreaterThan(0);
    }
  });
});

describe('composeSellingAnswer', () => {
  it('joins picked categories', () => {
    expect(composeSellingAnswer(['Repairs & maintenance', 'Tech & digital'], ''))
      .toBe('Repairs & maintenance, Tech & digital');
  });

  it('appends free-text details after an em dash', () => {
    expect(composeSellingAnswer(['Repairs & maintenance'], 'AC and laptop repair'))
      .toBe('Repairs & maintenance — AC and laptop repair');
  });

  it('falls back to details only when nothing is picked', () => {
    expect(composeSellingAnswer([], '  Web design  ')).toBe('Web design');
  });

  it('returns empty string when nothing is answered', () => {
    expect(composeSellingAnswer([], '   ')).toBe('');
  });
});

describe('hasSellingAnswer', () => {
  it('rejects blank or whitespace-only answers', () => {
    expect(hasSellingAnswer('')).toBe(false);
    expect(hasSellingAnswer('   ')).toBe(false);
    expect(hasSellingAnswer('AC repair')).toBe(true);
  });
});
