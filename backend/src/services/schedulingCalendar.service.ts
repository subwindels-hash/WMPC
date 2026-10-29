import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 19 Step 173 — Scheduling & Calendar Platform
// Appointment scheduling, booking calendars, resource/staff scheduling,
// vendor availability, delivery scheduling, time-zone mgmt, recurring events,
// calendar sync, AI scheduling assistant, capacity planning. Appointment
// Bookings (Step 129 sub-module) reuse this engine — no second calendar.
// ============================================================

export const WEEKDAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

export function hasConflict(a: { start: Date; end: Date }, b: { start: Date; end: Date }): boolean {
  return a.start < b.end && b.start < a.end;
}

export function findFirstFreeSlot(availability: Array<{ start: Date; end: Date }>, durationMin: number, startFrom = new Date()): Date | null {
  const sorted = [...availability].sort((a, b) => a.start.getTime() - b.start.getTime());
  let cursor = new Date(startFrom);
  for (const slot of sorted) {
    if (slot.end <= cursor) continue;
    if (slot.start > cursor) cursor = new Date(slot.start);
    if (slot.end.getTime() - cursor.getTime() >= durationMin * 60000) return new Date(cursor);
  }
  return null;
}

export function isInAvailability(dayOfWeek: number, timeStr: string, avail: Array<{ day_of_week: number; start_time: string; end_time: string }>): boolean {
  return avail.some(a => a.day_of_week === dayOfWeek && timeStr >= a.start_time && timeStr < a.end_time);
}

export function recurringOccurrences(start: Date, frequency: string, interval: number, count: number | null, until: Date | null, max = 20): Date[] {
  const out: Date[] = [];
  const cur = new Date(start);
  const limit = until ?? new Date(start.getTime() + 365 * 86400000);
  while ((count === null || out.length < count) && cur <= limit && out.length < max) {
    out.push(new Date(cur));
    if (frequency === 'DAILY') cur.setDate(cur.getDate() + interval);
    else if (frequency === 'WEEKLY') cur.setDate(cur.getDate() + 7 * interval);
    else if (frequency === 'MONTHLY') cur.setMonth(cur.getMonth() + interval);
    else if (frequency === 'YEARLY') cur.setFullYear(cur.getFullYear() + interval);
    else break;
  }
  return out;
}

export function capacityUtilization(capacity: number, booked: number): { utilizationPct: number; available: number; isFull: boolean } {
  return {
    utilizationPct: capacity ? Math.round((booked / capacity) * 100) : 0,
    available: Math.max(0, capacity - booked),
    isFull: booked >= capacity,
  };
}

export function timezoneConvert(iso: string, fromTz: string, toTz: string): string {
  // Deterministic helper: formats the instant in a named zone via Intl (no external dep)
  const d = new Date(iso);
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: toTz, dateStyle: 'medium', timeStyle: 'short' }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

// ---- Prisma wrappers (CalendarEvent exists in intelligence.service.ts) ----

export async function createResource(name: string, resourceType = 'ROOM', capacity = 1, timezone = 'Africa/Lagos') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('schedulingCalendar.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.calendarResource.create({ data: withTenantId({ name, resource_type: resourceType, capacity, timezone }) });
  });}

export async function listResources(resourceType?: string) {
  const { resolveAdminReadContext } = await import('./admin.service.js');
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.calendarResource.findMany({ where: resourceType ? { resource_type: resourceType } : {}, orderBy: { name: 'asc' } }),
  );
}

export async function upsertAvailability(resourceId: number | undefined, ownerId: number | undefined, dayOfWeek: number, startTime: string, endTime: string, timezone = 'Africa/Lagos') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('schedulingCalendar.service'), async (dbtx) => {
  const prisma = dbtx;

  if (dayOfWeek < 0 || dayOfWeek > 6) throw createError(400, 'INVALID_DAY', 'dayOfWeek 0-6');
  if (startTime >= endTime) throw createError(400, 'INVALID_WINDOW', 'start_time must be < end_time');
  return prisma.calendarAvailability.create({ data: withTenantId({ resource_id: resourceId, owner_id: ownerId, day_of_week: dayOfWeek, start_time: startTime, end_time: endTime, timezone }) });
  });}

export async function listAvailability(resourceId?: number) {
  const { resolveAdminReadContext } = await import('./admin.service.js');
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.calendarAvailability.findMany({ where: resourceId ? { resource_id: resourceId } : {}, orderBy: { day_of_week: 'asc' } }),
  );
}

export async function addRecurringRule(eventId: number, frequency: string, interval = 1, count?: number, until?: Date) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('schedulingCalendar.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.recurringRule.create({ data: withTenantId({ event_id: eventId, frequency, interval, count, until }) });
  });}

export async function createCalendarSync(userId: number, provider: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('schedulingCalendar.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.calendarSync.create({ data: withTenantId({ user_id: userId, provider }) });
  });}

export async function listCalendarSyncs(userId: number) {
  const { resolveUserReadContext } = await import('./admin.service.js');
  return withTenantContext(await resolveUserReadContext(userId), (tx) =>
    tx.calendarSync.findMany({ where: { user_id: userId } }),
  );
}
