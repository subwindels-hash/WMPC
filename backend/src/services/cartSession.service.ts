import { PrismaClient, CartSessionStatus } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Cart Session Module
// ============================================================

/**
 * Create a new Cart Session
 */
export async function createCartSession(input: {
  userId: number;
  items?: Array<Record<string, unknown>>;
  status?: CartSessionStatus;
  total?: number;
}) {
  return prisma.cartSession.create({
    data: withTenantId({
      user_id: input.userId,
      items: input.items as unknown as Array<Record<string, unknown>>,
      status: input.status || 'ACTIVE',
      total: input.total || 0.00,
    }),
  });
}

/**
 * List all Cart Sessions
 */
export async function listCartSessions(
  userId?: number,
  status?: CartSessionStatus
) {
  return prisma.cartSession.findMany({
    where: {
      user_id: userId,
      status: status,
    },
    orderBy: { updated_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific Cart Session
 */
export async function getCartSession(id: number) {
  return prisma.cartSession.findUnique({
    where: { id },
  });
}

/**
 * Get active Cart Session for a user
 */
export async function getActiveCartSession(userId: number) {
  return prisma.cartSession.findFirst({
    where: {
      user_id: userId,
      status: 'ACTIVE',
    },
    orderBy: { updated_at: 'desc' },
  });
}

/**
 * Update a Cart Session
 */
export async function updateCartSession(
  id: number,
  input: {
    userId?: number;
    items?: Array<Record<string, unknown>>;
    status?: CartSessionStatus;
    total?: number;
    reminder1hSentAt?: Date;
    reminder24hSentAt?: Date;
    reminder72hSentAt?: Date;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.userId !== undefined) data.user_id = input.userId;
  if (input.items !== undefined) data.items = input.items;
  if (input.status !== undefined) data.status = input.status;
  if (input.total !== undefined) data.total = input.total;
  if (input.reminder1hSentAt !== undefined) data.reminder_1h_sent_at = input.reminder1hSentAt;
  if (input.reminder24hSentAt !== undefined) data.reminder_24h_sent_at = input.reminder24hSentAt;
  if (input.reminder72hSentAt !== undefined) data.reminder_72h_sent_at = input.reminder72hSentAt;

  return prisma.cartSession.update({
    where: { id },
    data,
  });
}

/**
 * Delete a Cart Session
 */
export async function deleteCartSession(id: number) {
  return prisma.cartSession.delete({
    where: { id },
  });
}

/**
 * Add item to cart
 */
export async function addItemToCart(id: number, item: Record<string, unknown>) {
  const cart = await getCartSession(id);
  if (!cart) throw new Error('Cart not found');

  const items = cart.items as Array<Record<string, unknown>>;
  items.push(item);

  const total = items.reduce((sum, i) => {
    const price = Number(i.unitPrice || 0);
    const quantity = Number(i.quantity || 1);
    return sum + (price * quantity);
  }, 0);

  return prisma.cartSession.update({
    where: { id },
    data: {
      items: items as unknown as Array<Record<string, unknown>>,
      total: total,
      updated_at: new Date(),
    },
  });
}

/**
 * Remove item from cart
 */
export async function removeItemFromCart(id: number, productId: number) {
  const cart = await getCartSession(id);
  if (!cart) throw new Error('Cart not found');

  const items = (cart.items as Array<Record<string, unknown>>).filter(
    i => Number(i.productId) !== productId
  );

  const total = items.reduce((sum, i) => {
    const price = Number(i.unitPrice || 0);
    const quantity = Number(i.quantity || 1);
    return sum + (price * quantity);
  }, 0);

  return prisma.cartSession.update({
    where: { id },
    data: {
      items: items as unknown as Array<Record<string, unknown>>,
      total: total,
      updated_at: new Date(),
    },
  });
}

/**
 * Clear cart
 */
export async function clearCart(id: number) {
  return prisma.cartSession.update({
    where: { id },
    data: {
      items: [] as unknown as Array<Record<string, unknown>>,
      total: 0.00,
      updated_at: new Date(),
    },
  });
}

/**
 * Checkout cart
 */
export async function checkoutCart(id: number) {
  return prisma.cartSession.update({
    where: { id },
    data: {
      status: 'CHECKED_OUT',
      updated_at: new Date(),
    },
  });
}

/**
 * Abandon cart
 */
export async function abandonCart(id: number) {
  return prisma.cartSession.update({
    where: { id },
    data: {
      status: 'ABANDONED',
      updated_at: new Date(),
    },
  });
}

/**
 * Get abandoned carts needing reminders
 */
export async function getAbandonedCartsNeedingReminders() {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const seventyTwoHoursAgo = new Date(Date.now() - 72 * 60 * 60 * 1000);

  return {
    oneHour: await prisma.cartSession.findMany({
      where: {
        status: 'ABANDONED',
        reminder_1h_sent_at: null,
        updated_at: { lt: oneHourAgo },
      },
    }),
    twentyFourHours: await prisma.cartSession.findMany({
      where: {
        status: 'ABANDONED',
        reminder_24h_sent_at: null,
        reminder_1h_sent_at: { not: null },
        updated_at: { lt: twentyFourHoursAgo },
      },
    }),
    seventyTwoHours: await prisma.cartSession.findMany({
      where: {
        status: 'ABANDONED',
        reminder_72h_sent_at: null,
        reminder_24h_sent_at: { not: null },
        updated_at: { lt: seventyTwoHoursAgo },
      },
    }),
  };
}
