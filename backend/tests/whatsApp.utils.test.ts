import { describe, it, expect } from 'vitest';
import {
  formatMoney,
  normalizeWaId,
  idempotencyKey,
  classifyIntent,
  formatProductListing,
  formatCartSummary,
  formatOrderStatus,
  formatPaymentRequest,
  verifyWebhookSignature,
  classifyWebhookMessage,
  searchQueryFromMessage,
  resolveProductImage,
  availabilityLabel,
  webhookEventKey,
} from '../src/services/whatsapp/whatsApp.utils.js';

describe('whatsApp utils — money & identity', () => {
  it('formats NGN with naira symbol and thousands separators', () => {
    expect(formatMoney(45000, 'NGN')).toBe('₦45,000.00');
    expect(formatMoney('48000', 'NGN')).toBe('₦48,000.00');
  });

  it('falls back to a sensible currency symbol for USD', () => {
    expect(formatMoney(1000, 'USD')).toContain('$');
  });

  it('normalizes a WhatsApp id to digits', () => {
    expect(normalizeWaId('+234 801 234 5678')).toBe('+2348012345678');
    expect(normalizeWaId('2348012345678')).toBe('2348012345678');
  });

  it('builds stable, namespaced idempotency keys', () => {
    expect(idempotencyKey('234801', 'checkout', '5')).toBe('wmpc_wa:234801:checkout:5');
    expect(idempotencyKey('234801', 'checkout', '5')).toBe(idempotencyKey('234801', 'checkout', '5'));
  });
});

describe('whatsApp utils — intent classification', () => {
  it('detects search requests including price bounds', () => {
    expect(classifyIntent('show me red sneakers under 50000')).toBe('SEARCH');
    expect(classifyIntent('I need a laptop for gaming below ₦800,000')).toBe('SEARCH');
  });

  it('detects cart intent', () => {
    expect(classifyIntent('add this to my cart')).toBe('ADD_TO_CART');
    expect(classifyIntent('show my cart')).toBe('VIEW_CART');
    expect(classifyIntent('cart')).toBe('VIEW_CART');
  });

  it('detects checkout, pay and tracking', () => {
    expect(classifyIntent('checkout please')).toBe('CHECKOUT');
    expect(classifyIntent('I want to pay now')).toBe('PAY');
    expect(classifyIntent('where is my order')).toBe('TRACK_ORDER');
  });

  it('detects human escalation and support', () => {
    expect(classifyIntent('talk to a human agent')).toBe('HUMAN');
    expect(classifyIntent('I need support with my refund')).toBe('CUSTOMER_SUPPORT');
  });

  it('greets on hello', () => {
    expect(classifyIntent('Hi, good morning')).toBe('HELLO');
    expect(classifyIntent('hello')).toBe('HELLO');
  });

  it('session 36 module 4 — natural-language requests route to AI_ASSISTANT', () => {
    expect(classifyIntent('recommend a laptop')).toBe('AI_ASSISTANT');
    expect(classifyIntent('suggest good headphones')).toBe('AI_ASSISTANT');
    expect(classifyIntent('what do you recommend for gaming')).toBe('AI_ASSISTANT');
    expect(classifyIntent('looking for a phone under 200k')).toBe('AI_ASSISTANT');
    // Plain searches still fall back to SEARCH.
    expect(classifyIntent('show me red sneakers under 50000')).toBe('SEARCH');
  });
});

describe('whatsApp utils — search text parsing', () => {
  it('extracts a max price bound', () => {
    expect(searchQueryFromMessage('black shoe under ₦50,000')).toEqual({ q: 'black shoe', maxPrice: 50000 });
    expect(searchQueryFromMessage('handbag below 50000')).toEqual({ q: 'handbag', maxPrice: 50000 });
  });
});

describe('whatsApp utils — formatting', () => {
  it('formats a product listing with authoritative price & vendor', () => {
    const listing = formatProductListing(
      {
        name: 'Black Sneaker',
        price: 45000,
        stock: 20,
        images: ['https://img/black.jpg'],
        vendor: { vendor_profile: { business_name: 'XYZ Store' } },
        description: 'A sleek black sneaker',
      },
      'NGN'
    );
    expect(listing).toContain('Black Sneaker');
    expect(listing).toContain('₦45,000.00');
    expect(listing).toContain('Available');
    expect(listing).toContain('XYZ Store');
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
      order_number: 'WMPC-12345',
      status: 'SHIPPED',
      total_amount: 48000,
      currency: 'NGN',
      vendor: { vendor_profile: { business_name: 'ABC Store' } },
      shipment: { tracking_number: 'TRK-1' },
    });
    expect(out).toContain('WMPC-12345');
    expect(out).toContain('SHIPPED');
    expect(out).toContain('ABC Store');
    expect(out).toContain('TRK-1');
  });

  it('renders a payment request with the WMPC-computed total', () => {
    const out = formatPaymentRequest({ subtotal: 45000, delivery: 3000, total: 48000, link: 'https://wmpc/checkout?pay=1' });
    expect(out).toContain('₦45,000.00');
    expect(out).toContain('₦3,000.00');
    expect(out).toContain('₦48,000.00');
    expect(out).toContain('https://wmpc/checkout?pay=1');
  });
});

describe('whatsApp utils — webhook signature & event typing', () => {
  it('verifies a valid Meta HMAC signature and rejects tampering', async () => {
    const { createHmac } = await import('crypto');
    const appSecret = 'super-secret-app-secret';
    const body = JSON.stringify({ entry: [{ id: '1' }] });
    const digest = createHmac('sha256', appSecret).update(body).digest('hex');
    expect(verifyWebhookSignature(body, `sha256=${digest}`, appSecret)).toBe(true);
    expect(verifyWebhookSignature(body, `sha256=deadbeef`, appSecret)).toBe(false);
    expect(verifyWebhookSignature(body, `sha256=${digest}`, 'wrong-secret')).toBe(false);
    expect(verifyWebhookSignature(body, undefined, appSecret)).toBe(false);
  });

  it('classifies inbound message types', () => {
    expect(classifyWebhookMessage({ type: 'text', text: { body: 'hi' } })).toBe('MESSAGE_TEXT');
    expect(classifyWebhookMessage({ type: 'image', image: { id: '1' } })).toBe('MESSAGE_IMAGE');
    expect(classifyWebhookMessage({ type: 'audio', audio: { id: '1' } })).toBe('MESSAGE_AUDIO');
    expect(classifyWebhookMessage({ type: 'interactive' })).toBe('MESSAGE_INTERACTIVE');
  });

  it('derives a dedupe key from the message id', () => {
    expect(webhookEventKey({ id: 'wamid.ABC123' })).toBe('wamid.ABC123');
  });
});

describe('whatsApp utils — product images', () => {
  it('resolves the first cover image from the WMPC Product.images JSON', () => {
    expect(resolveProductImage(['https://a.jpg', 'https://b.jpg'])).toBe('https://a.jpg');
    expect(resolveProductImage([{ url: 'https://obj.jpg' }])).toBe('https://obj.jpg');
    expect(resolveProductImage([])).toBeNull();
    expect(resolveProductImage(null)).toBeNull();
  });
});
