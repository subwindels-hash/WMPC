import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import crypto from 'crypto';
import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';
import { notify } from './notification.service.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';

const prisma = new PrismaClient(prismaClientOptions());

// ---- Step 14 — Affiliate / referral system ----
// Vendors run an AffiliateProgram; any user can generate an AffiliateLink
// (unique code) for it. Sales attributed via the code are tracked as
// AffiliateReferral rows; approved referrals become AffiliatePayouts.

// ---- Programs (vendor side) ----


// ------------------------------------------------------------------
// Module 23 (2026-08-12) — Affiliate read posture.
// Program LISTING + program detail are PUBLIC cross-tenant surfaces
// (any tenant's active program must show on the affiliate marketplace)
// — platform scope. The affiliate's OWN links/referrals resolve the
// caller's OWN tenant (record-derived via authIdentityContext,
// module-12 doctrine). Public link resolution by code (getLinkByCode)
// is also cross-tenant (the code is the credential).
// ------------------------------------------------------------------
export function affiliatePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'affiliate.public',
    requestId: undefined,
  };
}

export function affiliateUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'affiliate.user',
    requestId: undefined,
  };
}

export async function resolveAffiliateUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

export async function getOrCreateProgram(vendorId: number, input?: { commissionRate?: number; minPayout?: number; description?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
  const prisma = dbtx;

  // Module 12 doctrine — identity resolution is a PLATFORM read (same defect
  // as event.service.createEvent): under `getServiceContext()` there is no
  // tenant GUC, so RLS hid the caller's own user row and a valid vendor got
  // 403 NOT_VENDOR on their own affiliate program.
  const vendor = await withFreshTenantContext(authIdentityContext(), async (idtx) =>
    idtx.user.findFirst({ where: { id: vendorId, role: { name: 'VENDOR' } } }),
  );
  if (!vendor) throw createError(403, 'NOT_VENDOR', 'Only vendors can create affiliate programs');

  const existing = await prisma.affiliateProgram.findUnique({ where: { vendor_id: vendorId } });
  if (existing) {
    if (input?.commissionRate !== undefined || input?.minPayout !== undefined || input?.description !== undefined) {
      return prisma.affiliateProgram.update({
        where: { id: existing.id },
        data: {
          ...(input.commissionRate !== undefined ? { commission_rate: input.commissionRate } : {}),
          ...(input.minPayout !== undefined ? { min_payout: input.minPayout } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
        },
      });
    }
    return existing;
  }

  if (!input?.commissionRate) {
    throw createError(400, 'COMMISSION_RATE_REQUIRED', 'Commission rate (%) is required to create a program');
  }

  return prisma.affiliateProgram.create({
    data: withTenantId({
      vendor_id: vendorId,
      commission_rate: input.commissionRate,
      min_payout: input.minPayout ?? 1000,
      description: input.description,
    }),
  });
  });}

export async function getProgram(programId: number) {
  // Module 23 — public cross-tenant program detail (affiliate marketplace).
  return withTenantContext(affiliatePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const program = await prisma.affiliateProgram.findUnique({
      where: { id: programId },
      include: { vendor: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true } } } } },
    });
    if (!program) throw createError(404, 'NOT_FOUND', 'Affiliate program not found');
    return program;
  });
}

export async function listPrograms(query: { page?: number; limit?: number }) {
  // Module 23 — public cross-tenant program listing (affiliate marketplace).
  return withTenantContext(affiliatePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where = { is_active: true };
    const [items, total] = await Promise.all([
      prisma.affiliateProgram.findMany({
        where,
        include: { vendor: { select: { id: true, vendor_profile: { select: { business_name: true, logo_url: true } } } } },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.affiliateProgram.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

// ---- Links (affiliate side) ----

export async function generateLink(programId: number, affiliateId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
  const prisma = dbtx;

  const program = await prisma.affiliateProgram.findUnique({ where: { id: programId } });
  if (!program) throw createError(404, 'NOT_FOUND', 'Affiliate program not found');
  if (!program.is_active) throw createError(400, 'PROGRAM_INACTIVE', 'This affiliate program is inactive');

  const existing = await prisma.affiliateLink.findUnique({
    where: { program_id_affiliate_id: { program_id: programId, affiliate_id: affiliateId } },
  });
  if (existing) return existing;

  const code = crypto.randomBytes(4).toString('hex');
  return prisma.affiliateLink.create({
    data: withTenantId({
      program_id: programId,
      affiliate_id: affiliateId,
      code,
      url_path: `/r/${code}`,
    }),
  });
  });}

export async function getLinkByCode(code: string) {
  // Module 23 — public link resolution by code spans tenants (the code is
  // the credential; a click on any vendor's link must resolve).
  return withTenantContext(affiliatePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.affiliateLink.findUnique({
      where: { code },
      include: { program: { include: { vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } } } } },
    });
  });
}

export async function recordClick(code: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.affiliateLink.updateMany({ where: { code }, data: { click_count: { increment: 1 } } });
  });}

export async function myLinks(userId: number) {
  // Module 23 — the affiliate's OWN links under the affiliate's OWN tenant.
  return withTenantContext(affiliateUserContext(await resolveAffiliateUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.affiliateLink.findMany({
      where: { affiliate_id: userId },
      include: {
        program: { include: { vendor: { select: { id: true, vendor_profile: { select: { business_name: true, logo_url: true } } } } } },
        referrals: { orderBy: { created_at: 'desc' } },
      },
      orderBy: { created_at: 'desc' },
    });
  });
}

// ---- Attribution (called at order creation) ----

export async function attributeReferral(linkCode: string, orderId: number, referredUserId: number | null, orderAmount: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
  const prisma = dbtx;

  const link = await prisma.affiliateLink.findUnique({
    where: { code: linkCode },
    include: { program: true },
  });
  if (!link) return null;

  // Prevent self-referral
  if (link.affiliate_id === referredUserId) return null;

  const commissionAmount = Math.round(Number(link.program.commission_rate) * orderAmount) / 100;

  const referral = await prisma.affiliateReferral.create({
    data: withTenantId({
      link_id: link.id,
      referred_user_id: referredUserId,
      order_id: orderId,
      commission_rate: link.program.commission_rate,
      commission_amount: commissionAmount,
      status: 'PENDING',
    }),
  });

  await notify(link.affiliate_id, {
    type: 'AFFILIATE',
    title: 'New referral sale 🎉',
    body: `A purchase through your link earned ₦${commissionAmount.toFixed(2)} (pending approval).`,
    data: { orderId, referralId: referral.id },
  });

  return referral;
  });}

export async function myReferrals(userId: number, query: { page?: number; limit?: number; status?: string }) {
  // Module 23 — the affiliate's OWN referrals under the affiliate's OWN tenant.
  return withTenantContext(affiliateUserContext(await resolveAffiliateUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const links = await prisma.affiliateLink.findMany({
      where: { affiliate_id: userId },
      select: { id: true },
    });
    const linkIds = links.map((l) => l.id);
    if (linkIds.length === 0) return { items: [], meta: paginationMeta(page, limit, 0), totals: { pending: 0, approved: 0, paid: 0, earned: 0 } };

    const where: Record<string, unknown> = { link_id: { in: linkIds } };
    if (query.status) where.status = query.status;

    const [items, total, totals] = await Promise.all([
      prisma.affiliateReferral.findMany({
        where,
        include: { link: { include: { program: { include: { vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } } } } } } },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.affiliateReferral.count({ where }),
      prisma.affiliateReferral.aggregate({
        where: { link_id: { in: linkIds }, status: { not: 'REJECTED' } },
        _sum: { commission_amount: true },
        _count: { _all: true },
      }),
    ]);

    return {
      items,
      meta: paginationMeta(page, limit, total),
      totals: { earned: totals._sum.commission_amount ?? 0, referrals: totals._count._all },
    };
  });
}

// ---- Payouts ----

export async function requestPayout(affiliateId: number, payoutMethod: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
  const prisma = dbtx;

  const links = await prisma.affiliateLink.findMany({ where: { affiliate_id: affiliateId }, select: { id: true } });
  const linkIds = links.map((l) => l.id);
  if (linkIds.length === 0) throw createError(400, 'NO_EARNINGS', 'You have no affiliate earnings');

  const eligible = await prisma.affiliateReferral.findMany({
    where: { link_id: { in: linkIds }, status: 'APPROVED' },
  });

  const total = eligible.reduce((sum, r) => sum + Number(r.commission_amount), 0);
  const firstLink = eligible[0] ? await prisma.affiliateLink.findUnique({ where: { id: eligible[0].link_id } }) : null;
  const program = firstLink ? await prisma.affiliateProgram.findUnique({ where: { id: firstLink.program_id } }) : null;

  if (eligible.length === 0) {
    throw createError(400, 'NO_APPROVED_EARNINGS', 'You have no approved earnings to pay out yet');
  }
  if (program && total < Number(program.min_payout)) {
    throw createError(400, 'BELOW_MIN_PAYOUT', `Minimum payout is ₦${program.min_payout} (currently ₦${total.toFixed(2)})`);
  }

  const payout = await (async (tx) => {
    const created = await tx.affiliatePayout.create({
      data: withTenantId({
        affiliate_id: affiliateId,
        amount: total,
        payout_method: payoutMethod,
        reference: `AFPAY-${Date.now()}-${affiliateId}`,
        status: 'PENDING',
      }),
    });
    await tx.affiliateReferral.updateMany({
      where: { id: { in: eligible.map((r) => r.id) } },
      data: { status: 'PAID', paid_at: new Date() },
    });
    return created;
  })(dbtx);

  await notify(affiliateId, {
    type: 'AFFILIATE',
    title: 'Payout requested',
    body: `Your payout of ₦${total.toFixed(2)} is being processed (${payoutMethod}).`,
  });

  return payout;
  });}

export async function myPayouts(userId: number) {
  return prisma.affiliatePayout.findMany({
    where: { affiliate_id: userId },
    orderBy: { created_at: 'desc' },
  });
}

// ---- Admin ----

export async function adminApproveReferral(referralId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
  const prisma = dbtx;

  const referral = await prisma.affiliateReferral.findUnique({
    where: { id: referralId },
    include: { link: true },
  });
  if (!referral) throw createError(404, 'NOT_FOUND', 'Referral not found');

  // Deep Batch 2 — ONE atomic unit: conditional PENDING→APPROVED claim +
  // wallet credit + ledger row. Concurrent approvals lose at the claim —
  // the affiliate can never be double-credited.
  return (async (tx) => {
    const claim = await tx.affiliateReferral.updateMany({
      where: { id: referralId, status: 'PENDING' },
      data: { status: 'APPROVED', approved_at: new Date() },
    });
    if (claim.count === 0) {
      throw createError(409, 'REFERRAL_ALREADY_RESOLVED', `Referral is already ${referral.status} — no credit moved`);
    }

    const wallet = await tx.wallet.upsert({
      where: { user_id: referral.link.affiliate_id },
      update: {},
      create: { user_id: referral.link.affiliate_id },
    });
    const updatedWallet = await tx.wallet.update({
      where: { id: wallet.id },
      data: { balance: { increment: referral.commission_amount } },
    });
    const balanceAfter = Number(updatedWallet.balance);
    await tx.walletLedger.create({
      data: withTenantId({
        wallet_id: wallet.id,
        type: 'CREDIT',
        category: 'AFFILIATE_PAYOUT',
        amount: referral.commission_amount,
        balance_before: Math.round((balanceAfter - Number(referral.commission_amount)) * 100) / 100,
        balance_after: balanceAfter,
        reference: `AFF-${referral.id}`,
        description: 'Affiliate commission (approved referral)',
        related_entity: 'affiliate_referral',
        related_entity_id: referral.id,
        status: 'COMPLETED',
        metadata: { contra: 'platform_affiliate_liability' },
      }),
    });

    return tx.affiliateReferral.findUniqueOrThrow({ where: { id: referralId } });
  })(dbtx);
  });}

export async function adminRejectReferral(referralId: number, reason: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
  const prisma = dbtx;

  const referral = await prisma.affiliateReferral.findUnique({ where: { id: referralId } });
  if (!referral) throw createError(404, 'NOT_FOUND', 'Referral not found');
  return prisma.affiliateReferral.update({
    where: { id: referralId },
    data: { status: 'REJECTED' },
  });
  });}

export async function adminListReferrals(query: { page?: number; limit?: number; status?: string }) {
  const { page, limit, skip } = getPagination(query);
  const where = query.status ? { status: query.status as never } : {};
  const [items, total] = await Promise.all([
    prisma.affiliateReferral.findMany({
      where,
      include: {
        link: {
          include: {
            affiliate: { select: { id: true, email: true, first_name: true, last_name: true } },
            program: { include: { vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } } } },
          },
        },
      },
      orderBy: { created_at: 'desc' },
      skip,
      take: limit,
    }),
    prisma.affiliateReferral.count({ where }),
  ]);
  return { items, meta: paginationMeta(page, limit, total) };
}
