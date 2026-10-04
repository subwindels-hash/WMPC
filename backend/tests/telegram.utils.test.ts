import { describe, it, expect } from 'vitest';
import {
  formatMoney,
  normalizeTelegramUserId,
  idempotencyKey,
  classifyIntent,
  formatProductListing,
  formatCartSummary,
  formatOrderStatus,
  formatPaymentRequest,
  formatWelcomeMessage,
  verifyWebhookSecret,
  verifyMiniAppInitData,
  classifyTelegramUpdate,
  searchQueryFromMessage,
  resolveProductImage,
  availabilityLabel,
  webhookEventKey,
  parseDeepLinkPayload,
  extractTelegramIdentity,
  mainMenuKeyboard,
  productActionKeyboard,
} from '../src/services/telegram/telegram.utils.js';
import { createHmac } from 'crypto';

describe('telegram utils — money & identity', () => {
  it('formats NGN with naira symbol and thousands separators', () => {
    expect(formatMoney(45000, 'NGN')).toBe('₦45,000.00');
    expect(formatMoney('48000', 'NGN')).toBe('₦48,000.00');
  });

  it('normalizes a Telegram user id to digits only (never username)', () => {
    expect(normalizeTelegramUserId(123456789)).toBe('123456789');
    expect(normalizeTelegramUserId('123456789')).toBe('123456789');
    expect(normalizeTelegramUserId('@someone')).toBe('');
  });

  it('builds stable, namespaced idempotency keys', () => {
    expect(idempotencyKey('12345', 'checkout', '5')).toBe('wmpc_tg:12345:checkout:5');
    expect(idempotencyKey('12345', 'checkout', '5')).toBe(idempotencyKey(12345, 'checkout', '5'));
  });
});

describe('telegram utils — intent classification', () => {
  it('detects search requests including price bounds', () => {
    expect(classifyIntent('show me phones under 500000')).toBe('SEARCH');
    expect(classifyIntent('Find black Nike shoes size 42')).toBe('SEARCH');
  });

  it('detects cart intent', () => {
    expect(classifyIntent('add this to my cart')).toBe('ADD_TO_CART');
    expect(classifyIntent('show my cart')).toBe('VIEW_CART');
    expect(classifyIntent('/cart')).toBe('VIEW_CART');
  });

  it('detects checkout, pay and tracking', () => {
    expect(classifyIntent('checkout please')).toBe('CHECKOUT');
    expect(classifyIntent('I want to pay now')).toBe('PAY');
    expect(classifyIntent('where is my order')).toBe('TRACK_ORDER');
    expect(classifyIntent('/orders')).toBe('TRACK_ORDER');
  });

  it('detects human escalation, support, link, wallet', () => {
    expect(classifyIntent('talk to a human agent')).toBe('HUMAN');
    expect(classifyIntent('I need support with my refund')).toBe('CUSTOMER_SUPPORT');
    expect(classifyIntent('/link')).toBe('LINK_ACCOUNT');
    expect(classifyIntent('/wallet')).toBe('WALLET');
    expect(classifyIntent('/account')).toBe('ACCOUNT');
  });

  it('greets on hello and /start', () => {
    expect(classifyIntent('Hi, good morning')).toBe('HELLO');
    expect(classifyIntent('/start')).toBe('HELLO');
  });

  it('session 36 module 4 — natural-language requests route to AI_ASSISTANT', () => {
    expect(classifyIntent('recommend a laptop')).toBe('AI_ASSISTANT');
    expect(classifyIntent('suggest good headphones')).toBe('AI_ASSISTANT');
    expect(classifyIntent('what do you recommend for gaming')).toBe('AI_ASSISTANT');
    expect(classifyIntent('looking for a phone under 200k')).toBe('AI_ASSISTANT');
    // Plain searches still fall back to SEARCH.
    expect(classifyIntent('show me phones under 500000')).toBe('SEARCH');
  });
});

describe('telegram utils — search text parsing', () => {
  it('extracts a max price bound', () => {
    expect(searchQueryFromMessage('black shoe under ₦50,000')).toEqual({ q: 'black shoe', maxPrice: 50000 });
    expect(searchQueryFromMessage('handbag below 50000')).toEqual({ q: 'handbag', maxPrice: 50000 });
  });

  it('parses one million style voice transcripts', () => {
    expect(searchQueryFromMessage('laptop under one million naira').maxPrice).toBe(1_000_000);
  });
});

describe('telegram utils — formatting', () => {
  it('formats a product listing with authoritative price & vendor', () => {
    const listing = formatProductListing(
      {
        name: 'Samsung Galaxy S24 Ultra',
        price: 1250000,
        stock: 20,
        rating: 4.8,
        images: ['https://img/s24.jpg'],
        vendor: { vendor_profile: { business_name: 'Gadget World', city: 'Lagos' } },
        description: 'Flagship Android phone',
      },
      'NGN'
    );
    expect(listing).toContain('Samsung Galaxy S24 Ultra');
    expect(listing).toContain('₦1,250,000.00');
    expect(listing).toContain('Available');
    expect(listing).toContain('Gadget World');
    expect(listing).toContain('4.8');
  });

  it('flags out-of-stock and low-stock', () => {
    expect(availabilityLabel(0)).toBe('Out of stock');
    expect(availabilityLabel(3)).toContain('Low stock');
    expect(availabilityLabel(50)).toBe('Available');
  });

  it('renders a cart summary with server total', () => {
    const out = formatCartSummary({
      items: [{ name: 'Black Sneaker', unitPrice: 45000, quantity: 1 }],
      total: 48000,
    });
    expect(out).toContain('Black Sneaker x1');
    expect(out).toContain('₦45,000.00');
    expect(out).toContain('₦48,000.00');
  });

  it('renders an order status reply', () => {
    const out = formatOrderStatus({
      order_number: 'WMPC-10052',
      status: 'Out for Delivery',
      total_amount: 450000,
      currency: 'NGN',
      vendor: { vendor_profile: { business_name: 'Gadget World' } },
      shipment: { tracking_number: 'TRK-1' },
    });
    expect(out).toContain('WMPC-10052');
    expect(out).toContain('Out for Delivery');
    expect(out).toContain('Gadget World');
    expect(out).toContain('TRK-1');
  });

  it('renders a payment request that never asks for card data in chat', () => {
    const out = formatPaymentRequest({
      subtotal: 450000,
      delivery: 0,
      total: 450000,
      link: 'https://wmpc/checkout/tg?pay=1',
    });
    expect(out).toContain('₦450,000.00');
    expect(out).toContain('https://wmpc/checkout/tg?pay=1');
    expect(out.toLowerCase()).toContain('never share card');
  });

  it('builds welcome message and keyboards', () => {
    expect(formatWelcomeMessage()).toContain('WINDELS');
    expect(mainMenuKeyboard().length).toBeGreaterThan(2);
    expect(productActionKeyboard(7)[0][0].callback_data).toBe('cart:add:7');
  });
});

describe('telegram utils — webhook secret & mini app HMAC', () => {
  it('verifies webhook secret_token constant-time', () => {
    expect(verifyWebhookSecret('abc', 'abc')).toBe(true);
    expect(verifyWebhookSecret('abc', 'xyz')).toBe(false);
    expect(verifyWebhookSecret(undefined, 'abc')).toBe(false);
    // No secret configured → REJECT. Previously this allowed the request
    // "for sandbox", but nothing separated sandbox from production, so an
    // unconfigured deployment accepted forged updates from anyone.
    expect(verifyWebhookSecret(undefined, undefined)).toBe(false);
    expect(verifyWebhookSecret('anything', undefined)).toBe(false);
    expect(verifyWebhookSecret('', '')).toBe(false);
  });

  it('verifies Telegram Mini App initData HMAC', () => {
    const botToken = '123456:ABC-DEF';
    const user = JSON.stringify({ id: 42, first_name: 'Ada' });
    const auth_date = String(Math.floor(Date.now() / 1000));
    const params = new URLSearchParams({ auth_date, user });
    const pairs = Array.from(params.keys())
      .sort()
      .map((k) => `${k}=${params.get(k)}`);
    const dataCheckString = pairs.join('\n');
    const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
    const hash = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
    params.set('hash', hash);
    expect(verifyMiniAppInitData(params.toString(), botToken)).toBe(true);
    expect(verifyMiniAppInitData(params.toString(), 'wrong-token')).toBe(false);
  });

  it('classifies inbound Telegram updates', () => {
    expect(classifyTelegramUpdate({ message: { text: 'hi', from: { id: 1 }, chat: { id: 1 } } })).toBe(
      'MESSAGE_TEXT'
    );
    expect(classifyTelegramUpdate({ message: { photo: [{ file_id: 'x' }], from: { id: 1 }, chat: { id: 1 } } })).toBe(
      'MESSAGE_PHOTO'
    );
    expect(classifyTelegramUpdate({ message: { voice: { file_id: 'v' }, from: { id: 1 }, chat: { id: 1 } } })).toBe(
      'MESSAGE_VOICE'
    );
    expect(classifyTelegramUpdate({ callback_query: { id: '1', data: 'menu:cart' } })).toBe('CALLBACK_QUERY');
    expect(classifyTelegramUpdate({ inline_query: { id: '1', query: 'nike' } })).toBe('INLINE_QUERY');
  });

  it('derives a dedupe key from update_id', () => {
    expect(webhookEventKey({ update_id: 99 })).toBe('tg:99');
  });
});

describe('telegram utils — deep links & identity extract', () => {
  it('parses deep-link payloads without exposing private data structures', () => {
    expect(parseDeepLinkPayload('product_42')).toEqual({ type: 'product', value: '42' });
    expect(parseDeepLinkPayload('order_WMPC-1')).toEqual({ type: 'order', value: 'WMPC-1' });
    expect(parseDeepLinkPayload('ref_ABC')).toEqual({ type: 'referral', value: 'ABC' });
    expect(parseDeepLinkPayload('support')).toEqual({ type: 'support', value: undefined });
  });

  it('extracts telegram user id from updates (never username as identity)', () => {
    const id = extractTelegramIdentity({
      message: { from: { id: 555, username: 'mutable_name' }, chat: { id: 555 }, text: 'hi' },
    });
    expect(id.telegramUserId).toBe('555');
    expect(id.username).toBe('mutable_name');
  });
});

describe('telegram utils — product images', () => {
  it('resolves the first cover image from the WMPC Product.images JSON', () => {
    expect(resolveProductImage(['https://a.jpg', 'https://b.jpg'])).toBe('https://a.jpg');
    expect(resolveProductImage([{ url: 'https://obj.jpg' }])).toBe('https://obj.jpg');
    expect(resolveProductImage([])).toBeNull();
    expect(resolveProductImage(null)).toBeNull();
  });
});
