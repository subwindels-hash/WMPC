/**
 * WMPC WhatsApp Commerce Channel — cart adapter.
 *
 * There is exactly ONE authoritative cart per WMPC customer (CartSession in
 * the existing cartRecovery module). WhatsApp reads/updates that same cart so
 * web, mobile and WhatsApp share a single cart.
 */
import { prisma } from '../../config/database.js';
import { upsertActiveCart, type CartSessionItem } from '../cartRecovery.service.js';

export { upsertActiveCart };
export type { CartSessionItem };

/** Read the authoritative active cart for a WMPC user. */
export async function getCartForUser(userId: number) {
  const cart = await prisma.cartSession.findFirst({
    where: { user_id: userId, status: 'ACTIVE' },
    orderBy: { updated_at: 'desc' },
  });
  return (
    cart ?? {
      id: 0,
      user_id: userId,
      items: [],
      status: 'ACTIVE',
      total: '0',
      reminder_1h_sent_at: null,
      reminder_24h_sent_at: null,
      reminder_72h_sent_at: null,
      created_at: new Date(),
      updated_at: new Date(),
    }
  );
}
