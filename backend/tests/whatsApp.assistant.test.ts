import { describe, it, expect, vi } from 'vitest';
import { createAssistant, type WhatsAppAssistantDeps, type WhatsAppReply } from '../src/services/whatsapp/whatsApp.assistant.service.js';
import { WHATSAPP_ANALYTICS } from '../src/services/whatsapp/whatsApp.constants.js';

const WA = '2348012345678';
const USER_ID = 42;

const product = {
  id: 7,
  name: 'Black Sneaker',
  price: 45000,
  currency: 'NGN',
  stock: 20,
  images: ['https://img/black-sneaker.jpg'],
  description: 'A sleek black sneaker',
  vendor: { vendor_profile: { business_name: 'XYZ Store' } },
};

/** A stateful mock stack that mirrors the real WMPC pipeline stages. */
function makeDeps() {
  const events: string[] = [];

  const identity = {
    resolveOrCreateIdentity: vi.fn(async () => ({ waId: WA, userId: USER_ID, provisional: false, verified: true })),
    requireVerifiedIdentity: vi.fn(async () => USER_ID),
  };
  const care = {
    getOrCreateContext: vi.fn(async () => ({ conversationId: 1, history: [] })),
    append: vi.fn(async () => undefined),
    route: vi.fn(async () => ({ department: 'MARKETPLACE', confidence: 0.9, reasons: ['x'] })),
    escalate: vi.fn(async () => undefined),
  };

  const deps: WhatsAppAssistantDeps = {
    searchProducts: vi.fn(async (query: string) => {
      events.push(`search:${query}`);
      return { items: [product] };
    }),
    imageSearch: vi.fn(async () => {
      events.push('image_search');
      return [{ ...product, name: 'Similar Black Sneaker' }];
    }),
    voiceSearch: vi.fn(async () => {
      events.push('voice_search');
      return { transcript: 'black handbag below 50000', query: 'black handbag' };
    }),
    assistantSearch: vi.fn(async (query: string) => {
      events.push(`assistant:${query}`);
      return {
        query,
        total: 1,
        matches: [
          {
            product_id: product.id,
            name: product.name,
            price: String(product.price),
            currency: 'NGN',
            average_rating: 4.5,
            rating_count: 12,
            sales_count: 40,
            image: (product.images ?? [])[0] ?? null,
            score: 60,
            reason: 'Name matches "black sneaker"',
          },
        ],
      };
    }),
    getProduct: vi.fn(async (id: number) => (id === product.id ? product : null)),
    addToCart: vi.fn(async (wa: string, productId: number) => {
      events.push(`add_to_cart:${productId}`);
      return { items: [{ productId, name: product.name, unitPrice: product.price, quantity: 1 }] };
    }),
    getCart: vi.fn(async () => {
      events.push('get_cart');
      return { cart: { items: [{ name: 'Black Sneaker', unitPrice: 45000, quantity: 1 }], total: 48000, currency: 'NGN' } };
    }),
    checkout: vi.fn(async (wa: string) => {
      events.push('checkout');
      const order = {
        id: 12345,
        order_number: 'WMPC-12345',
        total_amount: 48000,
        currency: 'NGN',
        customer_id: USER_ID,
        vendor_id: 9,
        vendor: { vendor_profile: { business_name: 'XYZ Store' } },
      };
      return { orders: [{ order, intent: { intent_key: 'ORDER-12345-WMPC-12345' } }], total: 48000 };
    }),
    initiatePayment: vi.fn(async (wa: string, input: any) => {
      events.push('initiate_payment');
      return { total: 48000, currency: 'NGN', link: 'https://wmpc/checkout/secure?pay=1', orderRefs: ['WMPC-12345'] };
    }),
    trackOrder: vi.fn(async (wa: string, orderNumber?: string) => {
      events.push(`track:${orderNumber ?? 'latest'}`);
      return {
        order_number: 'WMPC-12345',
        status: 'SHIPPED',
        total_amount: 48000,
        currency: 'NGN',
        vendor: { vendor_profile: { business_name: 'XYZ Store' } },
        shipment: { tracking_number: 'TRK-100' },
      };
    }),
    identity,
    care,
    notifyVendor: vi.fn(async () => {
      events.push('vendor_notified');
    }),
    trackAnalytics: vi.fn(async (eventType: string, metadata?: Record<string, unknown>, userId?: number | null) => {
      events.push(`analytics:${eventType}`);
    }),
  };

  return { deps, events };
}

/** Flatten reply message kinds into text list for assertions. */
function replyTexts(reply: WhatsAppReply): string[] {
  return reply.messages.map((m) => `${m.kind}:${m.text ?? m.link ?? m.buttonUrl ?? ''}`).filter((t) => !t.endsWith(':'));
}

describe('whatsApp assistant — end-to-end commerce flow', () => {
  it('searches WMPC and returns a product listing', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ waId: WA, text: 'show me black sneakers under 50000' });

    expect(events.some((e) => e.startsWith('search:'))).toBe(true);
    expect(events).toContain('analytics:wa_product_search');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('Black Sneaker');
    expect(joined).toContain('₦45,000.00');
    expect(joined).toContain('XYZ Store');
    expect(joined).toContain('Available');
  });

  it('adds a product to the existing WMPC cart', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ waId: WA, text: 'add this to my cart', lastProductId: product.id });

    expect(events).toContain('add_to_cart:7');
    expect(events).toContain('analytics:wa_add_to_cart');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('Added to your cart');
    expect(joined).toContain('₦48,000.00');
  });

  it('checkouts with the authoritative amount and returns a secure payment link', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ waId: WA, text: 'checkout' });

    expect(events).toContain('checkout');
    expect(events).toContain('initiate_payment');
    expect(events).toContain('analytics:wa_checkout_start');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('₦48,000.00');
    expect(joined).toContain('https://wmpc/checkout/secure?pay=1');
    expect(reply.messages.some((m) => m.kind === 'interactive_button' && m.buttonText === 'Pay Now')).toBe(true);
  });

  it('handles image inbound via lookalike search', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ waId: WA, mediaType: 'image', mediaBuffer: Buffer.from('img') });

    expect(events).toContain('image_search');
    expect(events).toContain('analytics:wa_image_search');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('similar/matching');
    expect(joined).toContain('Similar Black Sneaker');
  });

  it('handles voice inbound through STT then search', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ waId: WA, mediaType: 'audio', audioBase64: Buffer.from('a').toString('base64') });

    expect(events).toContain('voice_search');
    expect(events).toContain('analytics:wa_voice_search');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('Voice understood');
    expect(joined).toContain('Black Sneaker');
  });

  it('tracks an order from the authoritative order system', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ waId: WA, text: 'where is my order #WMPC-12345' });

    expect(events).toContain('track:WMPC-12345');
    expect(events).toContain('analytics:wa_order_tracked');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('WMPC-12345');
    expect(joined).toContain('SHIPPED');
    expect(joined).toContain('XYZ Store');
  });

  it('escalates to a human agent with full conversation history', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ waId: WA, text: 'agent please' });

    expect(deps.care.escalate).toHaveBeenCalled();
    expect(events).toContain('analytics:wa_human_escalation');
    expect(reply.escalateToHuman).toBe(true);
  });

  it('records every stage through the existing analytics system', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    await assistant.handleInbound({ waId: WA, text: 'show me shoes' });
    await assistant.handleInbound({ waId: WA, text: 'checkout' });
    const analyticsTags = events.filter((e) => e.startsWith('analytics:'));
    expect(analyticsTags).toContain(`analytics:${WHATSAPP_ANALYTICS.productSearch}`);
    expect(analyticsTags).toContain(`analytics:${WHATSAPP_ANALYTICS.checkoutStart}`);
    expect(analyticsTags).toContain(`analytics:${WHATSAPP_ANALYTICS.conversation}`);
  });

  it('session 36 module 4 — natural-language "recommend" routes to the AI assistant with reasons', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ waId: WA, text: 'recommend a black sneaker' });

    expect(events).toContain('assistant:a black sneaker');
    expect(events).toContain(`analytics:${WHATSAPP_ANALYTICS.assistantSearch}`);
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('real product(s) matched');
    expect(joined).toContain('Black Sneaker');
    expect(joined).toContain('Name matches "black sneaker"');
    expect(reply.intent).toBe('AI_ASSISTANT');
  });
});
