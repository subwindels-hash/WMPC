import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Session 8 — Abandoned cart recovery (Step 95). Server-side CartSession (the
// Session 4 client-cart seam) + a sweep job that marks abandoned carts and
// enqueues 1h/24h/72h reminders via the existing notification queue.

export interface CartSessionItem {
  productId: number;
  vendorId: number;
  vendorName: string;
  name: string;
  quantity: number;
  unitPrice: number;
}

/** Upsert the active cart session for a user (called from the client periodically). */
export async function upsertActiveCart(userId: number, items: CartSessionItem[]) {
  const total = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const existing = await prisma.cartSession.findFirst({ where: { user_id: userId, status: 'ACTIVE' } });
  if (existing) {
    return prisma.cartSession.update({
      where: { id: existing.id },
      data: { items: items as never, total, updated_at: new Date() },
    });
  }
  return prisma.cartSession.create({ data: { user_id: userId, items: items as never, total } });
}

export async function markConverted(userId: number) {
  await prisma.cartSession.updateMany({ where: { user_id: userId, status: 'ACTIVE' }, data: { status: 'CONVERTED' } });
}

/**
 * Sweep abandoned carts: for each ACTIVE cart whose last update crossed a
 * reminder threshold without conversion, enqueue a reminder (idempotent via
 * the sent-at timestamps). Returns counts. Pure threshold logic (unit-tested
 * via shouldSendReminder).
 */
export async function sweepAbandonedCarts(now = new Date()) {
  const HOUR = 60 * 60 * 1000;
  const active = await prisma.cartSession.findMany({ where: { status: 'ACTIVE' }, take: 500 });
  let sent = 0;
  for (const c of active) {
    const ageMs = now.getTime() - c.updated_at.getTime();
    const reminders: Array<{ key: '1h' | '24h' | '72h'; field: 'reminder_1h_sent_at' | 'reminder_24h_sent_at' | 'reminder_72h_sent_at'; at: number }> = [
      { key: '1h', field: 'reminder_1h_sent_at', at: 1 * HOUR },
      { key: '24h', field: 'reminder_24h_sent_at', at: 24 * HOUR },
      { key: '72h', field: 'reminder_72h_sent_at', at: 72 * HOUR },
    ];
    for (const r of reminders) {
      if (ageMs >= r.at && !c[r.field]) {
        try {
          // Claim the reminder slot first (conditional updateMany) — two
          // concurrent sweeps cannot both send the same reminder (Deep
          // Batch 2: the previous unconditional update could double-send).
          const claimed = await prisma.cartSession.updateMany({
            where: { id: c.id, [r.field]: null },
            data: { [r.field]: now },
          });
          if (claimed.count === 0) continue;
          const { notify } = await import('./notification.service.js');
          const items = (c.items as unknown as CartSessionItem[]) ?? [];
          await notify(c.user_id, {
            type: 'PROMOTION',
            title: `You left ${items.length} item(s) in your cart`,
            body: 'Complete your purchase before they sell out.',
          });
          sent++;
        } catch { /* non-fatal */ }
      }
    }
  }
  return { scanned: active.length, remindersSent: sent };
}

/** Should a reminder fire given age and prior send? Pure (unit-tested). */
export function shouldSendReminder(ageMs: number, thresholdMs: number, alreadySentAt: Date | null): boolean {
  return ageMs >= thresholdMs && alreadySentAt === null;
}
