import { describe, expect, it } from 'vitest';
import {
  EVENT_TICKET_RETENTION_DAYS,
  CANCELLED_EVENT_TICKET_RETENTION_DAYS,
  addCalendarDays,
  calculateEventTicketRetention,
  evaluateEventTicketCleanupSafety,
  eventTicketCleanupRetryAt,
  isEventTicketCleanupDue,
  normalizeEventTicketCleanupBatchSize,
} from '../src/services/eventTicketRetention.js';

describe('event ticket retention calendar', () => {
  it('schedules 10 October + 30 days for 9 November in the event zone', () => {
    const result = calculateEventTicketRetention({
      status: 'COMPLETED',
      endTime: new Date('2026-10-10T17:00:00.000Z'), // 18:00 in Lagos
      timeZone: 'Africa/Lagos',
    });
    expect(result).toMatchObject({
      policy: 'EVENT_END',
      retentionDays: EVENT_TICKET_RETENTION_DAYS,
      timeZone: 'Africa/Lagos',
      scheduledFor: new Date('2026-11-09T17:00:00.000Z'),
    });
    expect(isEventTicketCleanupDue(result!.scheduledFor, new Date('2026-11-09T16:59:59.999Z'))).toBe(false);
    expect(isEventTicketCleanupDue(result!.scheduledFor, result!.scheduledFor)).toBe(true);
  });

  it('preserves local time rather than adding a fixed 720 hours across DST', () => {
    // Noon EST on 15 February is still noon (now EDT) 30 calendar days later.
    expect(addCalendarDays(new Date('2026-02-15T17:00:00.000Z'), 30, 'America/New_York').toISOString())
      .toBe('2026-03-17T16:00:00.000Z');
  });

  it('moves a nonexistent spring-forward wall time to the safe side of the gap', () => {
    // 02:30 does not exist in New York on 2026-03-08. The result is 03:30
    // EDT, never 01:30 (which would be before the intended wall-clock day/time).
    expect(addCalendarDays(new Date('2026-02-06T07:30:00.000Z'), 30, 'America/New_York').toISOString())
      .toBe('2026-03-08T07:30:00.000Z');
  });

  it('uses the later instant for an ambiguous fall-back wall time', () => {
    expect(addCalendarDays(new Date('2026-10-02T05:30:00.000Z'), 30, 'America/New_York').toISOString())
      .toBe('2026-11-01T06:30:00.000Z');
  });

  it('recomputes from a rescheduled official end instead of the old end', () => {
    const original = calculateEventTicketRetention({
      status: 'PUBLISHED', endTime: new Date('2026-10-10T17:00:00Z'), timeZone: 'Africa/Lagos',
    });
    const rescheduled = calculateEventTicketRetention({
      status: 'PUBLISHED', endTime: new Date('2026-11-20T17:00:00Z'), timeZone: 'Africa/Lagos',
    });
    expect(original!.scheduledFor.toISOString()).toBe('2026-11-09T17:00:00.000Z');
    expect(rescheduled!.scheduledFor.toISOString()).toBe('2026-12-20T17:00:00.000Z');
    expect(rescheduled!.scheduledFor.getTime()).toBeGreaterThan(original!.scheduledFor.getTime());
  });

  it('uses a separate 90-day cancellation anchor and never treats a draft as ended', () => {
    const cancelled = calculateEventTicketRetention({
      status: 'CANCELLED',
      endTime: new Date('2026-05-01T17:00:00Z'),
      cancelledAt: new Date('2026-01-10T17:00:00Z'),
      timeZone: 'Africa/Lagos',
    });
    expect(cancelled).toMatchObject({
      policy: 'EVENT_CANCELLED',
      retentionDays: CANCELLED_EVENT_TICKET_RETENTION_DAYS,
      scheduledFor: new Date('2026-04-10T17:00:00.000Z'),
    });
    expect(calculateEventTicketRetention({
      status: 'DRAFT', endTime: new Date('2020-01-01T00:00:00Z'), timeZone: 'UTC',
    })).toBeNull();
    expect(calculateEventTicketRetention({
      status: 'CANCELLED', endTime: new Date('2026-05-01T17:00:00Z'), timeZone: 'UTC',
    })).toBeNull();
  });

  it('rejects invalid zones rather than deleting at an ambiguous boundary', () => {
    expect(() => addCalendarDays(new Date(), 30, 'Mars/Olympus_Mons')).toThrow('Invalid IANA time zone');
  });
});

describe('event ticket retry and safety policy', () => {
  const now = new Date('2026-11-09T17:00:00.000Z');

  it('uses bounded exponential retries with persisted due timestamps', () => {
    expect(eventTicketCleanupRetryAt(1, now).toISOString()).toBe('2026-11-09T17:01:00.000Z');
    expect(eventTicketCleanupRetryAt(2, now).toISOString()).toBe('2026-11-09T17:02:00.000Z');
    expect(eventTicketCleanupRetryAt(3, now).toISOString()).toBe('2026-11-09T17:04:00.000Z');
    expect(eventTicketCleanupRetryAt(30, now).toISOString()).toBe('2026-11-10T17:00:00.000Z');
  });

  it('defers for unresolved disputes, refunds and settlements', () => {
    for (const signals of [
      { openDisputes: 1 },
      { pendingRefunds: 1 },
      { pendingPayments: 1 },
      { pendingSettlements: 1 },
      { inventoryMismatch: true },
    ]) {
      const block = evaluateEventTicketCleanupSafety(signals, now);
      expect(block).not.toBeNull();
      expect(block!.retryAt.toISOString()).toBe('2026-11-09T23:00:00.000Z');
    }
  });

  it('sleeps until a legal retention deadline when that is the only hold', () => {
    const retentionUntil = new Date('2027-01-01T00:00:00.000Z');
    expect(evaluateEventTicketCleanupSafety({ retentionUntil }, now)).toEqual({
      reasons: ['RETENTION_POLICY'],
      retryAt: retentionUntil,
    });
    expect(evaluateEventTicketCleanupSafety({ retentionUntil: new Date('2026-01-01T00:00:00Z') }, now)).toBeNull();
    expect(evaluateEventTicketCleanupSafety({}, now)).toBeNull();
  });

  it('bounds every discovery/processing batch', () => {
    expect(normalizeEventTicketCleanupBatchSize(1000)).toBe(100);
    expect(normalizeEventTicketCleanupBatchSize(0)).toBe(1);
    expect(normalizeEventTicketCleanupBatchSize(25.9)).toBe(25);
    expect(normalizeEventTicketCleanupBatchSize(Number.NaN, 40)).toBe(40);
  });
});
