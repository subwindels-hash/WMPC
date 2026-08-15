import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 26 (2026-08-12) — Orders/checkout read posture.
// cartRecoveryAnalytics is a platform-wide admin console (conversion
// rate across every tenant's carts). sweepAbandonedCarts stays
// unwrapped (documented batch-loop exclusion).
// ------------------------------------------------------------------
export function cartRecoveryPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'cartRecovery.admin',
    requestId: undefined,
  };
}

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
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('cartRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  const total = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const existing = await prisma.cartSession.findFirst({ where: { user_id: userId, status: 'ACTIVE' } });
  if (existing) {
    return prisma.cartSession.update({
      where: { id: existing.id },
      data: { items: items as never, total, updated_at: new Date() },
    });
  }
  // Session 36 Module 4 (§19) — the bot cart adapter (WhatsApp/Telegram
  // addToCart) hits this create; under FORCE RLS an unstamped insert was
  // rejected ("new row violates row-level security policy for cart_sessions")
  // and rolled back the whole checkout. Stamp the ambient tenant like every
  // other create path.
  return prisma.cartSession.create({ data: withTenantId({ user_id: userId, items: items as never, total }) });
  });}

export async function markConverted(userId: number, orderId?: number) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('cartRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  const active = await prisma.cartSession.findFirst({ where: { user_id: userId, status: 'ACTIVE' } });
  if (!active) return { updated: 0 };
  return prisma.cartSession.update({
    where: { id: active.id },
    data: {
      status: 'CONVERTED',
      converted_at: new Date(),
      converted_order_id: orderId,
      items: active.items as never,
    },
  });
  });}

export async function cartRecoveryAnalytics(days = 30) {
  // Module 26 — admin conversion console spans ALL tenants.
  return withTenantContext(cartRecoveryPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const since = new Date(Date.now() - days * 86400000);
    const [created, converted, reminders] = await Promise.all([
      prisma.cartSession.count({ where: { created_at: { gte: since } } }),
      prisma.cartSession.count({ where: { created_at: { gte: since }, status: 'CONVERTED' } }),
      prisma.cartSession.aggregate({
        where: { created_at: { gte: since } },
        _count: true,
        _sum: { total: true },
      }),
    ]);
    return {
      days,
      createdCarts: created,
      convertedCarts: converted,
      conversionRate: created ? Math.round((converted / created) * 10000) / 100 : 0,
      recoveredRevenue: Number(reminders._sum.total ?? 0),
    };
  });
}

/**
 * Sweep abandoned carts: for each ACTIVE cart whose last update crossed a
 * reminder threshold without conversion, enqueue a reminder (idempotent via
 * the sent-at timestamps). Returns counts. Pure threshold logic (unit-tested
 * via shouldSendReminder).
 */
export async function sweepAbandonedCarts(now = new Date()) {
  // Intentionally NOT wrapped in withTenantContext (phase 2/4 documented
  // exclusion): this batch reminder loop must not hold one PG transaction
  // across a 500-row sweep with notification round-trips; its per-reminder
  // claims are already race-safe conditional updateMany.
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
            body: r.key === '1h' ? 'Your cart is waiting — complete checkout now.' : r.key === '24h' ? 'Still interested? These items may sell out.' : 'Last reminder: finish checkout or save your cart for later.',
            data: { cartId: c.id, total: Number(c.total), ctaUrl: '/checkout', reminder: r.key },
          });
          await prisma.cartSession.updateMany({ where: { id: c.id, status: 'ACTIVE' }, data: { status: r.key === '72h' ? 'ABANDONED' : 'ACTIVE' } });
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
