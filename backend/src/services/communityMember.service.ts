import { authorizeCommunity, checkCommunityAccess, communityRecordContext } from './communityAccess.service.js';
import type { Prisma } from '@prisma/client';
import { withTenantId, withFreshTenantContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Session 14 Step 129 — Community Products (deep)
// Paid community access, private discussions, live chat, roles, moderation, AI moderation
// Built as product_type = 'community', whose space (discussions, roles, chat) is same infra as Step 173,
// and whose paid-access gate reuses Membership product rather than third billing path.
// ============================================================

export const COMMUNITY_ROLES = ['OWNER', 'ADMIN', 'MODERATOR', 'MEMBER'] as const;
export const ACCESS_TYPES = ['PAID', 'FREE', 'INVITE'] as const;

export function canModerate(actorRole: string, targetRole: string): boolean {
  const hierarchy: Record<string, number> = { OWNER: 4, ADMIN: 3, MODERATOR: 2, MEMBER: 1 };
  return (hierarchy[actorRole] ?? 0) > (hierarchy[targetRole] ?? 0);
}

export function scoreCommunityHealth(memberCount: number, postCount: number, activeMembers: number): number {
  if (memberCount === 0) return 0;
  const activityRate = postCount / Math.max(1, memberCount);
  const engagement = activeMembers / memberCount;
  return Math.min(100, Math.round((activityRate * 40 + engagement * 60) * 100) / 100);
}

export async function joinCommunity(productId: number, userId: number, transaction?: Prisma.TransactionClient) {
  const { product, member } = transaction ? await checkCommunityAccess(transaction, productId, userId, false, true, true) : await authorizeCommunity(productId, userId, false, true);
  if (member) return member;
  const grant = async (db: Prisma.TransactionClient) => {
    // Serialize distinct joins too: otherwise two count snapshots can each
    // omit the other new member and overwrite member_count with a stale value.
    await db.$queryRaw`SELECT product_id FROM community_products WHERE product_id = ${productId} FOR UPDATE`;
    const created = await db.communityMember.upsert({
      where: { product_id_user_id: { product_id: productId, user_id: userId } },
      create: withTenantId({ product_id: productId, user_id: userId, role: product.vendor_id === userId ? 'OWNER' : 'MEMBER' }), update: {},
    });
    // Derive the count to keep retries/concurrent joins idempotent.
    const count = await db.communityMember.count({ where: { product_id: productId, is_banned: false } });
    await db.communityProduct.update({ where: { product_id: productId }, data: { member_count: count } });
    return created;
  };
  return transaction ? grant(transaction) : withFreshTenantContext(communityRecordContext(product.tenant_id, userId), grant);
}

export async function listMembers(productId: number, userId?: number) {
  const { product } = await authorizeCommunity(productId, userId, true);
  return withFreshTenantContext(communityRecordContext(product.tenant_id, userId), db => db.communityMember.findMany({
    where: { product_id: productId, is_banned: false }, select: { user_id: true, role: true, joined_at: true }, orderBy: { joined_at: 'asc' },
  }));
}

export async function createPost(productId: number, authorId: number, input: { title?: string; body: string }) {
  const { product } = await authorizeCommunity(productId, authorId, true);
  if (!input.body?.trim()) throw createError(400, 'VALIDATION_ERROR', 'Body required');
  return withFreshTenantContext(communityRecordContext(product.tenant_id, authorId), db => db.communityPost.create({
    data: withTenantId({ product_id: productId, author_id: authorId, title: input.title, body: input.body }),
  }));
}

export async function listPosts(productId: number, limit = 50, userId?: number) {
  const { product } = await authorizeCommunity(productId, userId);
  return withFreshTenantContext(communityRecordContext(product.tenant_id, userId), db => db.communityPost.findMany({
    where: { product_id: productId }, orderBy: { created_at: 'desc' }, take: Math.min(100, Math.max(1, Math.trunc(limit) || 50)),
  }));
}

export async function moderateMember(productId: number, actorId: number, targetUserId: number, action: 'ban' | 'unban' | 'promote' | 'demote', newRole?: string) {
  const { product } = await authorizeCommunity(productId, actorId, true);
  return withFreshTenantContext(communityRecordContext(product.tenant_id, actorId), async (dbtx) => {
  const prisma = dbtx;

  const actor = await prisma.communityMember.findUnique({ where: { product_id_user_id: { product_id: productId, user_id: actorId } } });
  const target = await prisma.communityMember.findUnique({ where: { product_id_user_id: { product_id: productId, user_id: targetUserId } } });
  if (!target || (!actor && actorId !== product.vendor_id)) throw createError(404, 'NOT_FOUND', 'Member not found');
  const actorRole = actorId === product.vendor_id ? 'OWNER' : actor!.role;
  if (targetUserId === product.vendor_id || !canModerate(actorRole, target.role)) throw createError(403, 'FORBIDDEN', 'Insufficient role to moderate');

  switch (action) {
    case 'ban':
      return prisma.communityMember.update({ where: { product_id_user_id: { product_id: productId, user_id: targetUserId } }, data: { is_banned: true } });
    case 'unban':
      return prisma.communityMember.update({ where: { product_id_user_id: { product_id: productId, user_id: targetUserId } }, data: { is_banned: false } });
    case 'promote':
      if (!newRole || !COMMUNITY_ROLES.includes(newRole as any)) throw createError(400, 'INVALID_ROLE', `Role must be ${COMMUNITY_ROLES.join(', ')}`);
      if (newRole === 'OWNER' || !canModerate(actorRole, newRole)) throw createError(403, 'FORBIDDEN', 'Cannot grant a role at or above your own');
      return prisma.communityMember.update({ where: { product_id_user_id: { product_id: productId, user_id: targetUserId } }, data: { role: newRole } });
    case 'demote':
      return prisma.communityMember.update({ where: { product_id_user_id: { product_id: productId, user_id: targetUserId } }, data: { role: 'MEMBER' } });
    default:
      throw createError(400, 'INVALID_ACTION', 'Unknown action');
  }
  });}
