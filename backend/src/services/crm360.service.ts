import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
const prisma = new PrismaClient();
// Session 16 — Step 145: CRM Customer 360 — segments + unified view.
export async function createSegment(input: { name: string; description?: string; rules?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('crm360.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.customerSegment.create({ data: { name: input.name, description: input.description, rules: (input.rules ?? {}) as Prisma.InputJsonValue } });
  });}
export async function listSegments() { return prisma.customerSegment.findMany({ orderBy: { name: 'asc' } }); }
/** Get a unified customer 360 view from existing data (orders, reviews, wallet, wishlist, loyalty). */
export async function customer360(userId: number) {
  const [orders, reviews, wallet, wishlistCount, loyalty, searchHistory] = await Promise.all([
    prisma.order.count({ where: { customer_id: userId } }),
    prisma.review.count({ where: { user_id: userId } }),
    prisma.wallet.findUnique({ where: { user_id: userId }, select: { balance: true, pending_balance: true } }),
    prisma.wishlistItem.count({ where: { user_id: userId } }),
    prisma.loyaltyAccount.findUnique({ where: { user_id: userId }, select: { points_balance: true, tier: true } }),
    prisma.searchHistory.count({ where: { user_id: userId } }),
  ]);
  return { orders, reviews, wallet, wishlistCount, loyalty, searchHistoryCount: searchHistory };
}
