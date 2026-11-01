import { describe, expect, it } from 'vitest';
import {
  UNVERIFIED_INFORMATION,
  productFactAnswer,
  productFactKind,
  type VerifiedProductFacts,
} from '../src/services/marketplaceFactKnowledge.service.js';

/**
 * Phase 1 of docs/AI_KNOWLEDGE_SYSTEM.md — the verified-fact layer.
 *
 * These offline cases pin the CONTRACT that matters for anti-hallucination:
 * a fact question is classified narrowly, and every sentence produced comes
 * from the resolved database row. Integration cases that need real rows live in
 * tests/aiKnowledgeFactsDb.test.ts (skipped unless WMPC_RUN_DB_TESTS=1).
 */
const macbook: VerifiedProductFacts = {
  id: 3,
  name: 'MacBook Air M2',
  price: 1_650_000,
  currency: 'NGN',
  stock: 20,
  status: 'ACTIVE',
  productType: 'PHYSICAL',
  vendorId: 7,
  vendorName: 'Gadget World',
  vendorVerified: true,
  categoryId: 597,
  categoryPath: ['Electronics', 'Computers & Laptops', 'Ultrabooks'],
  url: '/products/3',
};

describe('verified facts — question classification', () => {
  it('recognises the factual question shapes that must not become fuzzy searches', () => {
    expect(productFactKind('What is the price of the MacBook Air M2?')).toBe('price');
    expect(productFactKind('How much is the MacBook Air M2?')).toBe('price');
    expect(productFactKind('Is the MacBook Air M2 in stock?')).toBe('availability');
    expect(productFactKind('Is the MacBook Air M2 available?')).toBe('availability');
    expect(productFactKind('Which vendor sells the MacBook Air M2?')).toBe('vendor');
    expect(productFactKind('Who sells the MacBook Air M2?')).toBe('vendor');
    expect(productFactKind('Which subcategory is the MacBook Air M2 in?')).toBe('category');
  });

  it('leaves discovery requests to the normal search pipeline', () => {
    for (const query of ['Do you sell laptops?', 'show me phones under 100000', 'find me a sofa', 'I need a gift for my mother']) {
      expect(productFactKind(query), query).toBeUndefined();
    }
  });
});

describe('verified facts — answers are built only from the row', () => {
  it('states the live price, availability and vendor of the resolved listing', () => {
    const answer = productFactAnswer(macbook, 'price').answer;
    expect(answer).toContain('MacBook Air M2');
    expect(answer).toContain('₦1,650,000');
    expect(answer).toContain('Gadget World');
    expect(answer).toContain('20 available');
    expect(answer).toContain('/products/3');
  });

  it('reports an out-of-stock listing as out of stock instead of available', () => {
    const answer = productFactAnswer({ ...macbook, stock: 0 }, 'availability').answer;
    expect(answer).toContain('out of stock');
    expect(answer).not.toMatch(/\bis in stock\b/);
  });

  it('treats the OUT_OF_STOCK status as unavailable even if a stale count remains', () => {
    const answer = productFactAnswer({ ...macbook, status: 'OUT_OF_STOCK', stock: 4 }, 'availability').answer;
    expect(answer).toContain('out of stock');
  });

  it('names the vendor and links to the store', () => {
    const answer = productFactAnswer(macbook, 'vendor').answer;
    expect(answer).toContain('Gadget World');
    expect(answer).toContain('/stores/7');
  });

  it('gives the full parent → child category path', () => {
    const answer = productFactAnswer(macbook, 'category').answer;
    expect(answer).toContain('Electronics → Computers & Laptops → Ultrabooks');
    expect(answer).toContain('/products?categoryId=597');
  });

  it('refuses to invent a vendor or a category the row does not have', () => {
    const noVendor = productFactAnswer({ ...macbook, vendorId: null, vendorName: null, vendorVerified: false }, 'vendor').answer;
    expect(noVendor).toContain(UNVERIFIED_INFORMATION);
    const noCategory = productFactAnswer({ ...macbook, categoryId: null, categoryPath: [] }, 'category').answer;
    expect(noCategory).toContain(UNVERIFIED_INFORMATION);
  });

  it('never emits a price the row does not carry', () => {
    const unpriced = productFactAnswer({ ...macbook, price: 0 }, 'price').answer;
    expect(unpriced).toContain(UNVERIFIED_INFORMATION);
    expect(unpriced).not.toMatch(/₦0/);
  });

  it('attaches the resolved listing as a card so the UI shows the real record', () => {
    const result = productFactAnswer(macbook, 'price');
    expect(result.source).toBe('marketplace_fact');
    expect(result.products?.[0]).toMatchObject({
      id: 3,
      title: 'MacBook Air M2',
      price: 1_650_000,
      currency: 'NGN',
      url: '/products/3',
      vendor: 'Gadget World',
    });
  });

  it('does not claim availability for a service listing', () => {
    const service = { ...macbook, productType: 'SERVICE', stock: 0 };
    expect(productFactAnswer(service, 'availability').answer).toContain('confirmed by the provider');
  });
});
