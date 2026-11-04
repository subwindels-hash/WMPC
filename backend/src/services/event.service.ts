import { PrismaClient, EventStatus, TicketStatus } from '@prisma/client';
import { scheduleWebsiteContentSync } from './websiteContentIndex.service.js';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';
import { generateQrDataUrl, buildTicketPayload } from '../utils/qr.js';
import { ensureWallet } from './wallet.service.js';
import { notify } from './notification.service.js';
import { getEventQueue } from '../queue/queueProducers.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { appendWalletInvalidation } from './wallet.service.js';
import { synchronizeEventTicketCleanup } from './eventTicketCleanup.service.js';
import { recordListingPrice, normalizeCurrency, getPricingConfig } from './listingPricing.service.js';
import { isValidTimeZone } from './eventTicketRetention.js';

const prisma = new PrismaClient(prismaClientOptions());

// ---- Step 15 — Event management & ticketing ----
// Events → ticket types (price/capacity) → TicketPurchase (QR code per ticket)
// → check-in by code → waitlist for sold-out events.

// ---- Events (vendor side) ----

export interface CreateEventInput {
  vendorId: number;
  title: string;
  description?: string;
  locationName?: string;
  venueAddress?: string;
  city?: string;
  startTime: Date;
  endTime: Date;
  /** IANA zone used for DST-safe retention scheduling (timestamps stay UTC). */
  timeZone?: string;
  capacity?: number;
  isVirtual?: boolean;
  streamingUrl?: string;
  /** Normalised image reference (see utils/imageReference); null clears it. */
  coverImageUrl?: string | null;
  isFeatured?: boolean;
}

function slugify(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80);
}

async function uniqueSlug(title: string): Promise<string> {
  const base = slugify(title) || 'event';
  let slug = base;
  let i = 1;
  while (
    await withFreshTenantContext(eventPlatformContext(), (tx) =>
      tx.event.findUnique({ where: { slug }, select: { id: true } }),
    )
  ) {
    slug = `${base}-${i++}`;
  }
  return slug;
}


// ------------------------------------------------------------------
// Module 21 (2026-08-12) — Events/community read posture.
// The event LISTING + event detail are PUBLIC cross-tenant surfaces
// (any tenant's published event must show on the marketplace) —
// platform scope. User-owned reads (my tickets) and vendor-owned reads
// (my events) resolve the caller's OWN tenant (record-derived via
// authIdentityContext, module-12 doctrine). Admin listing is a
// platform-wide console.
// ------------------------------------------------------------------
export function eventPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'event.public',
    requestId: undefined,
  };
}

export function eventUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'event.user',
    requestId: undefined,
  };
}

export async function resolveEventUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

export async function createEvent(input: CreateEventInput) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('event.service'), async (dbtx) => {
  const prisma = dbtx;

  // Module 12 doctrine — identity resolution is a PLATFORM read. Under
  // `getServiceContext()` there is no tenant GUC, so RLS hid the caller's own
  // user row and this returned null for a perfectly valid vendor: creating an
  // event failed with 403 NOT_VENDOR. Verified end-to-end against real
  // PostgreSQL with a seeded, tenant-attributed VENDOR.
  const vendor = await withFreshTenantContext(authIdentityContext(), async (idtx) =>
    idtx.user.findFirst({ where: { id: input.vendorId, role: { name: 'VENDOR' } } }),
  );
  if (!vendor) throw createError(403, 'NOT_VENDOR', 'Only vendors can create events');
  if (input.endTime <= input.startTime) {
    throw createError(400, 'INVALID_TIME', 'End time must be after start time');
  }
  if (input.timeZone && !isValidTimeZone(input.timeZone)) {
    throw createError(400, 'INVALID_TIME_ZONE', 'A valid IANA time zone is required');
  }

  const event = await prisma.event.create({
    data: withTenantId({
      vendor_id: input.vendorId,
      title: input.title,
      slug: await uniqueSlug(input.title),
      description: input.description,
      location_name: input.locationName,
      venue_address: input.venueAddress,
      city: input.city,
      start_time: input.startTime,
      end_time: input.endTime,
      time_zone: input.timeZone ?? 'UTC',
      capacity: input.capacity,
      is_virtual: input.isVirtual ?? false,
      streaming_url: input.streamingUrl,
      cover_image_url: input.coverImageUrl,
      is_featured: input.isFeatured ?? false,
      status: 'DRAFT',
    }),
  });

  scheduleWebsiteContentSync({ entityType: 'EVENT', entityId: event.id, action: 'UPSERT', tenantId: event.tenant_id ?? null });
  return event;
  });}

export async function updateEvent(eventId: number, vendorId: number, data: Partial<CreateEventInput> & { status?: EventStatus }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('event.service'), async (dbtx) => {
  const prisma = dbtx;

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw createError(404, 'NOT_FOUND', 'Event not found');
  if (event.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only manage your own events');
  const nextStart = data.startTime ?? event.start_time;
  const nextEnd = data.endTime ?? event.end_time;
  if (nextEnd <= nextStart) throw createError(400, 'INVALID_TIME', 'End time must be after start time');
  if (data.timeZone && !isValidTimeZone(data.timeZone)) {
    throw createError(400, 'INVALID_TIME_ZONE', 'A valid IANA time zone is required');
  }

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: {
      ...(data.title ? { title: data.title } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.locationName !== undefined ? { location_name: data.locationName } : {}),
      ...(data.venueAddress !== undefined ? { venue_address: data.venueAddress } : {}),
      ...(data.city !== undefined ? { city: data.city } : {}),
      ...(data.startTime ? { start_time: data.startTime } : {}),
      ...(data.endTime ? { end_time: data.endTime } : {}),
      ...(data.timeZone !== undefined ? { time_zone: data.timeZone } : {}),
      ...(data.capacity !== undefined ? { capacity: data.capacity } : {}),
      ...(data.isVirtual !== undefined ? { is_virtual: data.isVirtual } : {}),
      ...(data.streamingUrl !== undefined ? { streaming_url: data.streamingUrl } : {}),
      ...(data.coverImageUrl !== undefined ? { cover_image_url: data.coverImageUrl } : {}),
      ...(data.isFeatured !== undefined ? { is_featured: data.isFeatured } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.status === 'CANCELLED' ? { cancelled_at: event.cancelled_at ?? new Date() } : {}),
      ...(data.status !== undefined && data.status !== 'CANCELLED' ? { cancelled_at: null } : {}),
    },
  });

  // Same transaction as the official end/cancellation change. A worker also
  // anti-join scans for drift, so direct SQL repairs and legacy rows converge.
  await synchronizeEventTicketCleanup(prisma, eventId);
  // Status/date/location edits change what the website AI may say about the
  // event, and a cancellation must withdraw it from "upcoming events".
  scheduleWebsiteContentSync({
    entityType: 'EVENT',
    entityId: updated.id,
    action: updated.status === 'CANCELLED' ? 'UNPUBLISH' : 'UPSERT',
    tenantId: updated.tenant_id ?? null,
  });
  return updated;
  });}

export async function publishEvent(eventId: number, vendorId: number) {
  const event = await updateEvent(eventId, vendorId, { status: 'PUBLISHED' });
  // Schedule reminders 24h and 2h before start
  const delay24h = event.start_time.getTime() - Date.now() - 24 * 60 * 60 * 1000;
  const delay2h = event.start_time.getTime() - Date.now() - 2 * 60 * 60 * 1000;
  // Session 36 — reminder scheduling is best-effort (queue outage must never
  // roll back event publishing); guarded around construction + async enqueue.
  try {
    if (delay24h > 0) void getEventQueue().add(`remind-${event.id}-24h`, { eventId: event.id, hoursBefore: 24 }, { delay: delay24h }).catch(() => undefined);
    if (delay2h > 0) void getEventQueue().add(`remind-${event.id}-2h`, { eventId: event.id, hoursBefore: 2 }, { delay: delay2h }).catch(() => undefined);
  } catch {
    /* Redis absent — reminders retried via the event reminder sweep */
  }
  return event;
}

// ---- Ticket types ----

export async function createTicketType(eventId: number, vendorId: number, input: {
  name: string;
  description?: string;
  price: number;
  /** Seller's ticket currency (ISO 4217); converted to the platform default. */
  currency?: string;
  quantityTotal: number;
  salesStart?: Date;
  salesEnd?: Date;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('event.service'), async (dbtx) => {
  const prisma = dbtx;

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw createError(404, 'NOT_FOUND', 'Event not found');
  if (event.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only manage your own events');

  const ticket = await prisma.eventTicket.create({
    data: withTenantId({
      event_id: eventId,
      name: input.name,
      description: input.description,
      price: input.price,
      currency: input.currency ? normalizeCurrency(input.currency) : (await getPricingConfig()).defaultCurrency,
      quantity_total: input.quantityTotal,
      sales_start: input.salesStart,
      sales_end: input.salesEnd,
    }),
  });
  await recordListingPrice(prisma, {
    entityType: 'EVENT_TICKET',
    entityId: ticket.id,
    amount: ticket.price,
    currency: ticket.currency,
    actorId: vendorId,
    reason: 'ticket.created',
  });
  await synchronizeEventTicketCleanup(prisma, eventId);
  return ticket;
  });}

export async function updateTicketType(ticketId: number, vendorId: number, data: { name?: string; price?: number; currency?: string; quantityTotal?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('event.service'), async (dbtx) => {
  const prisma = dbtx;

  const ticket = await prisma.eventTicket.findUnique({ where: { id: ticketId }, include: { event: true } });
  if (!ticket) throw createError(404, 'NOT_FOUND', 'Ticket type not found');
  if (ticket.event.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only manage your own events');
  const updated = await prisma.eventTicket.update({
    where: { id: ticketId },
    data: {
      ...(data.name ? { name: data.name } : {}),
      ...(data.price !== undefined ? { price: data.price } : {}),
      ...(data.currency !== undefined ? { currency: normalizeCurrency(data.currency) } : {}),
      ...(data.quantityTotal !== undefined ? { quantity_total: data.quantityTotal } : {}),
    },
  });
  if (data.price !== undefined || data.currency !== undefined) {
    await recordListingPrice(prisma, {
      entityType: 'EVENT_TICKET',
      entityId: ticketId,
      amount: updated.price,
      currency: updated.currency,
      actorId: vendorId,
      reason: 'ticket.updated',
    });
  }
  await synchronizeEventTicketCleanup(prisma, ticket.event_id);
  return updated;
  });}

// ---- Purchase ----

/** Remaining capacity for a ticket type. Pure (unit-tested). */
export function ticketsRemaining(quantityTotal: number, quantitySold: number): number {
  return Math.max(0, quantityTotal - quantitySold);
}

/** Total payable for a ticket purchase. Pure (unit-tested). */
export function purchaseTotal(price: number, quantity: number): number {
  return Math.round(price * quantity * 100) / 100;
}

/** May a purchase of `quantity` proceed given remaining availability + per-order cap? Pure (unit-tested). */
export function canSellTickets(quantity: number, remaining: number, maxPerOrder = 10): { ok: boolean; reason?: string } {
  if (quantity < 1 || quantity > maxPerOrder) return { ok: false, reason: `Quantity must be between 1 and ${maxPerOrder}` };
  if (quantity > remaining) return { ok: false, reason: `Only ${remaining} ticket(s) remain` };
  return { ok: true };
}

export async function purchaseTickets(userId: number, eventId: number, ticketId: number, quantity: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('event.service'), async (dbtx) => {
  const prisma = dbtx;

  if (quantity < 1 || quantity > 10) {
    throw createError(400, 'INVALID_QUANTITY', 'Quantity must be between 1 and 10');
  }

  const event = await prisma.event.findFirst({
    where: { id: eventId, status: { in: ['PUBLISHED', 'LIVE'] } },
  });
  if (!event) throw createError(404, 'EVENT_NOT_FOUND', 'Event not found');

  const ticket = await prisma.eventTicket.findFirst({
    where: { id: ticketId, event_id: eventId, listing_status: 'ACTIVE' },
  });
  if (!ticket) throw createError(404, 'TICKET_NOT_FOUND', 'Ticket type is unavailable');

  const now = new Date();
  if (ticket.sales_start && now < ticket.sales_start) throw createError(400, 'SALES_NOT_OPEN', 'Ticket sales have not opened');
  if (ticket.sales_end && now > ticket.sales_end) throw createError(400, 'SALES_CLOSED', 'Ticket sales have closed');
  if (event.capacity) {
    const sold = await prisma.ticketPurchase.aggregate({
      where: { event_id: eventId, status: { in: ['PAID', 'CHECKED_IN'] } },
      _sum: { quantity: true },
    });
    const soldCount = Number(sold._sum.quantity ?? 0);
    if (soldCount + quantity > event.capacity) {
      throw createError(400, 'EVENT_SOLD_OUT', 'This event does not have enough remaining capacity');
    }
  }

  const remaining = ticket.quantity_total - ticket.quantity_sold;
  if (quantity > remaining) {
    throw createError(400, 'TICKETS_SOLD_OUT', `Only ${remaining} ticket(s) of this type remain`);
  }

  const total = Number(ticket.price) * quantity;

  // Charge the wallet (tickets settle immediately to the vendor wallet, not escrow)
  const wallet = await ensureWallet(userId);
  if (wallet.is_frozen) throw createError(400, 'WALLET_FROZEN', 'Wallet is frozen');
  const available = Number(wallet.balance) - Number(wallet.frozen_balance);
  if (total > available) {
    throw createError(400, 'INSUFFICIENT_BALANCE', `Insufficient balance. Available: ₦${available}`);
  }

  const vendorWallet = await ensureWallet(event.vendor_id);

  const purchasedTickets = await (async (tx) => {
    // Deep Batch 2 — capacity claim FIRST, conditional: concurrent purchases
    // cannot oversell (loser sees count=0 and the whole purchase rolls back).
    const capacityClaim = await tx.eventTicket.updateMany({
      where: { id: ticketId, listing_status: 'ACTIVE', quantity_sold: { lte: ticket.quantity_total - quantity } },
      data: { quantity_sold: { increment: quantity } },
    });
    if (capacityClaim.count === 0) {
      throw createError(409, 'TICKETS_SOLD_OUT', 'Ticket capacity exhausted by a concurrent purchase — retry to see availability');
    }

    // Guarded wallet debit (available = balance − frozen enforced in WHERE).
    const debitGuard = await tx.wallet.updateMany({
      where: {
        id: wallet.id,
        is_frozen: false,
        balance: { gte: Math.round((total + Number(wallet.frozen_balance)) * 100) / 100 },
      },
      data: { balance: { decrement: total } },
    });
    if (debitGuard.count === 0) {
      throw createError(409, 'BALANCE_RACE', 'Balance changed concurrently or became insufficient — retry the request');
    }
    const buyerAfter = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
    await tx.walletLedger.create({
      data: withTenantId({
        wallet_id: wallet.id,
        type: 'DEBIT',
        category: 'PURCHASE',
        amount: total,
        balance_before: Math.round((Number(buyerAfter.balance) + total) * 100) / 100,
        balance_after: Number(buyerAfter.balance),
        reference: `TIX-${eventId}-${ticketId}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        description: `Tickets: ${ticket.name} × ${quantity} (${event.title})`,
        related_user_id: event.vendor_id,
        related_entity: 'event',
        related_entity_id: eventId,
        status: 'COMPLETED',
        metadata: { contra: 'vendor_ticket_sale' },
      }),
    });

    const vendorAfter = await tx.wallet.update({
      where: { id: vendorWallet.id },
      data: { balance: { increment: total } },
    });
    await tx.walletLedger.create({
      data: withTenantId({
        wallet_id: vendorWallet.id,
        type: 'CREDIT',
        category: 'SALE',
        amount: total,
        balance_before: Math.round((Number(vendorAfter.balance) - total) * 100) / 100,
        balance_after: Number(vendorAfter.balance),
        reference: `TIX-SALE-${eventId}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        description: `Ticket sale: ${ticket.name} × ${quantity} (${event.title})`,
        related_user_id: userId,
        related_entity: 'event',
        related_entity_id: eventId,
        status: 'COMPLETED',
        metadata: { contra: 'customer_ticket_purchase' },
      }),
    });
    await appendWalletInvalidation(tx, wallet.id);
    await appendWalletInvalidation(tx, vendorWallet.id);

    // One TicketPurchase row per attendee (each carries its own QR)
    const purchases = [];
    for (let i = 0; i < quantity; i++) {
      const code = `WMPC-${eventId}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      const qr = await generateQrDataUrl(buildTicketPayload(code, eventId));
      purchases.push(
        await tx.ticketPurchase.create({
          data: withTenantId({
            event_id: eventId,
            ticket_id: ticketId,
            user_id: userId,
            quantity: 1,
            unit_price: ticket.price,
            total_amount: ticket.price,
            status: 'PAID',
            ticket_code: code,
            qr_code: qr,
          }),
        })
      );
    }
    return purchases;
  })(dbtx);

  await notify(userId, {
    type: 'EVENT',
    title: 'Tickets confirmed 🎟️',
    body: `${quantity} × ${ticket.name} for ${event.title} — ${event.start_time.toLocaleString()}`,
    data: { eventId, count: quantity },
    channels: ['IN_APP', 'EMAIL'],
  });

  return { purchases: purchasedTickets, event, ticket };
  });}

// ---- My tickets & check-in ----

export async function myTickets(userId: number, query: { page?: number; limit?: number }) {
  // Module 21 — the user's OWN tickets under the user's OWN tenant.
  return withTenantContext(eventUserContext(await resolveEventUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where = { user_id: userId };
    const [items, total] = await Promise.all([
      prisma.ticketPurchase.findMany({
        where,
        include: { event: true, ticket: { select: { id: true, name: true } } },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.ticketPurchase.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

export async function checkIn(ticketCode: string, checkerId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('event.service'), async (dbtx) => {
  const prisma = dbtx;

  const purchase = await prisma.ticketPurchase.findUnique({
    where: { ticket_code: ticketCode },
    include: { event: true },
  });
  if (!purchase) throw createError(404, 'TICKET_NOT_FOUND', 'Invalid ticket code');
  if (purchase.access_revoked_at) {
    throw createError(410, 'TICKET_ACCESS_REVOKED', 'Ticket access has expired; purchase history remains available');
  }
  if (purchase.status === 'CHECKED_IN') throw createError(409, 'ALREADY_CHECKED_IN', 'This ticket was already checked in');
  if (purchase.status !== 'PAID') throw createError(400, 'TICKET_NOT_VALID', `Ticket status is ${purchase.status}`);

  const updated = await prisma.ticketPurchase.update({
    where: { id: purchase.id },
    data: { status: 'CHECKED_IN', checked_in_at: new Date(), check_in_by: checkerId },
  });

  await recordAdminAudit(checkerId, 'event_check_in', 'ticket_purchase', purchase.id, { event_id: purchase.event_id});

  return updated;
  });}

// ---- Waitlist ----

export async function joinWaitlist(userId: number, eventId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('event.service'), async (dbtx) => {
  const prisma = dbtx;

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw createError(404, 'EVENT_NOT_FOUND', 'Event not found');

  const existing = await prisma.eventWaitlist.findUnique({
    where: { event_id_user_id: { event_id: eventId, user_id: userId } },
  });
  if (existing) throw createError(409, 'ALREADY_ON_WAITLIST', 'You are already on the waitlist');

  return prisma.eventWaitlist.create({ data: withTenantId({ event_id: eventId, user_id: userId }) });
  });}

export async function leaveWaitlist(userId: number, eventId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('event.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.eventWaitlist.deleteMany({ where: { event_id: eventId, user_id: userId } });
  return { removed: true };
  });}

// ---- Public list/detail ----

export async function listEvents(query: { page?: number; limit?: number; featuredOnly?: boolean; upcoming?: boolean; city?: string }) {
  // Module 21 — public cross-tenant event listing (marketplace surface).
  return withTenantContext(eventPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where: Record<string, unknown> = { status: 'PUBLISHED' };
    if (query.featuredOnly) where.is_featured = true;
    if (query.upcoming) where.start_time = { gte: new Date() };
    if (query.city) where.city = query.city;

    const [items, total] = await Promise.all([
      prisma.event.findMany({
        where,
        include: {
          vendor: { select: { id: true, vendor_profile: { select: { business_name: true, logo_url: true } } } },
          tickets: { where: { listing_status: 'ACTIVE' } },
          _count: { select: { purchases: true } },
        },
        orderBy: [{ is_featured: 'desc' }, { start_time: 'asc' }],
        skip,
        take: limit,
      }),
      prisma.event.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

export async function getEvent(eventId: number) {
  // Module 21 — public cross-tenant event detail (marketplace surface).
  return withTenantContext(eventPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const event = await prisma.event.findFirst({
      where: { id: eventId },
      include: {
        vendor: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true, logo_url: true, is_verified: true } } } },
        tickets: { where: { listing_status: 'ACTIVE' } },
      },
    });
    if (!event) throw createError(404, 'EVENT_NOT_FOUND', 'Event not found');
    return event;
  });
}

export async function vendorEvents(vendorId: number) {
  // Module 21 — the vendor's OWN events under the vendor's OWN tenant.
  return withTenantContext(eventUserContext(await resolveEventUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.event.findMany({
      where: { vendor_id: vendorId },
      include: { tickets: true, _count: { select: { purchases: true } } },
      orderBy: { created_at: 'desc' },
    });
  });
}

// ---- Admin ----

export async function adminListEvents(query: { page?: number; limit?: number; status?: EventStatus }) {
  // Module 21 — platform-wide admin event console.
  return withTenantContext(eventPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where = query.status ? { status: query.status } : {};
    const [items, total] = await Promise.all([
      prisma.event.findMany({
        where,
        include: { vendor: { select: { id: true, email: true, vendor_profile: { select: { business_name: true } } } }, _count: { select: { purchases: true } } },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.event.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}
