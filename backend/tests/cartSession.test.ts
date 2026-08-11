import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient, CartSessionStatus } from '@prisma/client';
import {
  createCartSession,
  listCartSessions,
  getCartSession,
  getActiveCartSession,
  addItemToCart,
  removeItemFromCart,
  clearCart,
  checkoutCart,
  abandonCart,
  getAbandonedCartsNeedingReminders,
  updateCartSession,
  deleteCartSession,
} from '../src/services/cartSession.service.js';

const prisma = new PrismaClient();

// Helper to create test data
function cartSessionData(overrides: Partial<Parameters<typeof createCartSession>[0]> = {}) {
  return {
    userId: 1,
    items: [
      { productId: 1, vendorId: 1, quantity: 2, unitPrice: 50.00 },
      { productId: 2, vendorId: 1, quantity: 1, unitPrice: 100.00 },
    ],
    status: 'ACTIVE' as CartSessionStatus,
    total: 200.00,
    ...overrides,
  };
}

describe('CartSession Service', () => {
  beforeAll(async () => {
    await prisma.cartSession.deleteMany({
      where: { user_id: { in: [1, 2, 3, 4, 5] } },
    });
  });

  afterAll(async () => {
    await prisma.cartSession.deleteMany({
      where: { user_id: { in: [1, 2, 3, 4, 5] } },
    });
  });

  describe('createCartSession', () => {
    it('creates a Cart Session with required fields', async () => {
      const data = cartSessionData();
      const result = await createCartSession(data);
      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.user_id).toBe(1);
      expect(result.items).toEqual(data.items);
      expect(result.status).toBe('ACTIVE');
      expect(result.total).toBe(200.00);
    });

    it('creates a Cart Session with default values', async () => {
      const data = cartSessionData({ items: undefined, status: undefined, total: undefined });
      const result = await createCartSession(data);
      expect(result).toBeDefined();
      expect(result.items).toEqual([]);
      expect(result.status).toBe('ACTIVE');
      expect(result.total).toBe(0.00);
    });

    it('creates Cart Sessions for different users', async () => {
      const users = [1, 2, 3, 4, 5];
      for (const userId of users) {
        const data = cartSessionData({ userId });
        const result = await createCartSession(data);
        expect(result.user_id).toBe(userId);
      }
    });

    it('creates Cart Sessions with different statuses', async () => {
      const statuses: CartSessionStatus[] = ['ACTIVE', 'CHECKED_OUT', 'ABANDONED'];
      for (const status of statuses) {
        const data = cartSessionData({ status, userId: 10 + statuses.indexOf(status) });
        const result = await createCartSession(data);
        expect(result.status).toBe(status);
      }
    });
  });

  describe('listCartSessions', () => {
    it('returns an array of Cart Sessions', async () => {
      const results = await listCartSessions();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by userId', async () => {
      const userId = 100;
      const data = cartSessionData({ userId });
      await createCartSession(data);
      const results = await listCartSessions(userId);
      expect(results.every(s => s.user_id === userId)).toBe(true);
    });

    it('filters by status', async () => {
      const status = 'ABANDONED' as CartSessionStatus;
      const data = cartSessionData({ status, userId: 101 });
      await createCartSession(data);
      const results = await listCartSessions(undefined, status);
      expect(results.every(s => s.status === status)).toBe(true);
    });

    it('orders by updated_at descending', async () => {
      const data1 = cartSessionData({ userId: 200 });
      const data2 = cartSessionData({ userId: 201 });
      await createCartSession(data1);
      const created2 = await createCartSession(data2);
      const results = await listCartSessions();
      expect(results.length).toBeGreaterThanOrEqual(2);
      expect(results[0].id).toBe(created2.id);
    });
  });

  describe('getCartSession', () => {
    it('retrieves a specific Cart Session by ID', async () => {
      const data = cartSessionData();
      const created = await createCartSession(data);
      const result = await getCartSession(created.id);
      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getCartSession(999999);
      expect(result).toBeNull();
    });
  });

  describe('getActiveCartSession', () => {
    it('retrieves the active Cart Session for a user', async () => {
      const userId = 300;
      const data = cartSessionData({ userId, status: 'ACTIVE' });
      const created = await createCartSession(data);
      const result = await getActiveCartSession(userId);
      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.status).toBe('ACTIVE');
    });

    it('returns null for user with no active cart', async () => {
      const result = await getActiveCartSession(999999);
      expect(result).toBeNull();
    });

    it('returns the most recently updated active cart', async () => {
      const userId = 301;
      const data1 = cartSessionData({ userId, status: 'ACTIVE' });
      const data2 = cartSessionData({ userId, status: 'ACTIVE' });
      await createCartSession(data1);
      const created2 = await createCartSession(data2);
      const result = await getActiveCartSession(userId);
      expect(result).toBeDefined();
      expect(result?.id).toBe(created2.id);
    });
  });

  describe('addItemToCart', () => {
    it('adds an item to cart', async () => {
      const data = cartSessionData({ items: [], total: 0 });
      const created = await createCartSession(data);
      const item = { productId: 100, vendorId: 1, quantity: 3, unitPrice: 25.00 };
      const result = await addItemToCart(created.id, item);
      expect(result).toBeDefined();
      expect(result.items).toEqual([item]);
      expect(result.total).toBe(75.00);
    });

    it('adds multiple items to cart', async () => {
      const data = cartSessionData({ items: [], total: 0, userId: 400 });
      const created = await createCartSession(data);
      const item1 = { productId: 100, vendorId: 1, quantity: 2, unitPrice: 25.00 };
      const item2 = { productId: 101, vendorId: 1, quantity: 1, unitPrice: 50.00 };
      await addItemToCart(created.id, item1);
      const result = await addItemToCart(created.id, item2);
      expect(result).toBeDefined();
      expect(result.items.length).toBe(2);
      expect(result.total).toBe(100.00);
    });

    it('updates total when adding items', async () => {
      const data = cartSessionData({ items: [], total: 0, userId: 401 });
      const created = await createCartSession(data);
      const item = { productId: 200, vendorId: 1, quantity: 5, unitPrice: 10.00 };
      const result = await addItemToCart(created.id, item);
      expect(result).toBeDefined();
      expect(result.total).toBe(50.00);
    });
  });

  describe('removeItemFromCart', () => {
    it('removes an item from cart', async () => {
      const data = cartSessionData({ userId: 500 });
      const created = await createCartSession(data);
      const result = await removeItemFromCart(created.id, 1);
      expect(result).toBeDefined();
      expect(result.items.length).toBe(1);
      expect(result.total).toBe(100.00);
    });

    it('removes all items of a product', async () => {
      const data = cartSessionData({
        items: [
          { productId: 300, vendorId: 1, quantity: 2, unitPrice: 50.00 },
          { productId: 300, vendorId: 1, quantity: 1, unitPrice: 50.00 },
        ],
        userId: 501,
      });
      const created = await createCartSession(data);
      const result = await removeItemFromCart(created.id, 300);
      expect(result).toBeDefined();
      expect(result.items.length).toBe(0);
      expect(result.total).toBe(0);
    });

    it('handles removing non-existent item', async () => {
      const data = cartSessionData({ userId: 502 });
      const created = await createCartSession(data);
      const result = await removeItemFromCart(created.id, 999999);
      expect(result).toBeDefined();
      expect(result.items.length).toBe(2); // Unchanged
    });
  });

  describe('clearCart', () => {
    it('clears all items from cart', async () => {
      const data = cartSessionData({ userId: 600 });
      const created = await createCartSession(data);
      const result = await clearCart(created.id);
      expect(result).toBeDefined();
      expect(result.items).toEqual([]);
      expect(result.total).toBe(0.00);
    });

    it('clears an already empty cart', async () => {
      const data = cartSessionData({ items: [], total: 0, userId: 601 });
      const created = await createCartSession(data);
      const result = await clearCart(created.id);
      expect(result).toBeDefined();
      expect(result.items).toEqual([]);
      expect(result.total).toBe(0.00);
    });
  });

  describe('checkoutCart', () => {
    it('checks out a cart', async () => {
      const data = cartSessionData({ userId: 700 });
      const created = await createCartSession(data);
      const result = await checkoutCart(created.id);
      expect(result).toBeDefined();
      expect(result.status).toBe('CHECKED_OUT');
    });

    it('checks out an already checked out cart', async () => {
      const data = cartSessionData({ status: 'CHECKED_OUT', userId: 701 });
      const created = await createCartSession(data);
      const result = await checkoutCart(created.id);
      expect(result).toBeDefined();
      expect(result.status).toBe('CHECKED_OUT');
    });
  });

  describe('abandonCart', () => {
    it('abandons a cart', async () => {
      const data = cartSessionData({ userId: 800 });
      const created = await createCartSession(data);
      const result = await abandonCart(created.id);
      expect(result).toBeDefined();
      expect(result.status).toBe('ABANDONED');
    });

    it('abandons an already abandoned cart', async () => {
      const data = cartSessionData({ status: 'ABANDONED', userId: 801 });
      const created = await createCartSession(data);
      const result = await abandonCart(created.id);
      expect(result).toBeDefined();
      expect(result.status).toBe('ABANDONED');
    });
  });

  describe('getAbandonedCartsNeedingReminders', () => {
    it('returns abandoned carts needing reminders', async () => {
      // Create an old abandoned cart
      const oldDate = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 hours ago
      const data = cartSessionData({ status: 'ABANDONED', userId: 900 });
      const created = await createCartSession(data);
      await prisma.cartSession.update({
        where: { id: created.id },
        data: { updated_at: oldDate },
      });
      
      const results = await getAbandonedCartsNeedingReminders();
      expect(results).toBeDefined();
      expect(results.oneHour).toBeDefined();
      expect(results.twentyFourHours).toBeDefined();
      expect(results.seventyTwoHours).toBeDefined();
    });
  });

  describe('updateCartSession', () => {
    it('updates a Cart Session', async () => {
      const data = cartSessionData();
      const created = await createCartSession(data);
      const result = await updateCartSession(created.id, {
        status: 'ABANDONED',
        total: 300.00,
      });
      expect(result).toBeDefined();
      expect(result.status).toBe('ABANDONED');
      expect(result.total).toBe(300.00);
    });

    it('partially updates a Cart Session', async () => {
      const data = cartSessionData();
      const created = await createCartSession(data);
      const result = await updateCartSession(created.id, {
        total: 250.00,
      });
      expect(result).toBeDefined();
      expect(result.total).toBe(250.00);
      expect(result.status).toBe(data.status); // Unchanged
    });

    it('updates reminder timestamps', async () => {
      const data = cartSessionData();
      const created = await createCartSession(data);
      const now = new Date();
      const result = await updateCartSession(created.id, {
        reminder1hSentAt: now,
        reminder24hSentAt: now,
        reminder72hSentAt: now,
      });
      expect(result).toBeDefined();
      expect(result.reminder_1h_sent_at).toEqual(now);
      expect(result.reminder_24h_sent_at).toEqual(now);
      expect(result.reminder_72h_sent_at).toEqual(now);
    });
  });

  describe('deleteCartSession', () => {
    it('deletes a Cart Session', async () => {
      const data = cartSessionData();
      const created = await createCartSession(data);
      const result = await deleteCartSession(created.id);
      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);
      const deleted = await getCartSession(created.id);
      expect(deleted).toBeNull();
    });
  });
});
