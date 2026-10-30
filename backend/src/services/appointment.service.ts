import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 34 (2026-08-12) — Appointments / bookings read posture.
// Vendor calendars + the customer's upcoming bookings are USER-owned
// rows served to header-less clients (mobile, API). Reads resolve the
// caller's OWN tenant (record-derived via authIdentityContext,
// module-12 doctrine) — a NULL GUC would return zero rows post-FORCE
// and the booking UI would silently empty.
// ------------------------------------------------------------------
export function appointmentUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'appointment.user',
    requestId: undefined,
  };
}

export async function resolveAppointmentUserTenant(userId: number): Promise<number | null> {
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

// ============================================================
// Session 14 Step 129 — Appointment Bookings (deep)
// Calendar integration (Google/Outlook/Apple via Step 173 abstraction),
// availability, time slots, buffer times, timezone handling, reschedule/cancel, reminders
// Reuses Notification Center (Step 152) & Scheduling/Calendar platform (Step 174).
// Pure helpers: conflict detection, slot within availability.
// ============================================================

export interface AvailabilityRule {
  days: number[]; // 0=Sun, 1=Mon etc.
  slots: string[]; // ["09:00","10:00"]
  buffer_min: number;
}

export function slotWithinAvailability(slot: Date, availability: AvailabilityRule): boolean {
  const day = slot.getDay();
  if (!availability.days.includes(day)) return false;
  const hhmm = slot.toISOString().slice(11, 16); // UTC HH:MM — simplified
  // For simplicity: check exact slot string match
  return availability.slots.includes(hhmm);
}

export function detectAppointmentConflict(existing: Array<{ slot_start: Date; slot_end: Date }>, candidate: { slot_start: Date; slot_end: Date }): boolean {
  const cs = candidate.slot_start.getTime();
  const ce = candidate.slot_end.getTime();
  return existing.some(e => {
    const es = new Date(e.slot_start).getTime();
    const ee = new Date(e.slot_end).getTime();
    return cs < ee && ce > es; // overlap
  });
}

export function generateSlotsForDay(date: Date, availability: AvailabilityRule, durationMin = 60): Array<{ start: Date; end: Date }> {
  const slots: Array<{ start: Date; end: Date }> = [];
  for (const timeStr of availability.slots) {
    const [h, m] = timeStr.split(':').map(Number);
    const start = new Date(date);
    start.setHours(h, m, 0, 0);
    const end = new Date(start.getTime() + durationMin * 60_000 + availability.buffer_min * 60_000);
    slots.push({ start, end });
  }
  return slots;
}

export async function listVendorAppointments(vendorId: number, productId?: number) {
  // Module 34 — the vendor's OWN appointments under the vendor's OWN tenant.
  return withTenantContext(appointmentUserContext(await resolveAppointmentUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appointment.findMany({
      where: { vendor_id: vendorId, ...(productId ? { product_id: productId } : {}) },
      orderBy: { slot_start: 'asc' },
      take: 100,
    });
  });
}

export async function bookAppointment(input: { productId: number; vendorId?: number; customerId: number; slotStart: Date; slotEnd: Date; timezone?: string; notes?: string; meetingUrl?: string; orderId?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appointment.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
  if (product.product_type !== 'BOOKING' && product.product_type !== 'SERVICE') throw createError(400, 'TYPE_MISMATCH', 'Product must be BOOKING or SERVICE type');

  // The vendor IS the product's owner. A caller-supplied vendorId used to be
  // written straight into the appointment without ever being compared to
  // product.vendor_id, so a booking could be attributed to a vendor who does
  // not own the product — and the availability/conflict check then ran against
  // that wrong vendor's calendar. The product is authoritative; a conflicting
  // vendorId is rejected instead of silently accepted.
  const vendorId = product.vendor_id;
  if (input.vendorId != null && input.vendorId !== vendorId) {
    throw createError(400, 'VENDOR_MISMATCH', 'The product is not owned by the supplied vendor');
  }

  // Check conflict for vendor
  const existing = await prisma.appointment.findMany({
    where: { vendor_id: vendorId, status: { notIn: ['CANCELLED'] }, slot_start: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  });

  if (detectAppointmentConflict(existing, { slot_start: input.slotStart, slot_end: input.slotEnd })) {
    throw createError(409, 'CONFLICT', 'Time slot already booked');
  }

  // Check max per slot for booking product
  const bookingExt = await prisma.bookingProduct.findUnique({ where: { product_id: input.productId } });
  if (bookingExt) {
    const overlapping = await prisma.appointment.count({
      where: { product_id: input.productId, slot_start: input.slotStart, status: { notIn: ['CANCELLED'] } },
    });
    if (overlapping >= bookingExt.max_per_slot) throw createError(409, 'SLOT_FULL', 'This slot is fully booked');
  }

  return prisma.appointment.create({
    data: withTenantId({
      product_id: input.productId,
      vendor_id: vendorId,
      customer_id: input.customerId,
      order_id: input.orderId ?? null,
      slot_start: input.slotStart,
      slot_end: input.slotEnd,
      timezone: input.timezone ?? 'Africa/Lagos',
      notes: input.notes,
      meeting_url: input.meetingUrl,
    }),
  });
  });}

export async function rescheduleAppointment(appointmentId: number, actorId: number, newStart: Date, newEnd: Date) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appointment.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.appointment.findUnique({ where: { id: appointmentId } });
  if (!existing) throw createError(404, 'NOT_FOUND', 'Appointment not found');
  if (existing.customer_id !== actorId && existing.vendor_id !== actorId) throw createError(403, 'FORBIDDEN', 'Not your appointment');

  const vendorAppointments = await prisma.appointment.findMany({
    where: { vendor_id: existing.vendor_id, id: { not: appointmentId }, status: { notIn: ['CANCELLED'] } },
  });
  if (detectAppointmentConflict(vendorAppointments, { slot_start: newStart, slot_end: newEnd })) {
    throw createError(409, 'CONFLICT', 'New slot conflicts');
  }

  return prisma.appointment.update({
    where: { id: appointmentId },
    data: { slot_start: newStart, slot_end: newEnd, status: 'RESCHEDULED' },
  });
  });}

export async function cancelAppointment(appointmentId: number, actorId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appointment.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.appointment.findUnique({ where: { id: appointmentId } });
  if (!existing) throw createError(404, 'NOT_FOUND', 'Appointment not found');
  if (existing.customer_id !== actorId && existing.vendor_id !== actorId) throw createError(403, 'FORBIDDEN', 'Not your appointment');
  return prisma.appointment.update({ where: { id: appointmentId }, data: { status: 'CANCELLED' } });
  });}

export async function upcomingForUser(userId: number) {
  // Module 34 — the customer's OWN upcoming bookings under the customer's OWN tenant.
  return withTenantContext(appointmentUserContext(await resolveAppointmentUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appointment.findMany({
      where: { customer_id: userId, slot_start: { gte: new Date() }, status: { notIn: ['CANCELLED'] } },
      orderBy: { slot_start: 'asc' },
      include: { product: { select: { name: true } } },
    });
  });
}
