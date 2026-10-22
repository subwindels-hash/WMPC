// Pure event-ticket retention rules. No database or runtime imports keep the
// date/zone and safety policy exhaustively testable without infrastructure.

export const EVENT_TICKET_RETENTION_DAYS = 30;
export const CANCELLED_EVENT_TICKET_RETENTION_DAYS = 90;
export const CLEANUP_BLOCKER_RECHECK_MS = 6 * 60 * 60 * 1000;
export const CLEANUP_MAX_RETRY_DELAY_MS = 24 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;
const formatterCache = new Map<string, Intl.DateTimeFormat>();

export interface EventRetentionInput {
  status: string;
  endTime: Date;
  timeZone?: string | null;
  cancelledAt?: Date | null;
}

export interface EventRetentionSchedule {
  policy: 'EVENT_END' | 'EVENT_CANCELLED';
  retentionAnchor: Date;
  retentionDays: number;
  timeZone: string;
  scheduledFor: Date;
}

export type CleanupBlockerReason =
  | 'RETENTION_POLICY'
  | 'OPEN_DISPUTE'
  | 'PENDING_REFUND'
  | 'PENDING_PAYMENT'
  | 'PENDING_SETTLEMENT'
  | 'INVENTORY_RECONCILIATION_REQUIRED';

export interface CleanupSafetySignals {
  retentionUntil?: Date | null;
  openDisputes?: number;
  pendingRefunds?: number;
  pendingPayments?: number;
  pendingSettlements?: number;
  inventoryMismatch?: boolean;
}

export interface CleanupSafetyBlock {
  reasons: CleanupBlockerReason[];
  retryAt: Date;
}

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || timeZone.length > 100) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

function formatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) return cached;
  if (!isValidTimeZone(timeZone)) throw new Error(`Invalid IANA time zone: ${timeZone}`);
  const value = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  formatterCache.set(timeZone, value);
  return value;
}

interface WallClockParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function localParts(date: Date, timeZone: string): WallClockParts {
  const values: Record<string, number> = {};
  for (const part of formatter(timeZone).formatToParts(date)) {
    if (part.type !== 'literal') values[part.type] = Number(part.value);
  }
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second,
  };
}

/** A comparable UTC-shaped number whose fields are the zone's wall clock. */
function wallClockMillis(date: Date, timeZone: string): number {
  const parts = localParts(date, timeZone);
  const value = new Date(0);
  value.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  value.setUTCHours(parts.hour, parts.minute, parts.second, date.getUTCMilliseconds());
  return value.getTime();
}

function zoneOffsetMillis(date: Date, timeZone: string): number {
  return wallClockMillis(date, timeZone) - date.getTime();
}

/**
 * Add local calendar days while preserving the event's local end time.
 *
 * A fixed `30 * 24h` duration is wrong across DST. Conversion considers the
 * offsets on both sides of a transition. For an ambiguous target wall time,
 * the later instant is selected; for a nonexistent wall time, the first safe
 * instant after the gap is selected. Cleanup is therefore never early merely
 * because clocks changed.
 */
export function addCalendarDays(anchor: Date, days: number, timeZone = 'UTC'): Date {
  if (!Number.isInteger(days) || days < 0) throw new Error('Retention days must be a non-negative integer');
  if (!Number.isFinite(anchor.getTime())) throw new Error('Invalid retention anchor');
  const parts = localParts(anchor, timeZone); // also validates the zone
  const target = new Date(0);
  target.setUTCFullYear(parts.year, parts.month - 1, parts.day + days);
  target.setUTCHours(parts.hour, parts.minute, parts.second, anchor.getUTCMilliseconds());
  const targetWallMillis = target.getTime();

  const anchorOffset = zoneOffsetMillis(anchor, timeZone);
  const approximate = targetWallMillis - anchorOffset;
  const offsets = new Set<number>([anchorOffset]);
  for (const instant of [approximate - 2 * DAY_MS, approximate, approximate + 2 * DAY_MS]) {
    offsets.add(zoneOffsetMillis(new Date(instant), timeZone));
  }

  const candidates = [...offsets].map((offset) => targetWallMillis - offset);
  const exact = candidates.filter((instant) => wallClockMillis(new Date(instant), timeZone) === targetWallMillis);
  if (exact.length > 0) return new Date(Math.max(...exact));

  // The local time lies in a DST gap. Choosing the latest nearby candidate
  // lands after the gap (not before the retention boundary).
  return new Date(Math.max(...candidates));
}

/** Null means the event is not in an officially schedulable state (eg DRAFT). */
export function calculateEventTicketRetention(input: EventRetentionInput): EventRetentionSchedule | null {
  const timeZone = input.timeZone || 'UTC';
  if (!isValidTimeZone(timeZone)) throw new Error(`Invalid IANA time zone: ${timeZone}`);

  if (input.status === 'CANCELLED') {
    // Cancellation is not completion. Legacy rows are backfilled by migration;
    // new cancellations always carry an explicit server-side timestamp.
    if (!input.cancelledAt) return null;
    return {
      policy: 'EVENT_CANCELLED',
      retentionAnchor: input.cancelledAt,
      retentionDays: CANCELLED_EVENT_TICKET_RETENTION_DAYS,
      timeZone,
      scheduledFor: addCalendarDays(input.cancelledAt, CANCELLED_EVENT_TICKET_RETENTION_DAYS, timeZone),
    };
  }

  if (!['PUBLISHED', 'LIVE', 'COMPLETED'].includes(input.status)) return null;
  return {
    policy: 'EVENT_END',
    retentionAnchor: input.endTime,
    retentionDays: EVENT_TICKET_RETENTION_DAYS,
    timeZone,
    scheduledFor: addCalendarDays(input.endTime, EVENT_TICKET_RETENTION_DAYS, timeZone),
  };
}

export function isEventTicketCleanupDue(scheduledFor: Date, now: Date): boolean {
  return now.getTime() >= scheduledFor.getTime();
}

/** Persistent exponential backoff, capped at one day. Attempt is one-based. */
export function eventTicketCleanupRetryAt(attemptCount: number, from: Date, baseDelayMs = 60_000): Date {
  const exponent = Math.min(20, Math.max(0, attemptCount - 1));
  const delay = Math.min(CLEANUP_MAX_RETRY_DELAY_MS, baseDelayMs * 2 ** exponent);
  return new Date(from.getTime() + delay);
}

/**
 * Financial/legal holds block destructive work but never public delisting.
 * A retention-only hold can sleep until its exact expiry; operational holds
 * are rechecked periodically because providers and administrators resolve them.
 */
export function evaluateEventTicketCleanupSafety(signals: CleanupSafetySignals, now: Date): CleanupSafetyBlock | null {
  const reasons: CleanupBlockerReason[] = [];
  const retentionActive = signals.retentionUntil && signals.retentionUntil.getTime() > now.getTime();
  if (retentionActive) reasons.push('RETENTION_POLICY');
  if ((signals.openDisputes ?? 0) > 0) reasons.push('OPEN_DISPUTE');
  if ((signals.pendingRefunds ?? 0) > 0) reasons.push('PENDING_REFUND');
  if ((signals.pendingPayments ?? 0) > 0) reasons.push('PENDING_PAYMENT');
  if ((signals.pendingSettlements ?? 0) > 0) reasons.push('PENDING_SETTLEMENT');
  if (signals.inventoryMismatch) reasons.push('INVENTORY_RECONCILIATION_REQUIRED');
  if (reasons.length === 0) return null;

  const operationalHold = reasons.some((reason) => reason !== 'RETENTION_POLICY');
  return {
    reasons,
    retryAt: operationalHold
      ? new Date(now.getTime() + CLEANUP_BLOCKER_RECHECK_MS)
      : new Date(signals.retentionUntil!.getTime()),
  };
}

export function normalizeEventTicketCleanupBatchSize(value: number | undefined, fallback = 50): number {
  const candidate = value ?? fallback;
  if (!Number.isFinite(candidate)) return fallback;
  return Math.min(100, Math.max(1, Math.floor(candidate)));
}
