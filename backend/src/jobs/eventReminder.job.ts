import { Worker, Job } from 'bullmq';
import { QUEUES } from '../queue/queueNames.js';
import { getRedisConnection } from '../queue/queueConnection.js';
import type { EventReminderJobPayload } from '../queue/queueTypes.js';
import { notify } from '../services/notification.service.js';
import { withTenantContext, getServiceContext } from '../config/database.js';

// ---- Step 15 — Event reminders (24h / 2h before start) ----
// Scheduled when an event is published; sends email + in-app reminders
// to every ticket holder (and notifies the waitlist when it's close).
//
// FORCE-RLS phase 5a (2026-08-12): workers have NO request ALS context.
//  • Cross-tenant discovery reads run under a platform context
//    (platformRole 'SUPER_ADMIN' GUC) so they survive per-domain FORCE
//    flips — a NULL-tenant GUC would hide all tenant-stamped rows.
//  • The waitlist write runs under the event's OWN tenant GUC so
//    WITH CHECK passes after FORCE.
//  • `notify` (Redis enqueue) is never called inside a PG tx.

export function startEventWorker(): Worker<EventReminderJobPayload> {
  const worker = new Worker<EventReminderJobPayload>(
    QUEUES.events,
    async (job: Job<EventReminderJobPayload>) => {
      const { eventId, hoursBefore } = job.data;

      // Discovery reads (event + purchasers) under the platform context.
      const { event, purchases } = await withTenantContext(
        getServiceContext('job.eventReminder', { platformRole: 'SUPER_ADMIN' }),
        async (dbtx) => {
          const found = await dbtx.event.findUnique({ where: { id: eventId } });
          if (!found || found.status === 'CANCELLED') {
            return { event: null, purchases: [] as { user_id: number }[] };
          }
          const rows = await dbtx.ticketPurchase.findMany({
            where: { event_id: eventId, status: { in: ['PAID', 'CHECKED_IN'] } },
            distinct: ['user_id'],
            select: { user_id: true },
          });
          return { event: found, purchases: rows };
        },
      );
      if (!event) return { skipped: 'event_unavailable' };

      const userCount = new Set(purchases.map((p) => p.user_id)).size;
      for (const purchase of purchases) {
        // Redis enqueue — never hold a PG transaction across this call.
        await notify(purchase.user_id, {
          type: 'EVENT',
          title: `⏰ ${event.title} starts in ${hoursBefore}h`,
          body: `${event.start_time.toLocaleString()} — ${event.location_name || 'Online event'}. See you there!`,
          data: { eventId, hoursBefore },
        });
      }

      // Notify waitlist members there may be last-minute availability
      if (hoursBefore === 24) {
        const waitlist = await withTenantContext(
          getServiceContext('job.eventReminder', { platformRole: 'SUPER_ADMIN' }),
          async (dbtx) =>
            dbtx.eventWaitlist.findMany({
              where: { event_id: eventId, notified: false },
              select: { id: true, user_id: true },
            }),
        );
        for (const w of waitlist) {
          await notify(w.user_id, {
            type: 'EVENT',
            title: `Tickets may be available: ${event.title}`,
            body: 'Check availability now — the event is coming up soon.',
            data: { eventId },
          });
          // Flag write under the event's own tenant GUC (row was stamped
          // with the event's tenant when the user joined the waitlist).
          await withTenantContext(
            getServiceContext('job.eventReminder', { tenantId: event.tenant_id ?? null }),
            async (dbtx) =>
              dbtx.eventWaitlist.update({ where: { id: w.id }, data: { notified: true } }),
          );
        }
      }

      return { reminded: userCount };
    },
    { connection: getRedisConnection(), concurrency: 5 }
  );

  worker.on('failed', (job, err) => {
    console.error(`[queue] event reminder job ${job?.id} failed:`, err.message);
  });
  return worker;
}
