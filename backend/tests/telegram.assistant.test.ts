import { describe, it, expect, vi } from 'vitest';
import {
  createAssistant,
  type TelegramAssistantDeps,
  type TelegramReply,
} from '../src/services/telegram/telegram.assistant.service.js';
import { TELEGRAM_ANALYTICS } from '../src/services/telegram/telegram.constants.js';

const TG = '999001';
const USER_ID = 42;

const product = {
  id: 7,
  name: 'Samsung Galaxy S24 Ultra',
  price: 1250000,
  currency: 'NGN',
  stock: 20,
  rating: 4.8,
  images: ['https://img/s24.jpg'],
  description: 'Flagship Android phone',
  vendor: { vendor_profile: { business_name: 'Gadget World', city: 'Lagos' } },
};

function makeDeps() {
  const events: string[] = [];

  const identity = {
    resolveOrCreateIdentity: vi.fn(async () => ({
      telegramUserId: TG,
      userId: USER_ID,
      provisional: false,
      verified: true,
    })),
    requireVerifiedIdentity: vi.fn(async () => USER_ID),
    createAccountLinkChallenge: vi.fn(async () => ({
      challengeId: 'tg_link_x',
      expiresInSeconds: 900,
      instructions: 'Open secure link to link account. Never share password.',
    })),
    getLinkedAccount: vi.fn(async () => ({
      linked: true,
      provisional: false,
      verified: true,
      userId: USER_ID,
      emailMasked: 'ad***@example.com',
    })),
    unlinkIdentity: vi.fn(async () => undefined),
  };

  const care = {
    getOrCreateContext: vi.fn(async () => ({ conversationId: 1, history: [] as Array<{ from: string; text: string }> })),
    append: vi.fn(async () => undefined),
    route: vi.fn(async () => ({ department: 'MARKETPLACE', confidence: 0.9, reasons: ['x'] })),
    escalate: vi.fn(async () => undefined),
  };

  const deps: TelegramAssistantDeps = {
    searchProducts: vi.fn(async (query: string) => {
      events.push(`search:${query}`);
      return { items: [product] };
    }),
    imageSearch: vi.fn(async () => {
      events.push('image_search');
      return [{ ...product, name: 'Similar Galaxy Phone' }];
    }),
    voiceSearch: vi.fn(async () => {
      events.push('voice_search');
      return { transcript: 'laptop under one million naira', query: 'laptop' };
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
            average_rating: 4.8,
            rating_count: 30,
            sales_count: 120,
            image: (product.images ?? [])[0] ?? null,
            score: 60,
            reason: 'Name matches "galaxy phone"',
          },
        ],
      };
    }),
    getProduct: vi.fn(async (id: number) => (id === product.id ? product : null)),
    addToCart: vi.fn(async (_tg: string, productId: number) => {
      events.push(`add_to_cart:${productId}`);
      return { items: [{ productId, name: product.name, unitPrice: product.price, quantity: 1 }] };
    }),
    getCart: vi.fn(async () => {
      events.push('get_cart');
      return {
        cart: {
          items: [{ name: 'Samsung Galaxy S24 Ultra', unitPrice: 1250000, quantity: 1 }],
          total: 1250000,
          currency: 'NGN',
        },
      };
    }),
    checkout: vi.fn(async () => {
      events.push('checkout');
      const order = {
        id: 10052,
        order_number: 'WMPC-10052',
        total_amount: 450000,
        currency: 'NGN',
        customer_id: USER_ID,
        vendor_id: 9,
        vendor: { vendor_profile: { business_name: 'Gadget World' } },
      };
      return { orders: [{ order, intent: { intent_key: 'ORDER-10052' } }], total: 450000 };
    }),
    initiatePayment: vi.fn(async () => {
      events.push('initiate_payment');
      return {
        total: 450000,
        currency: 'NGN',
        link: 'https://wmpc/checkout/tg?pay=1',
        orderRefs: ['WMPC-10052'],
      };
    }),
    trackOrder: vi.fn(async (_tg: string, orderNumber?: string) => {
      events.push(`track:${orderNumber ?? 'latest'}`);
      return {
        order_number: 'WMPC-10052',
        status: 'Out for Delivery',
        total_amount: 450000,
        currency: 'NGN',
        vendor: { vendor_profile: { business_name: 'Gadget World' } },
        shipment: { tracking_number: 'TRK-100' },
        estimated_delivery: 'Today',
      };
    }),
    inlineSearch: vi.fn(async (query: string) => {
      events.push(`inline:${query}`);
      return [{ type: 'article', id: '7', title: product.name }];
    }),
    identity,
    care,
    notifyVendor: vi.fn(async () => {
      events.push('vendor_notified');
    }),
    trackAnalytics: vi.fn(async (eventType: string) => {
      events.push(`analytics:${eventType}`);
    }),
    getConfig: vi.fn(async () => ({
      botDisplayName: 'WINDELS Marketplace Community',
      miniAppUrl: 'https://wmpc/telegram-mini-app',
      features: {
        aiShopping: true,
        imageSearch: true,
        voiceShopping: true,
        miniApp: true,
        inlineSearch: true,
        checkout: true,
        notifications: true,
        promotions: true,
        vendorTools: true,
        aiCustomerCare: true,
      },
    })),
  };

  return { deps, events, identity, care };
}

function replyTexts(reply: TelegramReply): string[] {
  return reply.messages
    .map((m) => `${m.kind}:${m.text ?? m.caption ?? m.photoUrl ?? m.buttonUrl ?? ''}`)
    .filter((t) => !t.endsWith(':'));
}

describe('telegram assistant — end-to-end commerce flow', () => {
  it('welcomes the user with WMPC branding and menu', async () => {
    const { deps } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ telegramUserId: TG, text: '/start' });
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('WINDELS');
    expect(joined.toLowerCase()).toContain('shop');
  });

  it('searches WMPC and returns a product listing with actions', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({
      telegramUserId: TG,
      text: 'Show me phones under ₦500,000.',
    });

    expect(events.some((e) => e.startsWith('search:'))).toBe(true);
    expect(events).toContain('analytics:tg_product_search');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('Samsung Galaxy S24 Ultra');
    expect(joined).toContain('₦1,250,000.00');
    expect(joined).toContain('Gadget World');
    expect(reply.messages.some((m) => m.kind === 'photo' || m.keyboard)).toBe(true);
  });

  it('adds a product to the existing WMPC cart via callback', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({
      telegramUserId: TG,
      callbackData: 'cart:add:7',
      callbackQueryId: 'cb1',
    });

    expect(events).toContain('add_to_cart:7');
    expect(events).toContain('analytics:tg_add_to_cart');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('Added to your cart');
  });

  it('checkouts with the authoritative amount and returns a secure payment link', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ telegramUserId: TG, text: 'checkout' });

    expect(events).toContain('checkout');
    expect(events).toContain('initiate_payment');
    expect(events).toContain('vendor_notified');
    expect(events).toContain('analytics:tg_checkout_start');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('₦450,000.00');
    expect(joined).toContain('https://wmpc/checkout/tg?pay=1');
    expect(joined.toLowerCase()).toContain('never share card');
    expect(reply.messages.some((m) => m.keyboard?.some((row) => row.some((b) => b.url?.includes('checkout'))))).toBe(
      true
    );
  });

  it('handles image inbound via lookalike search', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({
      telegramUserId: TG,
      mediaType: 'photo',
      mediaBuffer: Buffer.from('img'),
    });

    expect(events).toContain('image_search');
    expect(events).toContain('analytics:tg_image_search');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('similar/matching');
    expect(joined).toContain('Similar Galaxy Phone');
  });

  it('handles voice inbound through STT then search', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({
      telegramUserId: TG,
      mediaType: 'voice',
      audioBase64: Buffer.from('a').toString('base64'),
    });

    expect(events).toContain('voice_search');
    expect(events).toContain('analytics:tg_voice_search');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('Voice understood');
    expect(joined).toContain('Samsung Galaxy S24 Ultra');
  });

  it('tracks an order from the authoritative order system', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({
      telegramUserId: TG,
      text: 'where is my order #WMPC-10052',
    });

    expect(events).toContain('track:WMPC-10052');
    expect(events).toContain('analytics:tg_order_tracked');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('WMPC-10052');
    expect(joined).toContain('Out for Delivery');
    expect(joined).toContain('Gadget World');
  });

  it('escalates to a human agent with full conversation history', async () => {
    const { deps, events, care } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ telegramUserId: TG, text: 'agent please' });

    expect(care.escalate).toHaveBeenCalled();
    expect(events).toContain('analytics:tg_human_escalation');
    expect(reply.escalateToHuman).toBe(true);
  });

  it('issues a secure account-link challenge (no passwords in chat)', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ telegramUserId: TG, text: '/link' });
    const joined = replyTexts(reply).join('\n');
    expect(joined.toLowerCase()).toContain('never share password');
    expect(events).toContain('analytics:tg_account_linked');
  });

  it('handles inline search queries', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({
      telegramUserId: TG,
      inlineQuery: 'Samsung Galaxy',
      inlineQueryId: 'iq1',
    });
    expect(events).toContain('inline:Samsung Galaxy');
    expect(events).toContain('analytics:tg_inline_search');
    expect(reply.messages[0].kind).toBe('answer_inline');
    expect(reply.messages[0].inlineResults?.length).toBeGreaterThan(0);
  });

  it('opens a product via deep link', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({
      telegramUserId: TG,
      text: '/start',
      startParam: 'product_7',
    });
    expect(events).toContain('analytics:tg_deep_link');
    expect(events).toContain('analytics:tg_product_view');
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('Samsung Galaxy S24 Ultra');
  });

  it('records every stage through the existing analytics system', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    await assistant.handleInbound({ telegramUserId: TG, text: 'show me shoes' });
    await assistant.handleInbound({ telegramUserId: TG, text: 'checkout' });
    const analyticsTags = events.filter((e) => e.startsWith('analytics:'));
    expect(analyticsTags).toContain(`analytics:${TELEGRAM_ANALYTICS.productSearch}`);
    expect(analyticsTags).toContain(`analytics:${TELEGRAM_ANALYTICS.checkoutStart}`);
    expect(analyticsTags).toContain(`analytics:${TELEGRAM_ANALYTICS.conversation}`);
  });

  it('session 36 module 4 — natural-language "recommend" routes to the AI assistant with reasons', async () => {
    const { deps, events } = makeDeps();
    const assistant = createAssistant(deps);
    const reply = await assistant.handleInbound({ telegramUserId: TG, text: 'recommend a galaxy phone' });

    expect(events).toContain('assistant:a galaxy phone');
    expect(events).toContain(`analytics:${TELEGRAM_ANALYTICS.assistantSearch}`);
    const joined = replyTexts(reply).join('\n');
    expect(joined).toContain('real product(s) matched');
    expect(joined).toContain('Samsung Galaxy S24 Ultra');
    expect(joined).toContain('Name matches "galaxy phone"');
    expect(reply.intent).toBe('AI_ASSISTANT');
  });
});
