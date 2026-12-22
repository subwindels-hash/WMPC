import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { describeDb } from './dbGate.js';
import {
  buildVapidAuthHeader,
  encryptWebPushPayload,
  resolveVapidKeys,
} from '../src/utils/webPushCrypto';
import {
  canCustomerCancelOrder,
  canCustomerConfirmDelivery,
  cancelOrderByCustomer,
  confirmOrderDeliveryByCustomer,
} from '../src/services/order.service';
import {
  listMyPushSubscriptions,
  registerPushSubscription,
  removePushSubscription,
} from '../src/services/notification.service';
import {
  answerProductQuestion,
  askProductQuestion,
  compareProducts,
  listProductQuestions,
} from '../src/services/product.service';
import { vendorReviews } from '../src/services/vendorProduct.service';
import { getProductAlertStatus, upsertProductAlert } from '../src/services/wishlist.service';

describe('RFC 8291 / RFC 8292 Web Push Cryptography', () => {
  it('resolves URL-safe base64 uncompressed P-256 VAPID keys and signs ES256 JWT authorization headers', () => {
    const keys = resolveVapidKeys();
    expect(keys.publicKey.length).toBeGreaterThanOrEqual(86);
    expect(keys.privateKeyJwk.kty).toBe('EC');

    const authHeader = buildVapidAuthHeader(
      'https://fcm.googleapis.com/fcm/send/demo-token',
      keys,
    );

    expect(authHeader).toMatch(/^vapid t=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+, k=[A-Za-z0-9_-]+$/);
    const jwt = authHeader.slice('vapid t='.length).split(',')[0];
    const [headerB64, payloadB64] = jwt.split('.');
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    expect(header).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(payload.aud).toBe('https://fcm.googleapis.com');
    expect(payload.sub).toBe(keys.subject);
  });

  it('encrypts push JSON payloads using aes128gcm content-coding header and P-256 ECDH key agreement', () => {
    const uaEcdh = crypto.createECDH('prime256v1');
    uaEcdh.generateKeys();
    const p256dh = uaEcdh.getPublicKey().toString('base64url');
    const auth = crypto.randomBytes(16).toString('base64url');

    const plaintext = JSON.stringify({
      title: 'Price Drop Alert!',
      body: 'Wireless Headphones dropped to ₦42,000',
      url: '/products/10',
    });

    const body = encryptWebPushPayload(plaintext, p256dh, auth);
    // aes128gcm header: 16-byte salt + 4-byte rs (4096) + 1-byte idlen (65) + 65-byte uncompressed server pubkey = 86 bytes + ciphertext + 16-byte tag
    expect(body.length).toBeGreaterThan(86 + 16);
    expect(body.readUInt32BE(16)).toBe(4096);
    expect(body.readUInt8(20)).toBe(65);
    expect(body.readUInt8(21)).toBe(0x04);
  });
});

describe('Post-Purchase State Machine Guards', () => {
  it('permits customer cancellation only prior to shipment (PENDING, PAID, PROCESSING)', () => {
    expect(canCustomerCancelOrder('PENDING')).toBe(true);
    expect(canCustomerCancelOrder('PAID')).toBe(true);
    expect(canCustomerCancelOrder('PROCESSING')).toBe(true);
    expect(canCustomerCancelOrder('SHIPPED')).toBe(false);
    expect(canCustomerCancelOrder('COMPLETED')).toBe(false);
    expect(canCustomerCancelOrder('CANCELLED')).toBe(false);
  });

  it('permits customer delivery confirmation only once shipped or delivered', () => {
    expect(canCustomerConfirmDelivery('SHIPPED')).toBe(true);
    expect(canCustomerConfirmDelivery('OUT_FOR_DELIVERY')).toBe(true);
    expect(canCustomerConfirmDelivery('DELIVERED')).toBe(true);
    expect(canCustomerConfirmDelivery('PENDING')).toBe(false);
    expect(canCustomerConfirmDelivery('COMPLETED')).toBe(false);
  });
});

// describeDb: same WMPC_RUN_DB_TESTS gating, plus the shared-suite lock.
describeDb('Post-Purchase Domain Guards against Live DB', () => {
  it('returns ORDER_NOT_FOUND when cancelling or confirming a non-existent order id', async () => {
    await expect(cancelOrderByCustomer(999_999_999, 1, 'Test')).rejects.toThrow(/Order not found/i);
    await expect(confirmOrderDeliveryByCustomer(999_999_999, 1)).rejects.toThrow(/Order not found/i);
  });

  it('compares products, persists Q&A with vendor inbox visibility, and manages wishlist alerts & push subscriptions', async () => {
    const { PrismaClient } = await import('@prisma/client');
    const { prismaClientOptions } = await import('../src/config/prismaAdapter');
    const prisma = new PrismaClient(prismaClientOptions());
    try {
      const customer = await prisma.user.findUnique({ where: { email: 'customer@windels.com' } });
      const vendor = await prisma.user.findUnique({ where: { email: 'vendor@windels.com' } });
      const products = await prisma.product.findMany({ where: { status: 'ACTIVE' }, take: 2, orderBy: { id: 'asc' } });
      if (!customer || !vendor || products.length < 1) return;

      const compared = await compareProducts(products.map((p) => p.id));
      expect(compared.length).toBeGreaterThanOrEqual(1);
      expect(compared[0]).toHaveProperty('price');

      const targetProduct = products[0];
      const sellerUserId = targetProduct.vendor_id;

      // Q&A ask -> unauthorized third-party vendor rejected -> actual seller answer -> vendor inbox query
      const q = await askProductQuestion(targetProduct.id, customer.id, 'Does this come with the manufacturer warranty?');
      expect(q.id).toBeGreaterThan(0);

      if (vendor.id !== sellerUserId) {
        await expect(
          answerProductQuestion(targetProduct.id, q.id, vendor.id, 'VENDOR', 'Unauthorized vendor reply'),
        ).rejects.toThrow(/verified seller/i);
      }

      const ans = await answerProductQuestion(
        targetProduct.id,
        q.id,
        sellerUserId,
        'VENDOR',
        'Yes, 12-month official warranty included.',
      );
      expect(ans.id).toBeGreaterThan(0);

      const listedQa = await listProductQuestions(targetProduct.id);
      expect(listedQa.some((item: { id: number }) => item.id === q.id)).toBe(true);

      const inbox = await vendorReviews(sellerUserId, { page: 1, limit: 10 });
      expect(Array.isArray(inbox.questions)).toBe(true);
      expect(inbox.questions.some((item: { id: number }) => item.id === q.id)).toBe(true);

      // Cleanup test Q&A rows
      await prisma.productAnswer.deleteMany({ where: { question_id: q.id } });
      await prisma.productQuestion.deleteMany({ where: { id: q.id } });

      // Wishlist restock & price-drop alert toggle
      const alert = await upsertProductAlert(customer.id, {
        productId: targetProduct.id,
        notifyOnPriceDrop: true,
        targetPrice: Math.max(1, Number(targetProduct.price) - 100),
      });
      expect(alert.notifyOnPriceDrop).toBe(true);
      const fetchedAlert = await getProductAlertStatus(customer.id, targetProduct.id);
      expect(fetchedAlert.notifyOnPriceDrop).toBe(true);

      // Push subscription register -> list -> remove (both Web Push and Expo Mobile)
      const uaEcdh = crypto.createECDH('prime256v1');
      uaEcdh.generateKeys();
      const sub = await registerPushSubscription(customer.id, {
        platform: 'WEB_PUSH',
        endpoint: `https://push.example.invalid/sub/${Date.now()}`,
        p256dhKey: uaEcdh.getPublicKey().toString('base64url'),
        authKey: crypto.randomBytes(16).toString('base64url'),
        deviceLabel: 'Vitest Live Verification Browser',
      });
      expect(sub.id).toBeGreaterThan(0);

      const expoSub = await registerPushSubscription(customer.id, {
        platform: 'EXPO_ANDROID',
        endpoint: `ExponentPushToken[vitest-${Date.now()}]`,
        deviceLabel: 'Vitest Android Device',
      });
      expect(expoSub.id).toBeGreaterThan(0);

      const activeSubs = await listMyPushSubscriptions(customer.id);
      expect(activeSubs.some((s: { id: number }) => s.id === sub.id)).toBe(true);
      expect(activeSubs.some((s: { id: number }) => s.id === expoSub.id)).toBe(true);
      await removePushSubscription(customer.id, sub.id);
      await removePushSubscription(customer.id, expoSub.id);
      await prisma.pushSubscription.deleteMany({ where: { id: { in: [sub.id, expoSub.id] } } });
    } finally {
      await prisma.$disconnect();
    }
  });
});
