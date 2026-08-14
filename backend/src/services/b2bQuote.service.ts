import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 43 (2026-08-12) — B2B read posture.
// Quote list / by-id / by-number / by-account / by-vendor /
// follow-up / expired are PUBLIC read-only routes (id/number
// are the credentials). Post-FORCE an unscoped read empties
// the quote register.
// ------------------------------------------------------------------
export function b2bQuotePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'b2bQuote.public',
    requestId: undefined,
  };
}

// ============================================================
// B2B Quote Module
// ============================================================

/**
 * Create a new B2B Quote
 */
export async function createB2BQuote(input: {
  quoteNumber: string;
  accountId: number;
  vendorId: number;
  items?: Array<Record<string, unknown>>;
  status?: string;
  quotedPrice?: number;
  validUntil?: Date;
  notes?: string;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2bQuote.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BQuote.create({
    data: withTenantId({
      quote_number: input.quoteNumber,
      account_id: input.accountId,
      vendor_id: input.vendorId,
      items: input.items as Prisma.InputJsonValue,
      status: input.status || 'DRAFT',
      quoted_price: input.quotedPrice,
      valid_until: input.validUntil,
      notes: input.notes,
    }),
  });
  });}

/**
 * List all B2B Quotes
 */
export async function listB2BQuotes(
  accountId?: number,
  vendorId?: number,
  status?: string
) {
  // Module 43 — public quote register.
  return withTenantContext(b2bQuotePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.b2BQuote.findMany({
      where: {
        account_id: accountId,
        vendor_id: vendorId,
        status: status,
      },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
  });
}

/**
 * Get a specific B2B Quote
 */
export async function getB2BQuote(id: number) {
  // Module 43 — public by-id quote lookup (id is the credential).
  return withTenantContext(b2bQuotePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.b2BQuote.findUnique({
      where: { id },
    });
  });
}

/**
 * Get B2B Quote by quote number
 */
export async function getB2BQuoteByNumber(quoteNumber: string) {
  // Module 43 — by-quote-number lookup (number is the globally unique credential).
  return withTenantContext(b2bQuotePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.b2BQuote.findUnique({
      where: { quote_number: quoteNumber },
    });
  });
}

/**
 * Get B2B Quotes by account
 */
export async function getB2BQuotesByAccount(accountId: number) {
  // Module 43 — quotes-by-account-id (account id is the credential).
  return withTenantContext(b2bQuotePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.b2BQuote.findMany({
      where: { account_id: accountId },
      orderBy: { created_at: 'desc' },
    });
  });
}

/**
 * Get B2B Quotes by vendor
 */
export async function getB2BQuotesByVendor(vendorId: number) {
  // Module 43 — quotes-by-vendor-id (vendor id is the credential).
  return withTenantContext(b2bQuotePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.b2BQuote.findMany({
      where: { vendor_id: vendorId },
      orderBy: { created_at: 'desc' },
    });
  });
}

/**
 * Update a B2B Quote
 */
export async function updateB2BQuote(
  id: number,
  input: {
    quoteNumber?: string;
    accountId?: number;
    vendorId?: number;
    items?: Array<Record<string, unknown>>;
    status?: string;
    quotedPrice?: number;
    validUntil?: Date;
    notes?: string;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2bQuote.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.quoteNumber !== undefined) data.quote_number = input.quoteNumber;
  if (input.accountId !== undefined) data.account_id = input.accountId;
  if (input.vendorId !== undefined) data.vendor_id = input.vendorId;
  if (input.items !== undefined) data.items = input.items;
  if (input.status !== undefined) data.status = input.status;
  if (input.quotedPrice !== undefined) data.quoted_price = input.quotedPrice;
  if (input.validUntil !== undefined) data.valid_until = input.validUntil;
  if (input.notes !== undefined) data.notes = input.notes;

  return prisma.b2BQuote.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete a B2B Quote
 */
export async function deleteB2BQuote(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2bQuote.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BQuote.delete({
    where: { id },
  });
  });}

/**
 * Send a B2B Quote
 */
export async function sendB2BQuote(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2bQuote.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BQuote.update({
    where: { id },
    data: {
      status: 'SENT',
    },
  });
  });}

/**
 * Accept a B2B Quote
 */
export async function acceptB2BQuote(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2bQuote.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BQuote.update({
    where: { id },
    data: {
      status: 'ACCEPTED',
    },
  });
  });}

/**
 * Reject a B2B Quote
 */
export async function rejectB2BQuote(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2bQuote.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BQuote.update({
    where: { id },
    data: {
      status: 'REJECTED',
    },
  });
  });}

/**
 * Get quotes that need follow-up (DRAFT or NEGOTIATING)
 */
export async function getQuotesNeedingFollowUp(accountId?: number) {
  // Module 43 — public follow-up console.
  return withTenantContext(b2bQuotePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.b2BQuote.findMany({
      where: {
        status: { in: ['DRAFT', 'NEGOTIATING'] },
        account_id: accountId,
      },
      orderBy: { created_at: 'asc' },
    });
  });
}

/**
 * Get expired quotes
 */
export async function getExpiredQuotes() {
  // Module 43 — public expired-quote console.
  return withTenantContext(b2bQuotePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.b2BQuote.findMany({
      where: {
        valid_until: { lt: new Date() },
        status: { in: ['SENT', 'NEGOTIATING'] },
      },
      orderBy: { valid_until: 'asc' },
    });
  });
}
