import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  classifyIntent,
  buildGroundedReply,
  type DataProvider,
} from '../src/services/commerceAssistant.service.js';
import {
  tagOverlapScore,
  rankSimilar,
  cooccurrence,
  type DiscoveryProduct,
} from '../src/services/productDiscovery.service.js';

/**
 * Part XVI/XXI proper implementation — pure-core contract tests
 * (Step 191 AI Commerce Assistant + Step 192 Advanced Product Discovery).
 * Everything here runs offline: no DB, no network. The grounding doctrine
 * is pinned: assistant replies are composed ONLY from verified provider
 * data, never invented.
 */

/* ------------------------------------------------------------------ *
 * Step 191 — intent classification
 * ------------------------------------------------------------------ */
describe('Step 191 — commerce assistant intent classification', () => {
  it('detects order-status requests with an order id', () => {
    expect(classifyIntent('what is the status of order 12345?')).toMatchObject({ intent: 'ORDER_STATUS', entity: '12345' });
    expect(classifyIntent('where is my order #AB12-9999?')).toMatchObject({ intent: 'ORDER_STATUS' });
    expect(classifyIntent('status of my order')).toMatchObject({ intent: 'ORDER_STATUS' });
  });

  it('detects tracking, search, product questions, cart, refund, recommend, compare, loyalty, greeting', () => {
    expect(classifyIntent('track my package')).toMatchObject({ intent: 'TRACK_ORDER' });
    expect(classifyIntent('search for wireless headphones')).toMatchObject({ intent: 'PRODUCT_SEARCH' });
    expect(classifyIntent('how much is the iPhone 15?')).toMatchObject({ intent: 'PRODUCT_QUESTION' });
    expect(classifyIntent('what is in my cart?')).toMatchObject({ intent: 'CART' });
    expect(classifyIntent('what is your refund policy?')).toMatchObject({ intent: 'REFUND_POLICY' });
    expect(classifyIntent('recommend me a gift for my wife')).toMatchObject({ intent: 'RECOMMEND' });
    expect(classifyIntent('compare the Samsung and the iPhone')).toMatchObject({ intent: 'COMPARE' });
    expect(classifyIntent('how many loyalty points do I have?')).toMatchObject({ intent: 'LOYALTY' });
    expect(classifyIntent('hello there')).toMatchObject({ intent: 'GREETING' });
    expect(classifyIntent('please sing me a song')).toMatchObject({ intent: 'FALLBACK' });
  });
});

/* ------------------------------------------------------------------ *
 * Step 191 — grounded replies never invent facts
 * ------------------------------------------------------------------ */
function fakeProvider(overrides: Partial<DataProvider> = {}): DataProvider {
  return {
    async searchProducts() {
      return [{ id: 7, name: 'Wireless Headphones', price: 25000, currency: 'NGN' }];
    },
    async getProduct() {
      return { id: 7, name: 'Wireless Headphones', price: 25000, currency: 'NGN', stock: 3, status: 'ACTIVE', description: 'Noise cancelling.' };
    },
    async getOrder() {
      return { id: 99, reference: 'WMPC-20260815-0042', status: 'SHIPPED', total: 25000, currency: 'NGN', created_at: new Date('2026-08-10T00:00:00Z') };
    },
    async getLoyalty() {
      return { points: 120, tier: 'SILVER' };
    },
    ...overrides,
  };
}

describe('Step 191 — grounded replies (never invent data)', () => {
  it('order status answer contains only verified fields', async () => {
    const reply = await buildGroundedReply('ORDER_STATUS', '99', undefined, { userId: 1, provider: fakeProvider() });
    expect(reply.grounded).toBe(true);
    expect(reply.content).toContain('SHIPPED');
    expect(reply.content).toContain('WMPC-20260815-0042');
    expect(reply.content).toContain('25,000');
  });

  it('unknown order id → explicit not-found, no fabricated status', async () => {
    const reply = await buildGroundedReply('ORDER_STATUS', '999999', undefined, {
      userId: 1,
      provider: fakeProvider({ async getOrder() { return null; } }),
    });
    expect(reply.grounded).toBe(true);
    expect(reply.content).toContain('could not find');
    expect(reply.content).not.toMatch(/SHIPPED|DELIVERED|PAID/);
  });

  it('non-numeric order entity → asks for the id (not grounded)', async () => {
    const reply = await buildGroundedReply('ORDER_STATUS', 'abc', undefined, { userId: 1, provider: fakeProvider() });
    expect(reply.grounded).toBe(false);
    expect(reply.content).toContain('order ID');
  });

  it('product question uses verified price/stock only', async () => {
    const reply = await buildGroundedReply('PRODUCT_QUESTION', 'headphones', undefined, { userId: 1, provider: fakeProvider() });
    expect(reply.grounded).toBe(true);
    expect(reply.content).toContain('Wireless Headphones');
    expect(reply.content).toContain('25,000');
    expect(reply.content).toContain('in stock');
  });

  it('loyalty balance uses verified points', async () => {
    const reply = await buildGroundedReply('LOYALTY', undefined, undefined, { userId: 1, provider: fakeProvider() });
    expect(reply.grounded).toBe(true);
    expect(reply.content).toContain('120');
  });

  it('fallback is honest about capability and offers escalation', async () => {
    const reply = await buildGroundedReply('FALLBACK', undefined, undefined, { userId: 1, provider: fakeProvider() });
    expect(reply.grounded).toBe(false);
    expect(reply.content).toMatch(/escalat/i);
  });
});

/* ------------------------------------------------------------------ *
 * Step 192 — product discovery core
 * ------------------------------------------------------------------ */
describe('Step 192 — product discovery core', () => {
  it('tagOverlapScore is a Jaccard-style 0..1 score', () => {
    expect(tagOverlapScore(['a', 'b', 'c'], ['a', 'b', 'd'])).toBeCloseTo(2 / 4);
    expect(tagOverlapScore([], ['a'])).toBe(0);
    expect(tagOverlapScore(['x'], ['x'])).toBe(1);
  });

  it('rankSimilar boosts same-category + tag overlap, drops zero scores, deterministic tie-break', () => {
    const anchor: DiscoveryProduct = { id: 1, category_id: 10, tags: ['wireless', 'audio'] };
    const candidates: DiscoveryProduct[] = [
      { id: 2, category_id: 10, tags: ['wireless', 'audio', 'anc'] }, // same cat + overlap
      { id: 3, category_id: 10, tags: ['wired'] }, // same cat only
      { id: 4, category_id: 20, tags: ['wireless', 'audio'] }, // overlap only
      { id: 5, category_id: 99, tags: ['unrelated'] }, // nothing → dropped
    ];
    const ranked = rankSimilar(anchor, candidates, 10);
    expect(ranked.map((r) => r.product_id)).toEqual([2, 3, 4]);
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
    expect(ranked.every((r) => r.score > 0)).toBe(true);
    // deterministic: same input, same output
    expect(rankSimilar(anchor, candidates, 10)).toEqual(ranked);
  });

  it('cooccurrence counts pairs within orders, symmetric, sorted by frequency', () => {
    const orders = [
      [1, 2, 3],
      [1, 2],
      [3, 1],
    ];
    const pairs = cooccurrence(orders);
    const pair = pairs.find((p) => p.product_id === 1 && p.paired_product_id === 2);
    expect(pair?.frequency).toBe(2);
    const p13 = pairs.find((p) => p.product_id === 1 && p.paired_product_id === 3);
    expect(p13?.frequency).toBe(2);
    expect(pairs[0].frequency).toBeGreaterThanOrEqual(pairs[1].frequency);
  });
});

/* ------------------------------------------------------------------ *
 * Frontend wiring (Step 191 chat UI + Step 192 discovery rails)
 * ------------------------------------------------------------------ */
const root = path.resolve(__dirname, '..', '..');

describe('Step 191/192 — frontend wiring', () => {
  const fe = (rel: string) => path.join(root, 'frontend', rel);

  it('ships the commerce assistant chat page + widget referencing the real endpoints', () => {
    const page = fs.readFileSync(fe('src/app/ai-commerce-assistant/page.tsx'), 'utf8');
    expect(page).toContain('CommerceAssistantChat');
    expect(page).toContain('<PublicFeaturePage path="/ai-commerce-assistant"');
    expect(page).toContain('pageMetadata');
    const widget = fs.readFileSync(fe('src/components/aiCommerceAssistant/CommerceAssistantChat.tsx'), 'utf8');
    for (const endpoint of [
      '/ai-commerce-assistant/sessions',
      '/ai-commerce-assistant/sessions/${activeKey}/messages',
      '/ai-commerce-assistant/sessions/${activeKey}/escalate',
      '/ai-commerce-assistant/messages/${messageId}/feedback',
    ]) {
      expect(widget, endpoint).toContain(endpoint);
    }
    // UI affordances required by the spec: typing indicator, suggested
    // replies, escalation, feedback
    expect(widget).toMatch(/animate-bounce/); // typing indicator
    expect(widget).toContain('SUGGESTED_REPLIES');
    expect(widget).toContain('Escalate');
    expect(widget).toContain('Was this helpful?');
  });

  it('ships the discovery rail wired into the product detail page', () => {
    const rail = fs.readFileSync(fe('src/components/products/DiscoveryRail.tsx'), 'utf8');
    for (const endpoint of ['/products/${productId}/similar', '/products/${productId}/frequently-bought-with']) {
      expect(rail, endpoint).toContain(endpoint);
    }
    // The product route is a server shell for metadata/JSON-LD; the detail
    // UI (including the discovery rail) lives in ProductDetailPage.client.tsx.
    const page = fs.readFileSync(fe('src/components/products/ProductDetailPage.client.tsx'), 'utf8');
    expect(page).toContain("import DiscoveryRail from '@/components/products/DiscoveryRail'");
    expect(page).toContain('<DiscoveryRail productId={productId} />');
  });
});
