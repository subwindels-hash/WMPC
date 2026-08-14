/**
 * WMPC Telegram Commerce Channel — cart adapter.
 *
 * There is exactly ONE authoritative cart per WMPC customer (CartSession in
 * the existing cartRecovery module). Telegram reads/updates that same cart so
 * web, mobile, WhatsApp and Telegram share a single cart.
 */
import { withTenantContext } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { authIdentityContext } from '../auth.service.js';
import { upsertActiveCart, type CartSessionItem } from '../cartRecovery.service.js';

export { upsertActiveCart };
export type { CartSessionItem };

export function telegramCartUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'telegram.cart',
    requestId: undefined,
  };
}

export async function resolveTelegramCartUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } })
  );
  return u?.tenant_id ?? null;
}

/** Read the authoritative active cart for a WMPC user. */
export async function getCartForUser(userId: number) {
  return withTenantContext(telegramCartUserContext(await resolveTelegramCartUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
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
  });
}
