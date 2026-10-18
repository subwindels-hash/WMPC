import { describe, expect, it } from 'vitest';
import { vendorSellingPrompt, hasSellingAnswer } from '@/lib/vendorSellingPrompt';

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

describe('hasSellingAnswer', () => {
  it('rejects blank or whitespace-only answers', () => {
    expect(hasSellingAnswer('')).toBe(false);
    expect(hasSellingAnswer('   ')).toBe(false);
    expect(hasSellingAnswer('AC repair')).toBe(true);
  });
});
