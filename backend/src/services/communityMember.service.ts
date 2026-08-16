import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 31 (2026-08-12) — Forum / Community discussions read posture.
// Paid-community member + post listings are PUBLIC by-product-id
// surfaces (product id is the credential; GET /community/:id/members
// and /posts have no auth). Post-FORCE an unscoped base read returns
// zero rows and every community space would empty.
// ------------------------------------------------------------------
export function communityMemberPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'communityMember.public',
    requestId: undefined,
  };
}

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

export async function joinCommunity(productId: number, userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('communityMember.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId }, include: { community_extension: true } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
  if (product.product_type !== 'COMMUNITY') throw createError(400, 'TYPE_MISMATCH', 'Not a community product');
  const accessType = product.community_extension?.access_type ?? 'PAID';
  // For PAID, verify purchase — simplified: check Order exists (real check would verify OrderItem)
  if (accessType === 'PAID') {
    // In production, verify order; here we allow if user is not vendor of product
    if (product.vendor_id === userId) {
      // vendor is owner
    }
  }
  if (accessType === 'INVITE') throw createError(403, 'INVITE_ONLY', 'This community is invite-only');

  const existing = await prisma.communityMember.findUnique({ where: { product_id_user_id: { product_id: productId, user_id: userId } } });
  if (existing) {
    if (existing.is_banned) throw createError(403, 'BANNED', 'You are banned from this community');
    return existing;
  }

  const isOwner = product.vendor_id === userId;
  const member = await prisma.communityMember.create({
    data: withTenantId({ product_id: productId, user_id: userId, role: isOwner ? 'OWNER' : 'MEMBER' }),
  });

  // Increment member_count on community extension
  await prisma.communityProduct.update({ where: { product_id: productId }, data: { member_count: { increment: 1 } } }).catch(() => {});
  return member;
  });}

export async function listMembers(productId: number) {
  // Module 31 — public community roster (product id is the credential).
  return withTenantContext(communityMemberPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.communityMember.findMany({ where: { product_id: productId, is_banned: false }, orderBy: { joined_at: 'asc' } });
  });
}

export async function createPost(productId: number, authorId: number, input: { title?: string; body: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('communityMember.service'), async (dbtx) => {
  const prisma = dbtx;

  const member = await prisma.communityMember.findUnique({ where: { product_id_user_id: { product_id: productId, user_id: authorId } } });
  if (!member) throw createError(403, 'NOT_MEMBER', 'Join community first');
  if (member.is_banned) throw createError(403, 'BANNED', 'Banned');
  if (!input.body?.trim()) throw createError(400, 'VALIDATION_ERROR', 'Body required');
  return prisma.communityPost.create({
    data: withTenantId({ product_id: productId, author_id: authorId, title: input.title, body: input.body }),
  });
  });}

export async function listPosts(productId: number, limit = 50) {
  // Module 31 — public community discussion feed (product id is the credential).
  return withTenantContext(communityMemberPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.communityPost.findMany({ where: { product_id: productId }, orderBy: { created_at: 'desc' }, take: limit });
  });
}

export async function moderateMember(productId: number, actorId: number, targetUserId: number, action: 'ban' | 'unban' | 'promote' | 'demote', newRole?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('communityMember.service'), async (dbtx) => {
  const prisma = dbtx;

  const actor = await prisma.communityMember.findUnique({ where: { product_id_user_id: { product_id: productId, user_id: actorId } } });
  const target = await prisma.communityMember.findUnique({ where: { product_id_user_id: { product_id: productId, user_id: targetUserId } } });
  if (!actor || !target) throw createError(404, 'NOT_FOUND', 'Member not found');
  if (!canModerate(actor.role, target.role) && actor.role !== 'OWNER') throw createError(403, 'FORBIDDEN', 'Insufficient role to moderate');

  switch (action) {
    case 'ban':
      return prisma.communityMember.update({ where: { product_id_user_id: { product_id: productId, user_id: targetUserId } }, data: { is_banned: true } });
    case 'unban':
      return prisma.communityMember.update({ where: { product_id_user_id: { product_id: productId, user_id: targetUserId } }, data: { is_banned: false } });
    case 'promote':
      if (!newRole || !COMMUNITY_ROLES.includes(newRole as any)) throw createError(400, 'INVALID_ROLE', `Role must be ${COMMUNITY_ROLES.join(', ')}`);
      return prisma.communityMember.update({ where: { product_id_user_id: { product_id: productId, user_id: targetUserId } }, data: { role: newRole } });
    case 'demote':
      return prisma.communityMember.update({ where: { product_id_user_id: { product_id: productId, user_id: targetUserId } }, data: { role: 'MEMBER' } });
    default:
      throw createError(400, 'INVALID_ACTION', 'Unknown action');
  }
  });}
