import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 28 — Unified Commerce Product Engine (Step 129 / v4.9)
// Capability registry + vendor configuration + insights layered on
// the existing unified product architecture (Session 14: ProductType
// enum with 13 types on the single products table + extension tables
// DigitalProduct/EventTicket/ServiceProduct/SubscriptionPlan/Course/
// Booking/Bundle/Membership/Stream/Installment/Community). Every type
// shares Vendor/Catalog/Categories/Orders/Wallet/Ledger/Escrow/
// Payments/Taxes/Coupons/Affiliate/AI Search/Analytics/Notifications/
// Reviews/Permissions/Audit Logs — no duplicate commerce systems.
// ============================================================

export const PRODUCT_TYPES = [
  { type: 'PHYSICAL', name: 'Physical Products', desc: 'Inventory, SKUs, variants, warehouses, shipping, returns, barcodes, batches' },
  { type: 'DIGITAL', name: 'Digital Products', desc: 'Secure file hosting, auto-delivery, download limits, license keys, watermarking' },
  { type: 'EVENT_TICKET', name: 'Event Tickets & Masterclasses', desc: 'QR/barcode tickets, seats, capacity, check-in, waitlists, transfers, 360°/3D previews' },
  { type: 'SUBSCRIPTION', name: 'Subscriptions', desc: 'Monthly/quarterly/annual plans, auto-renewal, failed-payment recovery, upgrade/downgrade/pause' },
  { type: 'SERVICE', name: 'Professional Services', desc: 'Consultations, intake forms, questionnaires, milestones, completion confirmation' },
  { type: 'COURSE', name: 'Hosted Courses & Learning', desc: 'Video/audio lessons, quizzes, assignments, progress, AI tutor, certificates' },
  { type: 'BOOKING', name: 'Appointment Bookings', desc: 'Calendar sync (Google/Outlook/Apple), availability, time slots, buffer, timezones' },
  { type: 'BUNDLE', name: 'Product Bundles', desc: 'Bundle builder, package pricing, tiers, cross/up-selling, digital+physical combos' },
  { type: 'MEMBERSHIP', name: 'Memberships', desc: 'Tiers, recurring billing, exclusive content, member-only spaces, AI moderation' },
  { type: 'STREAM', name: 'Streaming Products', desc: 'Video/audio/live streaming, replay, DRM, adaptive streaming, watermarking' },
  { type: 'INSTALLMENT', name: 'Flexible Payment Products', desc: 'Deposits, installment schedules, reminders, early payoff, auto-collection' },
  { type: 'COMMUNITY', name: 'Communities', desc: 'Paid communities, plans, private discussions, live chats, events, AI moderation' },
  { type: 'ANIMAL', name: 'Animal & Livestock', desc: 'Livestock, poultry, fish/aquaculture, goats, sheep, cattle and permitted farm animals with health docs, geo-restrictions and specialized fulfillment' },
] as const;

export const SHARED_FOUNDATION = [
  'Vendor Management', 'Product Catalog', 'Categories', 'Orders', 'Wallet',
  'Double-Entry Ledger', 'Escrow', 'Payments', 'Taxes', 'Coupons',
  'Affiliate System', 'AI Search', 'Analytics', 'Notifications',
  'Reviews', 'Permissions', 'Audit Logs',
] as const;

export const AI_COMMERCE_FEATURES = [
  'AI Product Search', 'AI Recommendations', 'AI Pricing Insights', 'AI Product Descriptions',
  'AI Translation', 'AI Customer Care Agents', 'AI Sales Agents', 'AI Marketing Agents',
  'AI Fraud Detection', 'AI Business Intelligence', 'Visual Similarity Search (image upload)',
] as const;

const SPECIALIZED: Record<string, string[]> = {
  PHYSICAL: ['Inventory & SKUs', 'Variants', 'Warehouse management', 'Shipping + courier integration', 'Shipment tracking', 'Returns & exchanges', 'Barcode & batch management', 'Inventory analytics'],
  DIGITAL: ['Secure file hosting', 'Automatic delivery', 'Download links + limits', 'License key delivery', 'Watermarking', 'Multiple downloadable files', 'Email delivery', 'Sales analytics'],
  EVENT_TICKET: ['Event registration', 'QR/barcode tickets', 'Seat management + VIP', 'Capacity limits + waitlists', 'Check-in + attendance', 'Reminders', 'Zoom/Teams/Meet integration', 'Calendar invitations', 'Ticket transfers + validation', '360°/3D venue previews'],
  SUBSCRIPTION: ['Recurring invoices', 'Auto-renewal', 'Failed payment recovery', 'Upgrade/downgrade/pause/cancel', 'Usage tracking', 'Subscription analytics'],
  SERVICE: ['Consultation booking', 'Intake forms + questionnaires', 'File uploads', 'Customer messaging', 'Manual fulfillment', 'Service milestones', 'Completion confirmation'],
  COURSE: ['Video/audio lessons', 'Quizzes + assignments', 'Chapters + lessons', 'Progress tracking + student dashboard', 'AI tutor assistance', 'Lesson locking', 'Certificates', 'Downloadable resources', 'Instructor + student analytics', 'AI learning recommendations'],
  BOOKING: ['Calendar integration (Google/Outlook/Apple)', 'Availability management', 'Time slots + buffer times', 'Bookings confirmations + reminders', 'Rescheduling + cancellations', 'Timezone handling'],
  BUNDLE: ['Bundle builder', 'Package + tiered pricing', 'Cross/up-selling', 'Discount bundles', 'Digital + physical combos', 'Premium + enterprise bundles'],
  MEMBERSHIP: ['Membership tiers', 'Recurring billing', 'Exclusive content', 'Member-only posts + discussion spaces', 'Live events', 'Community roles + moderation', 'Private groups + member directory', 'AI community moderation + engagement analytics'],
  STREAM: ['Video/audio/live streaming', 'Replay access', 'DRM where supported', 'Adaptive streaming', 'Playback tracking', 'Content protection + optional watermarking', 'Device compatibility'],
  INSTALLMENT: ['Custom deposits', 'Installment schedules', 'Payment reminders', 'Outstanding balance tracking', 'Early payoff', 'Late payment handling', 'Automatic payment collection', 'Financing analytics'],
  COMMUNITY: ['Membership plans (monthly/annual)', 'Private discussions + live chats', 'Events + exclusive content', 'AI moderation', 'Member roles', 'Community analytics + management'],
  ANIMAL: ['Species/breed/sex/age/weight attributes', 'Animal ID/tag/batch/farm IDs', 'Health/vaccination/transport permits', 'Vendor-provided vs WMPC-verified docs', 'Animal-seller eligibility workflow', 'Geo and category restrictions', 'Per-head/per-kg pricing', 'Pickup/farm collection/approved animal transport', 'Animal order handover and confirmation'],
};

export function capabilityMatrix(type: string): { type: string; shared: string[]; specialized: string[]; ai: string[]; affiliateEligible: boolean } {
  const entry = PRODUCT_TYPES.find(p => p.type === type);
  if (!entry) throw createError(400, 'INVALID_PRODUCT_TYPE', `type must be one of ${PRODUCT_TYPES.map(p => p.type).join(', ')}`);
  return {
    type,
    shared: [...SHARED_FOUNDATION],
    specialized: SPECIALIZED[type] ?? [],
    ai: [...AI_COMMERCE_FEATURES],
    affiliateEligible: affiliateEligible(type, { affiliate_enabled: true }),
  };
}

export function affiliateEligible(type: string, config: { affiliate_enabled: boolean; commission_pct?: number; fixed_commission?: number | null }): boolean {
  const base = type !== 'INSTALLMENT' && type !== 'COMMUNITY'; // flexible-payment + community are not affiliate-eligible by default
  if (!base) return false;
  return config.affiliate_enabled && (config.commission_pct ?? 0) > 0 && (config.fixed_commission == null || config.fixed_commission > 0);
}

export function commerceTypeValid(type: string): boolean {
  return PRODUCT_TYPES.some(p => p.type === type);
}

export function productTypeDistribution(counts: Array<{ product_type: string; count: number }>): Array<{ product_type: string; count: number; pct: number }> {
  const total = counts.reduce((a, c) => a + c.count, 0);
  return counts.map(c => ({ product_type: c.product_type, count: c.count, pct: total ? Math.round((c.count / total) * 1000) / 10 : 0 })).sort((a, b) => b.count - a.count);
}

export function sharedFoundationCoverage(present: string[]): { covered: string[]; missing: string[]; pct: number } {
  const missing = SHARED_FOUNDATION.filter(s => !present.includes(s));
  return { covered: SHARED_FOUNDATION.filter(s => present.includes(s)), missing, pct: Math.round(((SHARED_FOUNDATION.length - missing.length) / SHARED_FOUNDATION.length) * 100) };
}

export function gmvShare(rows: Array<{ product_type: string; gmv: number }>): Array<{ product_type: string; gmv: number; pct: number }> {
  const total = rows.reduce((a, r) => a + Number(r.gmv), 0);
  return rows.map(r => ({ product_type: r.product_type, gmv: Number(r.gmv), pct: total ? Math.round((Number(r.gmv) / total) * 1000) / 10 : 0 })).sort((a, b) => b.gmv - a.gmv);
}

// ---- Prisma wrappers ----

export async function seedCapabilities() {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('unifiedCommerceEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  const seeded: Array<{ product_type: string; display_name: string }> = [];
  for (const p of PRODUCT_TYPES) {
    const existing = await prisma.productTypeCapability.findUnique({ where: { product_type: p.type } });
    if (existing) continue;
    await prisma.productTypeCapability.create({
    data: withTenantId({
        product_type: p.type, display_name: p.name, description: p.desc,
        shared_capabilities: [...SHARED_FOUNDATION] as Prisma.InputJsonValue,
        specialized_features: (SPECIALIZED[p.type] ?? []) as Prisma.InputJsonValue,
        ai_features: [...AI_COMMERCE_FEATURES] as Prisma.InputJsonValue,
        affiliate_eligible: p.type !== 'INSTALLMENT' && p.type !== 'COMMUNITY',
      }),
    });
    seeded.push({ product_type: p.type, display_name: p.name });
  }
  return { seeded: seeded.length, total: PRODUCT_TYPES.length };
  });}

export async function listCapabilities() {
  const { resolveAdminReadContext } = await import('./admin.service.js');
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.productTypeCapability.findMany({ where: { is_active: true }, orderBy: { product_type: 'asc' } }),
  );
}

export async function upsertVendorConfig(input: { vendorId: number; productType: string; isEnabled?: boolean; affiliateEnabled?: boolean; commissionPct?: number; fixedCommission?: number | null }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('unifiedCommerceEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!commerceTypeValid(input.productType)) throw createError(400, 'INVALID_PRODUCT_TYPE', 'unknown product type');
  const existing = await prisma.vendorCommerceConfig.findUnique({ where: { vendor_id_product_type: { vendor_id: input.vendorId, product_type: input.productType } } });
  if (existing) return prisma.vendorCommerceConfig.update({
    where: { id: existing.id },
    data: { is_enabled: input.isEnabled ?? existing.is_enabled, affiliate_enabled: input.affiliateEnabled ?? existing.affiliate_enabled, affiliate_commission_pct: input.commissionPct ?? existing.affiliate_commission_pct, ...(input.fixedCommission != null ? { affiliate_fixed_commission: input.fixedCommission } : {}) },
  });
  return prisma.vendorCommerceConfig.create({
    data: withTenantId({ vendor_id: input.vendorId, product_type: input.productType, is_enabled: input.isEnabled ?? true, affiliate_enabled: input.affiliateEnabled ?? false, affiliate_commission_pct: input.commissionPct ?? 5, ...(input.fixedCommission != null ? { affiliate_fixed_commission: input.fixedCommission } : {}) }),
  });
  });}

export async function listVendorConfigs(vendorId?: number) {
  const { resolveAdminReadContext, resolveUserReadContext } = await import('./admin.service.js');
  const ctx = vendorId ? await resolveUserReadContext(vendorId) : resolveAdminReadContext();
  return withTenantContext(ctx, (tx) =>
    tx.vendorCommerceConfig.findMany({ where: vendorId ? { vendor_id: vendorId } : {}, orderBy: [{ vendor_id: 'asc' }, { product_type: 'asc' }], take: 200 }),
  );
}

export async function recordInsight(input: { period: string; productType: string; productCount?: number; orders?: number; gmv?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('unifiedCommerceEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.commerceEngineInsight.findUnique({ where: { period_product_type: { period: input.period, product_type: input.productType } } });
  if (existing) return prisma.commerceEngineInsight.update({ where: { id: existing.id }, data: { product_count: input.productCount ?? existing.product_count, orders: input.orders ?? existing.orders, gmv: input.gmv ?? existing.gmv } });
  return prisma.commerceEngineInsight.create({ data: withTenantId({ period: input.period, product_type: input.productType, product_count: input.productCount ?? 0, orders: input.orders ?? 0, gmv: input.gmv ?? 0 }) });
  });}

export async function listInsights(period?: string) {
  const { resolveAdminReadContext } = await import('./admin.service.js');
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.commerceEngineInsight.findMany({ where: period ? { period } : {}, orderBy: [{ period: 'desc' }, { product_type: 'asc' }], take: 200 }),
  );
}
