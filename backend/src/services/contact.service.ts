import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { notify } from './notification.service.js';
import { createSupportTicket } from './customer360.service.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Customer Marketplace Experience §36 — Contact WMPC
//
// Submits into the EXISTING support system: a signed-in customer's message
// also opens a real SupportTicket so the admin queue, SLA and escalation
// machinery already built in customer360 apply unchanged. Guests get a
// contact_messages row with a reference number (no ticket, because tickets
// are user-scoped). No second support system is created.
// ============================================================

export const CONTACT_CATEGORIES = ['GENERAL', 'ORDER', 'PAYMENT', 'VENDOR', 'TECHNICAL', 'OTHER'] as const;
export type ContactCategory = (typeof CONTACT_CATEGORIES)[number];

/**
 * Human-quotable, collision-resistant reference. Pure given its inputs
 * (unit-tested for shape).
 */
export function newContactReference(now: Date = new Date(), random: string = crypto.randomBytes(3).toString('hex')): string {
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, '');
  return `WMPC-C-${stamp}-${random.toUpperCase()}`;
}

/**
 * Priority inferred from the category. Pure (unit-tested).
 * Money and order problems outrank general enquiries.
 */
export function contactPriority(category: string): 'LOW' | 'MEDIUM' | 'HIGH' {
  if (category === 'PAYMENT') return 'HIGH';
  if (category === 'ORDER' || category === 'TECHNICAL') return 'MEDIUM';
  return 'LOW';
}

function contactPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'contact.public',
    requestId: undefined,
  };
}

export interface ContactSubmission {
  name: string;
  email: string;
  phone?: string;
  message: string;
  category?: ContactCategory;
  orderNumber?: string;
  /** Set from the session when the sender is signed in — never from the body. */
  userId?: number;
}

export async function submitContactMessage(input: ContactSubmission) {
  const name = input.name?.trim();
  const email = input.email?.trim().toLowerCase();
  const message = input.message?.trim();

  if (!name) throw createError(400, 'NAME_REQUIRED', 'Name is required');
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw createError(400, 'EMAIL_INVALID', 'A valid email address is required');
  }
  if (!message || message.length < 10) {
    throw createError(400, 'MESSAGE_TOO_SHORT', 'Please describe your request in at least 10 characters');
  }
  if (message.length > 5000) throw createError(400, 'MESSAGE_TOO_LONG', 'Message may not exceed 5000 characters');

  const category = (input.category ?? 'GENERAL') as ContactCategory;
  if (!CONTACT_CATEGORIES.includes(category)) {
    throw createError(400, 'CATEGORY_INVALID', 'Unknown contact category');
  }

  const subject = `Contact (${category})${input.orderNumber ? ` — order ${input.orderNumber}` : ''}: ${name}`;

  // Signed-in senders get a real support ticket in the existing queue.
  let ticketId: number | null = null;
  if (input.userId) {
    try {
      const ticket = await createSupportTicket(input.userId, subject, message, contactPriority(category));
      ticketId = ticket.id;
    } catch (e) {
      // A ticket failure must not lose the customer's message — the
      // contact_messages row below is the durable record either way.
      console.error('[contact] support ticket creation failed (non-fatal):', (e as Error).message);
    }
  }

  const record = await withTenantContext(getServiceContext('contact.service'), async (dbtx) =>
    dbtx.contactMessage.create({
      data: withTenantId({
        reference: newContactReference(),
        user_id: input.userId ?? null,
        name,
        email,
        phone: input.phone?.trim() || null,
        category,
        order_number: input.orderNumber?.trim() || null,
        message,
        ticket_id: ticketId,
      }),
    })
  );

  // Customer confirmation (§36) through the centralized notification
  // architecture — channel fan-out (email/SMS/WhatsApp) is the notification
  // worker's job, not ours.
  if (input.userId) {
    await notify(input.userId, {
      type: 'SYSTEM',
      title: 'We received your message',
      body: `Your reference is ${record.reference}. Our support team will respond shortly.`,
      data: { reference: record.reference, contactMessageId: record.id, ticketId },
    });
  }

  // Admin notification (§36).
  await notifyContactAdmins(record.reference, category, name);

  return {
    reference: record.reference,
    id: record.id,
    ticketId,
    status: record.status,
    createdAt: record.created_at,
  };
}

async function notifyContactAdmins(reference: string, category: string, name: string) {
  try {
    const admins = await withTenantContext(contactPlatformContext(), async (dbtx) =>
      dbtx.user.findMany({
        where: { role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } }, account_status: 'ACTIVE' },
        select: { id: true },
        take: 25,
      })
    );
    await Promise.all(
      admins.map((admin) =>
        notify(admin.id, {
          type: 'SYSTEM',
          title: `New contact message (${category})`,
          body: `${name} submitted a contact request — reference ${reference}.`,
          data: { reference, category },
        })
      )
    );
  } catch (e) {
    console.error('[contact] admin notification failed (non-fatal):', (e as Error).message);
  }
}

/** The caller's OWN contact history (§42 customer isolation). */
export async function listOwnContactMessages(userId: number) {
  return withTenantContext(getServiceContext('contact.service'), async (dbtx) =>
    dbtx.contactMessage.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' }, take: 100 })
  );
}

export interface ContactActor {
  userId: number;
  roleName: string;
}

/**
 * Which tenant's messages may this admin see? Pure decision, resolved data.
 *
 * A platform SUPER_ADMIN sees everything. Any other admin is confined to
 * their own tenant: the route allows ADMIN as well as SUPER_ADMIN, and the
 * queue originally ran in a platform-wide context, so a tenant admin could
 * read (and re-status) every other tenant's contact messages (§42).
 */
async function contactTenantScope(actor: ContactActor): Promise<{ platformWide: boolean; tenantId: number | null }> {
  if (actor.roleName === 'SUPER_ADMIN') return { platformWide: true, tenantId: null };
  const row = await withTenantContext(contactPlatformContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: actor.userId }, select: { tenant_id: true } })
  );
  return { platformWide: false, tenantId: row?.tenant_id ?? null };
}

/** Admin queue, scoped to the caller's tenant unless they are a platform SUPER_ADMIN. */
export async function listContactMessages(
  filters: { status?: string; category?: string } = {},
  actor?: ContactActor
) {
  if (!actor) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  const scope = await contactTenantScope(actor);
  return withTenantContext(contactPlatformContext(), async (dbtx) =>
    dbtx.contactMessage.findMany({
      where: {
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.category ? { category: filters.category } : {}),
        ...(scope.platformWide ? {} : { tenant_id: scope.tenantId }),
      },
      orderBy: { created_at: 'desc' },
      take: 200,
    })
  );
}

export const CONTACT_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const;

export async function updateContactStatus(id: number, status: string, actor?: ContactActor) {
  if (!CONTACT_STATUSES.includes(status as (typeof CONTACT_STATUSES)[number])) {
    throw createError(400, 'STATUS_INVALID', 'Unknown contact status');
  }
  if (!actor) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  const scope = await contactTenantScope(actor);
  // Ambient request context, so RLS itself confines the row to the caller's
  // tenant. The explicit tenant_id check below is defence in depth, not the
  // primary control — the database stays the enforcement point.
  return withTenantContext(getServiceContext('contact.service'), async (dbtx) => {
    const existing = await dbtx.contactMessage.findUnique({ where: { id } });
    if (!existing) throw createError(404, 'CONTACT_NOT_FOUND', 'Contact message not found');
    // Same 404 for "not yours" as for "absent" — a cross-tenant admin must
    // not be able to probe which message ids exist.
    if (!scope.platformWide && existing.tenant_id !== scope.tenantId) {
      throw createError(404, 'CONTACT_NOT_FOUND', 'Contact message not found');
    }
    const updated = await dbtx.contactMessage.update({ where: { id }, data: { status } });
    if (existing.user_id) {
      await notify(existing.user_id, {
        type: 'SYSTEM',
        title: `Your support request ${existing.reference} is ${status.toLowerCase().replace('_', ' ')}`,
        data: { reference: existing.reference, status },
      });
    }
    return updated;
  });
}

export { prisma as contactPrisma };
