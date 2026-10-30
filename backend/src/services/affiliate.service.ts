import { PrismaClient, ProductType, ProductStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import crypto from 'crypto';
import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';
import { notify } from './notification.service.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { appendWalletInvalidation } from './wallet.service.js';

function auditSnapshot<T>(value: T): T {
  return JSON.parse(JSON.stringify(value, (_key, item) => typeof item === 'bigint' ? item.toString() : item)) as T;
}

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
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

export async function getOrCreateProgram(vendorId: number, input?: { commissionRate?: number; minPayout?: number; description?: string }) {
  const { assertFeatureEnabled } = await import('./platformFeatureControl.service.js');
  await assertFeatureEnabled('affiliates.vendor_controls');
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

  if (input?.commissionRate !== undefined) {
    const policy = await currentAffiliatePolicy(prisma);
    validateAffiliateRate(input.commissionRate, 'PERCENTAGE', policy);
  }
  const existing = await prisma.affiliateProgram.findUnique({ where: { vendor_id: vendorId } });
  if (existing) {
    if (input?.commissionRate !== undefined || input?.minPayout !== undefined || input?.description !== undefined) {
      const updated = await prisma.affiliateProgram.update({
        where: { id: existing.id },
        data: {
          ...(input.commissionRate !== undefined ? { commission_rate: input.commissionRate } : {}),
          ...(input.minPayout !== undefined ? { min_payout: input.minPayout } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
        },
      });
      await prisma.auditLog.create({ data: withTenantId({ user_id: vendorId, role: 'VENDOR', action_type: 'affiliate_program_updated', entity_type: 'affiliate_program', entity_id: existing.id, metadata: auditSnapshot({ before: existing, after: updated }) }) });
      return updated;
    }
    return existing;
  }

  if (!input?.commissionRate) {
    throw createError(400, 'COMMISSION_RATE_REQUIRED', 'Commission rate (%) is required to create a program');
  }

  const created = await prisma.affiliateProgram.create({
    data: withTenantId({
      vendor_id: vendorId,
      commission_rate: input.commissionRate,
      min_payout: input.minPayout ?? 1000,
      description: input.description,
    }),
  });
  await prisma.auditLog.create({ data: withTenantId({ user_id: vendorId, role: 'VENDOR', action_type: 'affiliate_program_created', entity_type: 'affiliate_program', entity_id: created.id, metadata: { after: created } }) });
  return created;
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
  const { assertFeatureEnabled } = await import('./platformFeatureControl.service.js');
  await assertFeatureEnabled('affiliates.program');
  // Module 23 — public cross-tenant program listing (affiliate marketplace).
  return withTenantContext(affiliatePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where = { is_active: true, vendor: { is: { products: { some: { status: ProductStatus.ACTIVE, affiliate_enabled: true, affiliate_approved: true, product_type: { notIn: [ProductType.INSTALLMENT, ProductType.COMMUNITY] } } } } } };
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

export async function generateLink(programId: number, affiliateId: number, productId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  const { assertFeatureEnabled } = await import('./platformFeatureControl.service.js');
  await assertFeatureEnabled('affiliates.tracking');
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
  const prisma = dbtx;

  const program = await prisma.affiliateProgram.findUnique({ where: { id: programId } });
  if (!program) throw createError(404, 'NOT_FOUND', 'Affiliate program not found');
  const affiliate = await prisma.user.findUnique({ where: { id: affiliateId }, select: { affiliate_status: true } });
  if (!affiliate || affiliate.affiliate_status !== 'ACTIVE') throw createError(403, 'AFFILIATE_SUSPENDED', 'This account cannot create affiliate links');
  if (!program.is_active) throw createError(400, 'PROGRAM_INACTIVE', 'This affiliate program is inactive');
  if (productId) {
    const product = await prisma.product.findFirst({ where: { id: productId, vendor_id: program.vendor_id, status: ProductStatus.ACTIVE, affiliate_enabled: true, affiliate_approved: true, product_type: { notIn: [ProductType.INSTALLMENT, ProductType.COMMUNITY] } } });
    if (!product) throw createError(404, 'AFFILIATE_PRODUCT_UNAVAILABLE', 'This product is not currently available for affiliate promotion');
    const policy = await currentAffiliatePolicy(prisma);
    try {
      resolveAffiliateCommissionRule({ productRate: product.affiliate_commission_rate == null ? null : Number(product.affiliate_commission_rate), productMethod: product.affiliate_calculation_method, vendorRate: Number(program.commission_rate), vendorMethod: program.calculation_method, policy });
    } catch {
      throw createError(404, 'AFFILIATE_PRODUCT_UNAVAILABLE', 'This product commission does not comply with current platform policy');
    }
  }

  const existing = await prisma.affiliateLink.findFirst({
    where: { program_id: programId, affiliate_id: affiliateId, product_id: productId ?? null },
  });
  if (existing) return existing;

  const code = crypto.randomBytes(12).toString('hex');
  try {
    return await prisma.affiliateLink.create({
      data: withTenantId({
        program_id: programId,
        affiliate_id: affiliateId,
        code,
        url_path: productId ? `/products/${productId}?ref=${code}` : `/r/${code}`,
        product_id: productId ?? null,
      }),
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      const raced = await prisma.affiliateLink.findFirst({ where: { program_id: programId, affiliate_id: affiliateId, product_id: productId ?? null } });
      if (raced) return raced;
    }
    throw error;
  }
  });}

export async function getLinkByCode(code: string) {
  const { assertFeatureEnabled } = await import('./platformFeatureControl.service.js');
  await assertFeatureEnabled('affiliates.tracking');
  // Module 23 — public link resolution by code spans tenants (the code is
  // the credential; a click on any vendor's link must resolve).
  return withTenantContext(affiliatePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const link = await prisma.affiliateLink.findUnique({
      where: { code },
      include: {
        program: { include: { vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } } } },
        affiliate: { select: { affiliate_status: true } },
      },
    });
    if (!link || !link.program.is_active || link.affiliate.affiliate_status !== 'ACTIVE') return null;
    const product = link.product_id ? await prisma.product.findUnique({ where: { id: link.product_id } }) : null;
    if (link.product_id && (!product || product.status !== ProductStatus.ACTIVE || new Set<ProductType>([ProductType.INSTALLMENT, ProductType.COMMUNITY]).has(product.product_type) || !product.affiliate_enabled || !product.affiliate_approved)) return null;
    return { ...link, product };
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
  const { assertFeatureEnabled } = await import('./platformFeatureControl.service.js');
  await assertFeatureEnabled('affiliates.payout');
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
  return withTenantContext(affiliateUserContext(await resolveAffiliateUserTenant(userId)), (tx) =>
    tx.affiliatePayout.findMany({
      where: { affiliate_id: userId },
      orderBy: { created_at: 'desc' },
    }),
  );
}

// ---- Admin ----

export async function adminApproveReferral(referralId: number, actorId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
  const prisma = dbtx;

  const referral = await prisma.affiliateReferral.findUnique({
    where: { id: referralId },
    include: { link: true },
  });
  if (!referral) throw createError(404, 'NOT_FOUND', 'Referral not found');
  if (referral.order_id) {
    const order = await prisma.order.findUnique({ where: { id: referral.order_id }, select: { status: true } });
    if (!order || !['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'].includes(order.status)) {
      throw createError(409, 'ORDER_NOT_QUALIFIED', 'Affiliate commission cannot be approved until the order is paid and not cancelled or refunded');
    }
  }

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
    await appendWalletInvalidation(tx, wallet.id);
    await tx.auditLog.create({ data: withTenantId({ user_id: actorId, role: 'ADMIN', action_type: 'affiliate_commission_approved', entity_type: 'affiliate_referral', entity_id: referralId, metadata: auditSnapshot({ status: 'APPROVED', orderId: referral.order_id, productId: referral.product_id, commissionAmount: referral.commission_amount, commissionRate: referral.commission_rate, calculationMethod: referral.calculation_method }) }) });

    return tx.affiliateReferral.findUniqueOrThrow({ where: { id: referralId } });
  })(dbtx);
  });}

export async function adminRejectReferral(referralId: number, reason: string, actorId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
  const prisma = dbtx;

  const referral = await prisma.affiliateReferral.findUnique({ where: { id: referralId } });
  if (!referral) throw createError(404, 'NOT_FOUND', 'Referral not found');
  if (referral.status !== 'PENDING') throw createError(409, 'REFERRAL_ALREADY_RESOLVED', `Referral is already ${referral.status}`);
  const rejected = await prisma.affiliateReferral.updateMany({ where: { id: referralId, status: 'PENDING' }, data: { status: 'REJECTED' } });
  if (!rejected.count) throw createError(409, 'REFERRAL_ALREADY_RESOLVED', 'Referral changed concurrently');
  await prisma.auditLog.create({ data: withTenantId({ user_id: actorId, role: 'ADMIN', action_type: 'affiliate_commission_rejected', entity_type: 'affiliate_referral', entity_id: referralId, metadata: auditSnapshot({ reason, orderId: referral.order_id, productId: referral.product_id, commissionAmount: referral.commission_amount }) }) });
  return prisma.affiliateReferral.findUniqueOrThrow({ where: { id: referralId } });
  });}

export async function adminListReferrals(query: { page?: number; limit?: number; status?: string }) {
  const { page, limit, skip } = getPagination(query);
  const where = query.status ? { status: query.status as never } : {};
  const [items, total] = await withTenantContext(affiliatePlatformContext(), (tx) =>
    Promise.all([
      tx.affiliateReferral.findMany({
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
      tx.affiliateReferral.count({ where }),
    ]),
  );
  return { items, meta: paginationMeta(page, limit, total) };
}

// ---- Vendor-managed program controls ----
const AFFILIATE_RATE_MIN = 0.01;
const AFFILIATE_RATE_MAX = 50;
const AFFILIATE_METHODS = ['PERCENTAGE', 'FIXED_PER_UNIT'] as const;

export type AffiliateMethod = typeof AFFILIATE_METHODS[number];
export function eligibleAffiliateProductBase(lineTotal: number, orderSubtotal: number, discounts: number): number {
  if (![lineTotal, orderSubtotal, discounts].every(Number.isFinite) || lineTotal < 0 || orderSubtotal < 0 || discounts < 0) {
    throw createError(400, 'INVALID_COMMISSION_BASE', 'Eligible sale base must be finite and non-negative');
  }
  const eligibleSubtotal = Math.max(0, orderSubtotal - discounts);
  const ratio = orderSubtotal > 0 ? Math.min(1, eligibleSubtotal / orderSubtotal) : 0;
  return Math.round(lineTotal * ratio * 100) / 100;
}

export function calculateAffiliateCommission(base: number, quantity: number, rate: number, method: AffiliateMethod): number {
  if (![base, quantity, rate].every(Number.isFinite) || base < 0 || quantity < 0 || rate < 0 || Math.round(rate * 100) !== rate * 100) {
    throw createError(400, 'INVALID_COMMISSION', 'Commission inputs must be finite and non-negative');
  }
  const rateCents = Math.round(rate * 100);
  const amountCents = method === 'FIXED_PER_UNIT'
    ? rateCents * quantity
    : Math.round(Math.round(base * 100) * rateCents / 10000);
  return amountCents / 100;
}

async function currentAffiliatePolicy(db: any) {
  const setting = await db.platformSetting.findUnique({ where: { key: 'affiliate_commission_policy' } });
  const raw = setting?.value as { minRate?: unknown; maxRate?: unknown; defaultRate?: unknown; methods?: unknown } | null;
  const minRate = Number(raw?.minRate ?? AFFILIATE_RATE_MIN);
  const maxRate = Number(raw?.maxRate ?? AFFILIATE_RATE_MAX);
  const defaultRate = Number(raw?.defaultRate ?? 5);
  const methods = Array.isArray(raw?.methods) ? raw.methods.filter((m): m is AffiliateMethod => AFFILIATE_METHODS.includes(m as AffiliateMethod)) : [...AFFILIATE_METHODS];
  return { minRate, maxRate, defaultRate, methods };
}

export function validateAffiliateRate(rate: number, method: string, policy: { minRate: number; maxRate: number; defaultRate: number; methods: string[] }) {
  if (!Number.isFinite(rate) || Math.round(rate * 100) !== rate * 100 || rate < policy.minRate || rate > policy.maxRate) {
    throw createError(400, 'COMMISSION_RATE_OUT_OF_POLICY', `Commission must be a valid two-decimal amount between ${policy.minRate} and ${policy.maxRate}`);
  }
  if (!policy.methods.includes(method as AffiliateMethod)) throw createError(400, 'COMMISSION_METHOD_NOT_ALLOWED', 'This commission calculation method is not enabled');
}

export function resolveAffiliateCommissionRule(input: {
  productRate?: number | null;
  productMethod?: string | null;
  vendorRate?: number | null;
  vendorMethod?: string | null;
  policy: { minRate: number; maxRate: number; defaultRate: number; methods: string[] };
}) {
  const rate = input.productRate ?? input.vendorRate ?? input.policy.defaultRate;
  const method = (input.productMethod ?? input.vendorMethod ?? 'PERCENTAGE') as AffiliateMethod;
  validateAffiliateRate(rate, method, input.policy);
  return { rate, method, source: input.productRate != null ? 'PRODUCT' as const : input.vendorRate != null ? 'VENDOR' as const : 'PLATFORM' as const };
}

export async function getVendorAffiliateSettings(vendorId: number) {
  const { assertFeatureEnabled } = await import('./platformFeatureControl.service.js');
  await assertFeatureEnabled('affiliates.vendor_controls');
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    const vendor = await withFreshTenantContext(authIdentityContext(), (identityTx) =>
      identityTx.user.findFirst({ where: { id: vendorId, role: { name: 'VENDOR' } }, select: { id: true, tenant_id: true } }),
    );
    if (!vendor) throw createError(403, 'NOT_VENDOR', 'Only vendors can manage affiliate settings');
    const [program, products, referrals, policy] = await Promise.all([
      dbtx.affiliateProgram.findUnique({ where: { vendor_id: vendorId } }),
      dbtx.product.findMany({ where: { vendor_id: vendorId }, select: { id: true, name: true, price: true, currency: true, status: true, images: true, affiliate_enabled: true, affiliate_approved: true, affiliate_commission_rate: true, affiliate_calculation_method: true, affiliate_terms: true, product_type: true }, orderBy: { created_at: 'desc' }, take: 500 }),
      dbtx.affiliateReferral.findMany({ where: { vendor_id: vendorId }, select: { status: true, commission_amount: true, order_id: true } }),
      currentAffiliatePolicy(dbtx as typeof prisma),
    ]);
    const totals = referrals.reduce((acc, ref) => {
      const key = ref.status.toLowerCase();
      acc[key] = (acc[key] ?? 0) + Number(ref.commission_amount);
      acc[`${key}Count`] = (acc[`${key}Count`] ?? 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    totals.sales = new Set(referrals.map(ref => ref.order_id).filter((id): id is number => id !== null)).size;
    return { program, products, policy, totals };
  });
}

export async function saveVendorAffiliateSettings(vendorId: number, input: {
  enabled?: boolean; commissionRate?: number; calculationMethod?: AffiliateMethod; description?: string;
  products?: Array<{ productId: number; enabled: boolean; commissionRate?: number | null; calculationMethod?: AffiliateMethod | null; terms?: string | null }>;
}) {
  const { assertFeatureEnabled } = await import('./platformFeatureControl.service.js');
  await assertFeatureEnabled('affiliates.vendor_controls');
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    const vendor = await withFreshTenantContext(authIdentityContext(), (identityTx) =>
      identityTx.user.findFirst({ where: { id: vendorId, role: { name: 'VENDOR' } }, select: { id: true, tenant_id: true } }),
    );
    if (!vendor) throw createError(403, 'NOT_VENDOR', 'Only vendors can manage affiliate settings');
    const policy = await currentAffiliatePolicy(dbtx as typeof prisma);
    const method = input.calculationMethod ?? 'PERCENTAGE';
    if (input.commissionRate !== undefined) validateAffiliateRate(input.commissionRate, method, policy);
    const requestedProductIds = (input.products ?? []).map((p) => p.productId);
    const productIds = [...new Set(requestedProductIds)];
    if (productIds.length !== requestedProductIds.length) throw createError(400, 'DUPLICATE_PRODUCT_SETTINGS', 'Each product may only appear once per affiliate settings update');
    const ownedProducts = productIds.length ? await dbtx.product.findMany({ where: { id: { in: productIds }, vendor_id: vendorId }, select: { id: true, product_type: true, affiliate_enabled: true, affiliate_commission_rate: true, affiliate_calculation_method: true, affiliate_terms: true } }) : [];
    if (ownedProducts.length !== productIds.length) throw createError(404, 'PRODUCT_NOT_FOUND', 'One or more products do not belong to this vendor');

    for (const setting of input.products ?? []) {
      const product = ownedProducts.find(item => item.id === setting.productId);
      if (setting.enabled && ['INSTALLMENT', 'COMMUNITY'].includes(product?.product_type ?? '')) throw createError(400, 'PRODUCT_NOT_AFFILIATE_ELIGIBLE', 'This product type is excluded from affiliate promotion');
      if (setting.commissionRate !== undefined && setting.commissionRate !== null) {
        validateAffiliateRate(setting.commissionRate, setting.calculationMethod ?? method, policy);
      }
      if (setting.terms && setting.terms.length > 2000) throw createError(400, 'INVALID_TERMS', 'Product affiliate terms may not exceed 2000 characters');
    }

    const existing = await dbtx.affiliateProgram.findUnique({ where: { vendor_id: vendorId } });
    const before = { program: existing, products: ownedProducts };
    const program = existing
      ? await dbtx.affiliateProgram.update({ where: { id: existing.id }, data: {
          ...(input.enabled !== undefined ? { is_active: input.enabled } : {}),
          ...(input.commissionRate !== undefined ? { commission_rate: input.commissionRate } : {}),
          ...(input.calculationMethod !== undefined ? { calculation_method: input.calculationMethod } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
        } })
      : await dbtx.affiliateProgram.create({ data: withTenantId({
          vendor_id: vendorId, commission_rate: input.commissionRate ?? policy.defaultRate,
          calculation_method: method, is_active: input.enabled ?? true,
          description: input.description,
        }) });

    for (const item of input.products ?? []) {
      await dbtx.product.update({ where: { id: item.productId }, data: {
        affiliate_enabled: item.enabled,
        ...(item.commissionRate !== undefined ? { affiliate_commission_rate: item.commissionRate } : {}),
        ...(item.calculationMethod !== undefined ? { affiliate_calculation_method: item.calculationMethod } : {}),
        ...(item.terms !== undefined ? { affiliate_terms: item.terms } : {}),
      } });
    }
    await dbtx.auditLog.create({ data: withTenantId({
      user_id: vendorId, role: 'VENDOR', action_type: 'affiliate_settings_updated',
      entity_type: 'affiliate_program', entity_id: program.id,
      metadata: auditSnapshot({ before, after: { program, products: input.products ?? [] } }),
    }) });
    return program;
  });
}

export async function listEligibleAffiliateProducts(query: { search?: string } = {}) {
  const { assertFeatureEnabled } = await import('./platformFeatureControl.service.js');
  await assertFeatureEnabled('affiliates.program');
  await assertFeatureEnabled('affiliates.product_eligibility');
  await assertFeatureEnabled('affiliates.commission_calculation');
  return withTenantContext(affiliatePlatformContext(), async (dbtx) => {
    const policy = await currentAffiliatePolicy(dbtx as typeof prisma);
    const products = await dbtx.product.findMany({
      where: {
        status: ProductStatus.ACTIVE, affiliate_enabled: true, affiliate_approved: true, product_type: { notIn: [ProductType.INSTALLMENT, ProductType.COMMUNITY] },
        vendor: { affiliate_programs: { some: { is_active: true } } },
        ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
      },
      include: { vendor: { select: { id: true, vendor_profile: { select: { business_name: true, logo_url: true } }, affiliate_programs: { where: { is_active: true }, select: { id: true, commission_rate: true, calculation_method: true, description: true } } } } },
      orderBy: { updated_at: 'desc' }, take: 500,
    });
    return products.filter(product => {
      const program = product.vendor.affiliate_programs[0];
      if (!program) return false;
      try {
        resolveAffiliateCommissionRule({ productRate: product.affiliate_commission_rate == null ? null : Number(product.affiliate_commission_rate), productMethod: product.affiliate_calculation_method, vendorRate: Number(program.commission_rate), vendorMethod: program.calculation_method, policy });
        return true;
      } catch { return false; }
    });
  });
}

export async function setAffiliateProductApproval(productId: number, approved: boolean, actorId: number) {
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    const product = await dbtx.product.findUnique({ where: { id: productId }, select: { id: true, vendor_id: true, affiliate_approved: true } });
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    const updated = await dbtx.product.update({ where: { id: productId }, data: { affiliate_approved: approved } });
    await dbtx.auditLog.create({ data: withTenantId({ user_id: actorId, role: 'SUPER_ADMIN', action_type: approved ? 'affiliate_product_approved' : 'affiliate_product_rejected', entity_type: 'product', entity_id: productId, metadata: { before: product.affiliate_approved, after: approved, vendorId: product.vendor_id } }) });
    return updated;
  });
}

export async function setAffiliatePolicy(input: { minRate: number; maxRate: number; defaultRate: number; methods: AffiliateMethod[] }, actorId: number) {
  if (![input.minRate, input.maxRate, input.defaultRate].every(rate => Number.isFinite(rate) && Math.round(rate * 100) === rate * 100) || input.minRate < 0 || input.maxRate < input.minRate || input.maxRate > 100 || input.defaultRate < input.minRate || input.defaultRate > input.maxRate || !input.methods.length) {
    throw createError(400, 'INVALID_AFFILIATE_POLICY', 'Invalid affiliate commission policy');
  }
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    const before = await dbtx.platformSetting.findUnique({ where: { key: 'affiliate_commission_policy' } });
    const setting = await dbtx.platformSetting.upsert({ where: { key: 'affiliate_commission_policy' }, update: { value: input, updated_by: actorId, category: 'affiliates' }, create: { key: 'affiliate_commission_policy', value: input, updated_by: actorId, category: 'affiliates' } });
    await dbtx.auditLog.create({ data: withTenantId({ user_id: actorId, role: 'SUPER_ADMIN', action_type: 'affiliate_policy_updated', entity_type: 'platform_setting', entity_id: setting.id, metadata: { before: before?.value ?? null, after: input } }) });
    return setting;
  });
}

/** Snapshot one attributed eligible order line into the existing referral ledger. */
export async function attributeOrderReferral(orderId: number, code: string, referredUserId: number) {
  const { featureEnabled } = await import('./platformFeatureControl.service.js');
  if (!(await featureEnabled('affiliates.tracking')) || !(await featureEnabled('affiliates.commission_calculation'))) return [];
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    const order = await dbtx.order.findUnique({ where: { id: orderId }, include: { items: { include: { product: true } } } });
    const link = await dbtx.affiliateLink.findUnique({ where: { code }, include: { program: true, affiliate: { select: { affiliate_status: true } } } });
    if (!order || !link || link.affiliate.affiliate_status !== 'ACTIVE' || !link.program.is_active || link.program.vendor_id !== order.vendor_id || link.affiliate_id === referredUserId) return [];
    if (link.product_id && !order.items.some((item) => item.product_id === link.product_id)) return [];
    const policy = await currentAffiliatePolicy(dbtx as typeof prisma);
    const entries = [];
    const totalDiscount = Number(order.discount_amount) + Number(order.promotion_discount);
    for (const item of order.items) {
      const product = item.product;
      if ((link.product_id && product.id !== link.product_id) || product.vendor_id !== order.vendor_id || product.status !== 'ACTIVE' || ['INSTALLMENT', 'COMMUNITY'].includes(product.product_type) || !product.affiliate_enabled || !product.affiliate_approved) continue;
      let rule: ReturnType<typeof resolveAffiliateCommissionRule>;
      try {
        rule = resolveAffiliateCommissionRule({ productRate: product.affiliate_commission_rate == null ? null : Number(product.affiliate_commission_rate), productMethod: product.affiliate_calculation_method, vendorRate: Number(link.program.commission_rate), vendorMethod: link.program.calculation_method, policy });
      } catch { continue; }
      const base = eligibleAffiliateProductBase(Number(item.total_price), Number(order.subtotal), totalDiscount);
      if (base <= 0) continue;
      const amount = calculateAffiliateCommission(base, item.quantity, rule.rate, rule.method);
      if (amount <= 0) continue;
      try {
        const entry = await dbtx.affiliateReferral.create({ data: withTenantId({
          link_id: link.id, referred_user_id: referredUserId, order_id: order.id,
          product_id: product.id, vendor_id: product.vendor_id,
          commission_rate: rule.rate, commission_amount: amount, calculation_method: rule.method,
          eligible_base: base, currency: order.currency, status: 'PENDING',
        }) });
        entries.push(entry);
      } catch (error) {
        if ((error as { code?: string }).code !== 'P2002') throw error;
      }
    }
    return entries;
  });
}

export async function getAffiliateAdminSettings() {
  return withTenantContext(affiliatePlatformContext(), async (dbtx) => {
    const [policy, products, programs, affiliates] = await Promise.all([
      dbtx.platformSetting.findUnique({ where: { key: 'affiliate_commission_policy' } }),
      dbtx.product.findMany({ where: { affiliate_enabled: true }, select: { id: true, name: true, price: true, currency: true, status: true, images: true, affiliate_approved: true, affiliate_commission_rate: true, vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } } }, orderBy: { updated_at: 'desc' }, take: 200 }),
      dbtx.affiliateProgram.findMany({ select: { id: true, vendor_id: true, is_active: true, commission_rate: true, calculation_method: true, vendor: { select: { vendor_profile: { select: { business_name: true } } } } }, orderBy: { updated_at: 'desc' }, take: 200 }),
      dbtx.affiliateLink.findMany({ distinct: ['affiliate_id'], select: { affiliate_id: true, affiliate: { select: { id: true, first_name: true, last_name: true, email: true, affiliate_status: true } } }, take: 200 }),
    ]);
    const fallback = { minRate: AFFILIATE_RATE_MIN, maxRate: AFFILIATE_RATE_MAX, defaultRate: 5, methods: [...AFFILIATE_METHODS] };
    return { policy: policy?.value ?? fallback, products, programs, affiliates: affiliates.map(row => row.affiliate) };
  });
}


export async function setAffiliateAccountStatus(affiliateId: number, status: 'ACTIVE' | 'SUSPENDED', actorId: number) {
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    const affiliate = await dbtx.user.findUnique({ where: { id: affiliateId }, select: { id: true, first_name: true, last_name: true, affiliate_status: true } });
    if (!affiliate) throw createError(404, 'AFFILIATE_NOT_FOUND', 'Affiliate account not found');
    const hasLinks = await dbtx.affiliateLink.findFirst({ where: { affiliate_id: affiliateId }, select: { id: true } });
    if (!hasLinks) throw createError(404, 'AFFILIATE_NOT_FOUND', 'No affiliate activity found for this account');
    const updated = await dbtx.user.update({ where: { id: affiliateId }, data: { affiliate_status: status }, select: { id: true, first_name: true, last_name: true, affiliate_status: true } });
    await dbtx.auditLog.create({ data: withTenantId({ user_id: actorId, role: 'SUPER_ADMIN', action_type: status === 'SUSPENDED' ? 'affiliate_account_suspended' : 'affiliate_account_reactivated', entity_type: 'affiliate_account', entity_id: affiliateId, metadata: { before: affiliate.affiliate_status, after: status } }) });
    return updated;
  });
}
