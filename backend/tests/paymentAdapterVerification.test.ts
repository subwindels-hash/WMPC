import { beforeAll, afterEach, describe, expect, it, vi } from 'vitest';
import crypto from 'node:crypto';
import { validateEnv } from '../src/config/env.js';
import { paystackGateway } from '../src/services/gateways/paystack.gateway.js';
import { flutterwaveGateway } from '../src/services/gateways/flutterwave.gateway.js';
import { stripeGateway } from '../src/services/gateways/stripe.gateway.js';
import { paypalGateway } from '../src/services/gateways/paypal.gateway.js';
import { blockonomicsGateway } from '../src/services/gateways/blockonomics.gateway.js';

// Provider credentials used by the offline adapter tests. Set before the
// first `env` access (validateEnv in beforeAll re-parses process.env).
process.env.PAYSTACK_SECRET_KEY = 'unit-paystack-key';
process.env.FLUTTERWAVE_SECRET_KEY = 'unit-flutterwave-key';
process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH = 'unit-flutterwave-webhook-hash';
process.env.STRIPE_SECRET_KEY = 'unit-stripe-key';
process.env.STRIPE_WEBHOOK_SECRET = 'unit-stripe-webhook-secret';
process.env.PAYPAL_CLIENT_ID = 'unit-paypal-client';
process.env.PAYPAL_CLIENT_SECRET = 'unit-paypal-secret';
process.env.PAYPAL_WEBHOOK_ID = 'unit-paypal-webhook-id';
process.env.PAYPAL_MODE = 'sandbox';
process.env.BLOCKONOMICS_API_KEY = 'unit-blockonomics-key';
process.env.BLOCKONOMICS_CALLBACK_SECRET = 'unit-blockonomics-callback-secret-32chars';
process.env.PUBLIC_BASE_URL = 'http://localhost:5000';
process.env.FRONTEND_URL = 'http://localhost:3000';

beforeAll(() => {
  validateEnv();
});

interface Route {
  match: (url: string, init?: RequestInit) => boolean;
  json: unknown;
  status?: number;
}

function mockFetch(routes: Route[]) {
  const fn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    for (const route of routes) {
      if (route.match(url, init)) {
        return new Response(JSON.stringify(route.json), {
          status: route.status ?? 200,
          headers: { 'content-type': 'application/json' },
        });
      }
    }
    return new Response('{}', { status: 404, headers: { 'content-type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Paystack adapter verification', () => {
  it('verify returns canonical reference, kobo→major amount, currency and capture time', async () => {
    mockFetch([
      {
        match: (u) => u.includes('/verify/'),
        json: {
          status: true,
          data: { reference: 'PAY-1', id: 42, amount: 12500, currency: 'NGN', paid_at: '2026-01-02T03:04:05Z', status: 'success' },
        },
      },
    ]);
    const result = await paystackGateway.verify('PAY-1');
    expect(result).toMatchObject({
      status: 'SUCCESS',
      reference: 'PAY-1',
      providerTransactionId: '42',
      amount: 125,
      currency: 'NGN',
      paidAt: '2026-01-02T03:04:05Z',
      paidAtSource: 'provider_capture',
    });
  });

  it('verify maps pending and failed statuses', async () => {
    mockFetch([
      { match: (u) => u.includes('/verify/PAY-2'), json: { status: true, data: { reference: 'PAY-2', status: 'pending' } } },
      { match: (u) => u.includes('/verify/PAY-3'), json: { status: true, data: { reference: 'PAY-3', status: 'failed' } } },
    ]);
    expect((await paystackGateway.verify('PAY-2')).status).toBe('PENDING');
    expect((await paystackGateway.verify('PAY-3')).status).toBe('FAILED');
  });

  it('verifyWebhook returns the signed transaction fields', async () => {
    const reference = 'PAY-1';
    const raw = JSON.stringify({ event: 'charge.success', data: { reference, id: 99, amount: 12500, currency: 'NGN', paid_at: '2026-01-02T03:04:05Z' } });
    const signature = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY!).update(raw).digest('hex');
    const result = await paystackGateway.verifyWebhook({ 'x-paystack-signature': signature }, raw);
    expect(result).toMatchObject({ status: 'SUCCESS', reference, providerTransactionId: '99', amount: 125, currency: 'NGN' });
  });

  it('initialize returns the exact reference and requested amount/currency', async () => {
    mockFetch([
      {
        match: (u) => u.includes('/initialize'),
        json: { status: true, data: { id: 7, authorization_url: 'https://paystack/auth' } },
      },
    ]);
    const result = await paystackGateway.initialize({
      amount: 125,
      currency: 'NGN',
      reference: 'PAY-1',
      email: 'a@b.com',
      metadata: {},
    });
    expect(result).toMatchObject({ gateway: 'PAYSTACK', reference: 'PAY-1', amount: 125, currency: 'NGN', providerTransactionId: '7', authorizationUrl: 'https://paystack/auth' });
  });
});

describe('Flutterwave adapter verification', () => {
  it('verify returns tx_ref and completed_at (not created_at) as the capture time', async () => {
    mockFetch([
      {
        match: (u) => u.includes('verify_by_reference'),
        json: {
          status: 'success',
          data: {
            tx_ref: 'PAY-1',
            tx_id: 7,
            amount: 125,
            currency: 'NGN',
            completed_at: '2026-01-02T03:04:05Z',
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T01:00:00Z',
            status: 'successful',
          },
        },
      },
    ]);
    const result = await flutterwaveGateway.verify('PAY-1');
    expect(result).toMatchObject({
      status: 'SUCCESS',
      reference: 'PAY-1',
      providerTransactionId: '7',
      amount: 125,
      currency: 'NGN',
      paidAt: '2026-01-02T03:04:05Z',
      paidAtSource: 'provider_capture',
    });
  });

  it('verifyWebhook returns tx_ref + amount/currency', async () => {
    const raw = JSON.stringify({ event: 'charge.completed', data: { tx_ref: 'PAY-1', tx_id: 8, amount: 125, currency: 'NGN', completed_at: '2026-01-02T03:04:05Z' } });
    const signature = crypto.createHmac('sha256', process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH!).update(raw).digest('base64');
    const result = await flutterwaveGateway.verifyWebhook({ 'flutterwave-signature': signature }, raw);
    expect(result).toMatchObject({ status: 'SUCCESS', reference: 'PAY-1', amount: 125, currency: 'NGN' });
  });
});

describe('Stripe adapter verification', () => {
  it('verify requires an exact metadata.reference match (a different search hit is not trusted)', async () => {
    mockFetch([
      {
        match: (u) => u.includes('/payment_intents/search'),
        json: {
          data: [
            { id: 'pi_other', metadata: { reference: 'PAY-OTHER' }, status: 'succeeded', amount: 12500, amount_captured: 12500, currency: 'ngn' },
          ],
        },
      },
    ]);
    const result = await stripeGateway.verify('PAY-1');
    expect(result.status).toBe('PENDING');
  });

  it('verify returns the matched intent, captured amount and capture time', async () => {
    mockFetch([
      {
        match: (u) => u.includes('/payment_intents/search'),
        json: {
          data: [
            { id: 'pi_other', metadata: { reference: 'PAY-OTHER' }, status: 'succeeded', amount: 12500, amount_captured: 12500, currency: 'ngn' },
            {
              id: 'pi_1',
              metadata: { reference: 'PAY-1' },
              status: 'succeeded',
              amount: 12500,
              amount_captured: 12500,
              currency: 'ngn',
              charges: { data: [{ captured_at: 1767225845 }] },
            },
          ],
        },
      },
    ]);
    const result = await stripeGateway.verify('PAY-1');
    expect(result).toMatchObject({
      status: 'SUCCESS',
      reference: 'PAY-1',
      providerTransactionId: 'pi_1',
      amount: 125,
      currency: 'NGN',
    });
    expect(result.paidAt).toBe(new Date(1767225845 * 1000).toISOString());
  });

  it('verify reflects partial capture via amount_captured', async () => {
    mockFetch([
      {
        match: (u) => u.includes('/payment_intents/search'),
        json: {
          data: [
            { id: 'pi_1', metadata: { reference: 'PAY-1' }, status: 'succeeded', amount: 12500, amount_captured: 10000, currency: 'ngn' },
          ],
        },
      },
    ]);
    const result = await stripeGateway.verify('PAY-1');
    expect(result.amount).toBe(100);
  });

  it('verifyWebhook uses amount_captured and the intent id', async () => {
    const raw = JSON.stringify({
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_1', metadata: { reference: 'PAY-1' }, status: 'succeeded', amount: 12500, amount_captured: 12500, currency: 'ngn' } },
    });
    const timestamp = Math.floor(Date.now() / 1000);
    const expected = crypto.createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET!).update(`${timestamp}.${raw}`).digest('hex');
    const result = await stripeGateway.verifyWebhook({ 'stripe-signature': `t=${timestamp},v1=${expected}` }, raw);
    expect(result).toMatchObject({ status: 'SUCCESS', reference: 'PAY-1', providerTransactionId: 'pi_1', amount: 125 });
  });
});

describe('PayPal adapter verification', () => {
  it('verify requires a COMPLETED order with a COMPLETED capture', async () => {
    mockFetch([
      { match: (u) => u.includes('/v1/oauth2/token'), json: { access_token: 'tok', expires_in: 3600 } },
      {
        match: (u) => u.includes('/v2/checkout/orders/'),
        json: {
          id: 'ORDER-1',
          status: 'COMPLETED',
          purchase_units: [
            {
              reference_id: 'PAY-1',
              amount: { currency_code: 'NGN', value: '125.00' },
              payments: { captures: [{ id: 'CAP-1', status: 'COMPLETED', amount: { currency_code: 'NGN', value: '125.00' }, update_time: '2026-01-02T03:04:05Z' }] },
            },
          ],
        },
      },
    ]);
    const result = await paypalGateway.verify('PAY-1', { providerTransactionId: 'ORDER-1' });
    expect(result).toMatchObject({ status: 'SUCCESS', reference: 'PAY-1', providerTransactionId: 'ORDER-1', amount: 125, currency: 'NGN', paidAt: '2026-01-02T03:04:05Z' });
  });

  it('verify reports APPROVED (authorized, not captured) as PENDING', async () => {
    mockFetch([
      { match: (u) => u.includes('/v1/oauth2/token'), json: { access_token: 'tok', expires_in: 3600 } },
      {
        match: (u) => u.includes('/v2/checkout/orders/'),
        json: {
          id: 'ORDER-2',
          status: 'APPROVED',
          purchase_units: [{ reference_id: 'PAY-1', amount: { currency_code: 'NGN', value: '125.00' }, payments: { captures: [] } }],
        },
      },
    ]);
    const result = await paypalGateway.verify('PAY-1', { providerTransactionId: 'ORDER-2' });
    expect(result.status).toBe('PENDING');
  });

  it('verify matches a listed order by reference_id when no order id is stored', async () => {
    mockFetch([
      { match: (u) => u.includes('/v1/oauth2/token'), json: { access_token: 'tok', expires_in: 3600 } },
      {
        match: (u) => u.endsWith('/v2/checkout/orders'),
        json: {
          orders: [
            { id: 'ORDER-3', status: 'COMPLETED', purchase_units: [{ reference_id: 'PAY-OTHER', amount: { currency_code: 'NGN', value: '9.00' }, payments: { captures: [] } }] },
            {
              id: 'ORDER-4',
              status: 'COMPLETED',
              purchase_units: [
                { reference_id: 'PAY-1', amount: { currency_code: 'NGN', value: '125.00' }, payments: { captures: [{ status: 'COMPLETED', amount: { currency_code: 'NGN', value: '125.00' } }] } },
              ],
            },
          ],
        },
      },
    ]);
    const result = await paypalGateway.verify('PAY-1');
    expect(result).toMatchObject({ status: 'SUCCESS', reference: 'PAY-1', providerTransactionId: 'ORDER-4', amount: 125 });
  });

  it('surfaces PayPal lookup failures instead of masking them as PENDING', async () => {
    mockFetch([{ match: (u) => u.includes('/v2/checkout/orders/'), status: 503, json: { message: 'temporarily unavailable' } }]);
    await expect(paypalGateway.verify('PAY-1', { providerTransactionId: 'ORDER-1' })).rejects.toMatchObject({ code: 'GATEWAY_ERROR' });
  });

  it('verifyWebhook maps PAYMENT.CAPTURE.COMPLETED to SUCCESS', async () => {
    const raw = JSON.stringify({
      event_type: 'PAYMENT.CAPTURE.COMPLETED',
      resource: { id: 'CAP-1', custom_id: 'PAY-1', amount: { currency_code: 'NGN', value: '125.00' }, update_time: '2026-01-02T03:04:05Z' },
      create_time: '2026-01-01T00:00:00Z',
    });
    mockFetch([
      { match: (u) => u.includes('/v1/oauth2/token'), json: { access_token: 'tok', expires_in: 3600 } },
      { match: (u) => u.includes('verify-webhook-signature'), json: { verification_status: 'SUCCESS' } },
    ]);
    const result = await paypalGateway.verifyWebhook(
      {
        'paypal-transmission-id': 't',
        'paypal-transmission-time': '2026-01-01T00:00:00Z',
        'paypal-transmission-sig': 's',
        'paypal-cert-url': 'https://api.paypal.com/cert',
        'paypal-auth-algo': 'SHA256withRSA',
      },
      raw,
    );
    expect(result).toMatchObject({ status: 'SUCCESS', reference: 'PAY-1', providerTransactionId: 'CAP-1', amount: 125, currency: 'NGN' });
  });

  it('verifyWebhook maps CHECKOUT.ORDER.APPROVED to PENDING (authorized ≠ captured)', async () => {
    const raw = JSON.stringify({
      event_type: 'CHECKOUT.ORDER.APPROVED',
      resource: { id: 'ORDER-1', reference_id: 'PAY-1', amount: { currency_code: 'NGN', value: '125.00' }, update_time: '2026-01-01T00:00:00Z' },
      create_time: '2026-01-01T00:00:00Z',
    });
    mockFetch([
      { match: (u) => u.includes('/v1/oauth2/token'), json: { access_token: 'tok', expires_in: 3600 } },
      { match: (u) => u.includes('verify-webhook-signature'), json: { verification_status: 'SUCCESS' } },
    ]);
    const result = await paypalGateway.verifyWebhook(
      {
        'paypal-transmission-id': 't',
        'paypal-transmission-time': '2026-01-01T00:00:00Z',
        'paypal-transmission-sig': 's',
        'paypal-cert-url': 'https://api.paypal.com/cert',
        'paypal-auth-algo': 'SHA256withRSA',
      },
      raw,
    );
    expect(result).toMatchObject({ status: 'PENDING', reference: 'PAY-1' });
  });
});

describe('Blockonomics adapter verification', () => {
  it('creates a fiat intent and uses the provider BTC quote in satoshis', async () => {
    mockFetch([
      { match: (u, init) => u.endsWith('/v2/payment_intents') && init?.method === 'POST', json: { data: { id: 'pi_12345678' } } },
      { match: (u, init) => u.endsWith('/v2/pay/pi_12345678') && init?.method === 'POST', json: { data: { address: 'bc1qtest', crypto_amount: '123456', expires_timestamp: 1767226000 } } },
    ]);
    const result = await blockonomicsGateway.initialize({
      amount: 12.5,
      currency: 'USD',
      reference: 'PAY-BTC',
      email: 'buyer@example.com',
      metadata: { callbackPath: '/api/v1/payment-intent-engine/webhooks/blockonomics' },
    });
    expect(result).toMatchObject({ gateway: 'BLOCKONOMICS', reference: 'PAY-BTC', providerTransactionId: 'pi_12345678', amount: 12.5, currency: 'USD' });
    expect(result.authorizationUrl).toContain('/checkout/blockonomics?intentId=pi_12345678');
    expect(result.raw).toMatchObject({ address: 'bc1qtest', cryptoAmount: '0.00123456', satoshis: 123456 });
  });

  it('verifies a paid fiat intent against its stored provider ID and WMPC reference', async () => {
    mockFetch([{
      match: (u) => u.endsWith('/v2/payment_intents/pi_12345678'),
      json: { data: { id: 'pi_12345678', extra_data: 'PAY-BTC', status: 'paid', amount: '12.50', currency: 'USD', payments: [{ status: 'confirmed', txid: 'tx1', paid_timestamp: 1767225845 }] } },
    }]);
    const result = await blockonomicsGateway.verify('PAY-BTC', { providerTransactionId: 'pi_12345678' });
    expect(result).toMatchObject({ status: 'SUCCESS', reference: 'PAY-BTC', providerTransactionId: 'pi_12345678', amount: 12.5, currency: 'USD', paidAt: new Date(1767225845 * 1000).toISOString() });
  });

  it('returns PENDING for an unconfirmed intent and for a mismatched reference', async () => {
    mockFetch([{
      match: (u) => u.endsWith('/v2/payment_intents/pi_12345678'),
      json: { data: { id: 'pi_12345678', extra_data: 'SOMEONE-ELSE', status: 'processing', amount: '12.50', currency: 'USD' } },
    }]);
    expect((await blockonomicsGateway.verify('PAY-BTC', { providerTransactionId: 'pi_12345678' })).status).toBe('PENDING');
  });

  it('surfaces Blockonomics API failures instead of treating them as unpaid', async () => {
    mockFetch([{ match: (u) => u.includes('/v2/payment_intents/'), status: 503, json: { message: 'temporarily unavailable' } }]);
    await expect(blockonomicsGateway.verify('PAY-BTC', { providerTransactionId: 'pi_12345678' })).rejects.toMatchObject({ code: 'GATEWAY_ERROR' });
  });

  it('verifies GET intent callbacks against canonical API state', async () => {
    const reference = 'PAY-BTC';
    const url = `http://localhost:5000/callback?secret=${process.env.BLOCKONOMICS_CALLBACK_SECRET}&id=pi_12345678`;
    const raw = JSON.stringify({ status: 'paid', amount: '999999', extra_data: 'FORGED' });
    mockFetch([{
      match: (u) => u.endsWith('/v2/payment_intents/pi_12345678'),
      json: { data: { id: 'pi_12345678', extra_data: reference, status: 'paid', amount: '12.50', currency: 'USD' } },
    }]);
    const result = await blockonomicsGateway.verifyWebhook({ 'x-callback-url': url }, raw);
    expect(result).toMatchObject({ status: 'SUCCESS', reference, providerTransactionId: 'pi_12345678', amount: 12.5, currency: 'USD' });
  });

  it('rejects callbacks with the wrong configured secret', async () => {
    const url = 'http://localhost:5000/callback?secret=wrong-secret&id=pi_12345678';
    await expect(blockonomicsGateway.verifyWebhook({ 'x-callback-url': url }, '{}')).rejects.toMatchObject({ code: 'INVALID_SIGNATURE' });
  });

  it('does not trust forged paid status, amount or reference from callback parameters', async () => {
    const url = `http://localhost:5000/callback?secret=${process.env.BLOCKONOMICS_CALLBACK_SECRET}&id=pi_12345678`;
    mockFetch([{ match: (u) => u.endsWith('/v2/payment_intents/pi_12345678'), json: { data: { id: 'pi_12345678', extra_data: 'PAY-BTC', status: 'unpaid', amount: '12.50', currency: 'USD' } } }]);
    const result = await blockonomicsGateway.verifyWebhook(
      { 'x-callback-url': url },
      JSON.stringify({ status: 'paid', amount: '999999999', extra_data: 'FORGED' }),
    );
    expect(result).toMatchObject({ status: 'PENDING', reference: 'PAY-BTC' });
    expect(result?.providerTransactionId).toBe('pi_12345678');
  });
});
