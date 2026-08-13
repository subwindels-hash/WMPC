/**
 * WMPC Marketplace RFQ (Request for Quotation) — sourcing module.
 *
 * Buyers post sourcing requests ("Need Something Custom?" on the B2B
 * homepage); WMPC matches the request to relevant vendors (reusing the
 * existing cross-tenant product search), vendors submit quotes, and the
 * buyer accepts one. Quote acceptance is a STATE CHANGE only — order
 * creation still goes through the authoritative WMPC checkout flow.
 *
 * Reuses: search.service (vendor matching), notification.service (alerts),
 * adminAudit.service (audit trail). No parallel commerce or finance.
 *
 * Tenant posture (module doctrine):
 *  - user-owned writes run under the user's OWN tenant
 *    (marketplaceRfqUserContext, record-derived);
 *  - vendor matching reads run through the existing cross-tenant
 *    search platform context (the catalog is a mall).
 */
import { prisma, withTenantId, withTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';

// ---------------------------------------------------------------------------
// Contexts (module 12 doctrine — record-derived user tenant)
// ---------------------------------------------------------------------------

export function marketplaceRfqUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: null,
    tenantRole: null,
    serviceIdentity: 'marketplaceRfq.service',
    requestId: undefined,
  };
}

export async function resolveMarketplaceRfqUserTenant(userId: number): Promise<number | null> {
  return withTenantContext(authIdentityContext(), async (dbtx) => {
    const user = await dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } });
    return user?.tenant_id ?? null;
  });
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CreateRfqInput {
  productName: string;
  description?: string;
  quantity?: string;
  targetPrice?: string;
  location?: string;
  specs?: string;
  deadline?: string;
}

export interface SubmitQuoteInput {
  unitPrice?: number;
  totalPrice?: number;
  moq?: number;
  leadTime?: string;
  notes?: string;
}

/** Max vendors matched per request (kept small: curated matches, not spam). */
export const RFQ_MAX_MATCHED_VENDORS = 5;

/**
 * Match vendors for a request by tokenizing the product name/description and
 * searching the authoritative catalog for relevant products. Returns the
 * distinct vendor ids of the most relevant ACTIVE listings. Falls back to the
 * top-selling vendors when no keyword match exists.
 */
export async function matchRfqVendors(input: CreateRfqInput): Promise<number[]> {
  const { searchProducts } = await import('./search.service.js');
  const tokens = `${input.productName} ${input.description ?? ''} ${input.specs ?? ''}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 2);
  const query = tokens.slice(0, 6).join(' ');

  const result = await searchProducts({ q: query, limit: 24, sort: 'popular' } as never);
  const ranked = new Map<number, number>();
  for (const product of result.items as Array<{ vendor_id: number; sales_count: number }>) {
    if (!product.vendor_id) continue;
    ranked.set(product.vendor_id, (ranked.get(product.vendor_id) ?? 0) + 1 + Number(product.sales_count || 0) / 1000);
  }
  const vendors = [...ranked.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([vendorId]) => vendorId)
    .slice(0, RFQ_MAX_MATCHED_VENDORS);
  if (vendors.length) return vendors;

  // Fallback: most active sellers on the platform.
  const fallback = await searchProducts({ limit: 24, sort: 'best-selling' } as never);
  const distinct: number[] = [];
  for (const product of fallback.items as Array<{ vendor_id: number }>) {
    if (product.vendor_id && !distinct.includes(product.vendor_id)) distinct.push(product.vendor_id);
    if (distinct.length >= RFQ_MAX_MATCHED_VENDORS) break;
  }
  return distinct;
}

function toRfqDto(row: any): Record<string, unknown> {
  return {
    rfqId: row.id,
    productName: row.product_name,
    description: row.description,
    quantity: row.quantity,
    targetPrice: row.target_price,
    location: row.location,
    specs: row.specs,
    deadline: row.deadline,
    status: row.status,
    matchedVendors: row.matched_vendors ?? [],
    quoteCount: row.quotes?.length ?? 0,
    createdAt: row.created_at,
  };
}

function toQuoteDto(row: any): Record<string, unknown> {
  return {
    quoteId: row.id,
    rfqId: row.rfq_id,
    vendorId: row.vendor_id,
    vendorName: row.vendor?.vendor_profile?.business_name ?? row.vendor?.first_name ?? `Vendor #${row.vendor_id}`,
    unitPrice: row.unit_price != null ? Number(row.unit_price) : null,
    totalPrice: row.total_price != null ? Number(row.total_price) : null,
    moq: row.moq,
    leadTime: row.lead_time,
    notes: row.notes,
    status: row.status,
    createdAt: row.created_at,
  };
}

// ---------------------------------------------------------------------------
// Buyer flows
// ---------------------------------------------------------------------------

export async function createMarketplaceRfq(userId: number, input: CreateRfqInput) {
  if (!input.productName?.trim()) throw createError(400, 'INVALID_INPUT', 'productName is required');
  const matchedVendors = await matchRfqVendors(input);
  const tenantId = await resolveMarketplaceRfqUserTenant(userId);

  const row = await withTenantContext(marketplaceRfqUserContext(tenantId), async (dbtx) => {
    const created = await dbtx.marketplaceRfq.create({
      data: withTenantId({
        user_id: userId,
        product_name: input.productName.trim(),
        description: input.description?.trim() || null,
        quantity: input.quantity?.trim() || null,
        target_price: input.targetPrice?.trim() || null,
        location: input.location?.trim() || null,
        specs: input.specs?.trim() || null,
        deadline: input.deadline ? new Date(input.deadline) : null,
        matched_vendors: matchedVendors,
      }),
    });

    // Audit (centralized helper — tenant-stamped, best-effort).
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(userId, 'MARKETPLACE_RFQ_CREATE', 'marketplace_rfq', created.id, {
      productName: created.product_name,
      matchedVendors,
    });

    return created;
  });

  // Notify matched vendors (best-effort; outside the tx).
  if (matchedVendors.length) {
    const { notify } = await import('./notification.service.js');
    await Promise.all(
      matchedVendors.map((vendorId) =>
        notify(vendorId, {
          type: 'MARKETPLACE',
          title: 'New sourcing request matches your store',
          body: `${input.productName.trim()} — submit a quote to win this buyer.`,
          data: { entityType: 'marketplace_rfq', entityId: row.id, rfqId: row.id },
        }).catch(() => null)
      )
    );
  }

  return { ...toRfqDto(row), matchedVendors };
}

export async function listMyRfqs(userId: number) {
  const tenantId = await resolveMarketplaceRfqUserTenant(userId);
  return withTenantContext(marketplaceRfqUserContext(tenantId), async (dbtx) => {
    const rows = await dbtx.marketplaceRfq.findMany({
      where: { user_id: userId },
      include: { quotes: { select: { id: true } } },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
    return rows.map(toRfqDto);
  });
}

export async function getMarketplaceRfq(userId: number, rfqId: number) {
  const tenantId = await resolveMarketplaceRfqUserTenant(userId);
  return withTenantContext(marketplaceRfqUserContext(tenantId), async (dbtx) => {
    const row = await dbtx.marketplaceRfq.findUnique({
      where: { id: rfqId },
      include: { quotes: { include: { vendor: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true } } } } }, orderBy: { created_at: 'asc' } } },
    });
    if (!row) throw createError(404, 'RESOURCE_NOT_FOUND', 'RFQ not found');
    // Owner sees everything; a quoted vendor sees the request + own quotes.
    const isOwner = row.user_id === userId;
    const isQuoter = row.quotes.some((q) => q.vendor_id === userId);
    if (!isOwner && !isQuoter) throw createError(403, 'FORBIDDEN', 'Not your RFQ');
    return {
      ...toRfqDto(row),
      quotes: row.quotes.map(toQuoteDto),
      isOwner,
    };
  });
}

export async function closeMarketplaceRfq(userId: number, rfqId: number) {
  const tenantId = await resolveMarketplaceRfqUserTenant(userId);
  return withTenantContext(marketplaceRfqUserContext(tenantId), async (dbtx) => {
    const row = await dbtx.marketplaceRfq.findUnique({ where: { id: rfqId } });
    if (!row) throw createError(404, 'RESOURCE_NOT_FOUND', 'RFQ not found');
    if (row.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your RFQ');
    if (row.status === 'CLOSED') return toRfqDto(row);
    const updated = await dbtx.marketplaceRfq.update({ where: { id: rfqId }, data: { status: 'CLOSED' } });
    return toRfqDto(updated);
  });
}

export async function acceptMarketplaceRfqQuote(userId: number, quoteId: number) {
  const tenantId = await resolveMarketplaceRfqUserTenant(userId);
  return withTenantContext(marketplaceRfqUserContext(tenantId), async (dbtx) => {
    const quote = await dbtx.marketplaceRfqQuote.findUnique({ where: { id: quoteId }, include: { rfq: true } });
    if (!quote) throw createError(404, 'RESOURCE_NOT_FOUND', 'Quote not found');
    if (quote.rfq.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your RFQ');
    if (quote.rfq.status === 'CLOSED') throw createError(409, 'INVALID_REQUEST', 'RFQ is closed');

    await dbtx.marketplaceRfqQuote.updateMany({ where: { rfq_id: quote.rfq_id }, data: { status: 'DECLINED' } });
    const accepted = await dbtx.marketplaceRfqQuote.update({ where: { id: quoteId }, data: { status: 'ACCEPTED' } });
    await dbtx.marketplaceRfq.update({ where: { id: quote.rfq_id }, data: { status: 'MATCHED' } });

    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(userId, 'MARKETPLACE_RFQ_QUOTE_ACCEPT', 'marketplace_rfq_quote', quoteId, {
      rfqId: quote.rfq_id,
      vendorId: quote.vendor_id,
    });

    // Notify the winning vendor (best-effort; outside the tx).
    const { notify } = await import('./notification.service.js');
    await notify(quote.vendor_id, {
      type: 'MARKETPLACE',
      title: 'Your quote was accepted 🎉',
      body: `The buyer accepted your quote on request #${quote.rfq_id}. They will contact you via Messages to complete the order.`,
      data: { entityType: 'marketplace_rfq', entityId: quote.rfq_id, quoteId },
    }).catch(() => null);

    return toQuoteDto(accepted);
  });
}

// ---------------------------------------------------------------------------
// Vendor flows
// ---------------------------------------------------------------------------

export async function submitMarketplaceRfqQuote(vendorId: number, rfqId: number, input: SubmitQuoteInput) {
  const tenantId = await resolveMarketplaceRfqUserTenant(vendorId);
  return withTenantContext(marketplaceRfqUserContext(tenantId), async (dbtx) => {
    const rfq = await dbtx.marketplaceRfq.findUnique({ where: { id: rfqId } });
    if (!rfq) throw createError(404, 'RESOURCE_NOT_FOUND', 'RFQ not found');
    if (rfq.status !== 'OPEN') throw createError(409, 'INVALID_REQUEST', 'RFQ is no longer accepting quotes');
    if (!(rfq.matched_vendors ?? []).includes(vendorId) && rfq.user_id !== vendorId) {
      throw createError(403, 'FORBIDDEN', 'This RFQ was not matched to your store');
    }

    const existing = await dbtx.marketplaceRfqQuote.findUnique({ where: { rfq_id_vendor_id: { rfq_id: rfqId, vendor_id: vendorId } } });
    if (existing) {
      const updated = await dbtx.marketplaceRfqQuote.update({
        where: { id: existing.id },
        data: {
          unit_price: input.unitPrice,
          total_price: input.totalPrice,
          moq: input.moq,
          lead_time: input.leadTime?.trim() || null,
          notes: input.notes?.trim() || null,
        },
      });
      return { ...toQuoteDto(updated), updated: true };
    }

    const created = await dbtx.marketplaceRfqQuote.create({
      data: withTenantId({
        rfq_id: rfqId,
        vendor_id: vendorId,
        unit_price: input.unitPrice,
        total_price: input.totalPrice,
        moq: input.moq,
        lead_time: input.leadTime?.trim() || null,
        notes: input.notes?.trim() || null,
      }),
    });

    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(vendorId, 'MARKETPLACE_RFQ_QUOTE_SUBMIT', 'marketplace_rfq_quote', created.id, { rfqId });

    // Notify the buyer (best-effort; outside the tx).
    const { notify } = await import('./notification.service.js');
    await notify(rfq.user_id, {
      type: 'MARKETPLACE',
      title: 'New quote received 📦',
      body: `A vendor quoted your request "${rfq.product_name}". Review quotes and accept the best one.`,
      data: { entityType: 'marketplace_rfq', entityId: rfqId, quoteId: created.id },
    }).catch(() => null);

    return { ...toQuoteDto(created), updated: false };
  });
}

export async function listVendorRfqQuotes(vendorId: number) {
  const tenantId = await resolveMarketplaceRfqUserTenant(vendorId);
  return withTenantContext(marketplaceRfqUserContext(tenantId), async (dbtx) => {
    const rows = await dbtx.marketplaceRfqQuote.findMany({
      where: { vendor_id: vendorId },
      include: { rfq: { select: { id: true, product_name: true, status: true } } },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
    return rows.map((row) => ({ ...toQuoteDto(row), request: row.rfq ? { rfqId: row.rfq.id, productName: row.rfq.product_name, status: row.rfq.status } : null }));
  });
}

/** Admin support: list all RFQs across tenants (platform console). */
export async function listAllMarketplaceRfqs(page = 1, limit = 50) {
  return withTenantContext(
    { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'marketplaceRfq.service', requestId: undefined },
    async (dbtx) => {
      const [rows, total] = await Promise.all([
        dbtx.marketplaceRfq.findMany({
          include: { quotes: { select: { id: true } } },
          orderBy: { created_at: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        dbtx.marketplaceRfq.count(),
      ]);
      return { items: rows.map(toRfqDto), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
    }
  );
}
