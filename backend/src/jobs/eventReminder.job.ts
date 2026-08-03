import { Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { QUEUES, getRedisConnection, EventReminderJobPayload } from '../queue/queue.js';
import { notify } from '../services/notification.service.js';

const prisma = new PrismaClient();

// ---- Step 15 — Event reminders (24h / 2h before start) ----
// Scheduled when an event is published; sends email + in-app reminders
// to every ticket holder (and notifies the waitlist when it's close).

export function startEventWorker(): void {
  const worker = new Worker<EventReminderJobPayload>(
    QUEUES.events,
    async (job: Job<EventReminderJobPayload>) => {
      const { eventId, hoursBefore } = job.data;

      const event = await prisma.event.findUnique({ where: { id: eventId } });
      if (!event || event.status === 'CANCELLED') return { skipped: 'event_unavailable' };

      const purchases = await prisma.ticketPurchase.findMany({
        where: { event_id: eventId, status: { in: ['PAID', 'CHECKED_IN'] } },
        distinct: ['user_id'],
        select: { user_id: true },
      });

      const userCount = new Set(purchases.map((p) => p.user_id)).size;
      for (const purchase of purchases) {
        await notify(purchase.user_id, {
          type: 'EVENT',
          title: `⏰ ${event.title} starts in ${hoursBefore}h`,
          body: `${event.start_time.toLocaleString()} — ${event.location_name || 'Online event'}. See you there!`,
          data: { eventId, hoursBefore },
        });
      }

      // Notify waitlist members there may be last-minute availability
      if (hoursBefore === 24) {
        const waitlist = await prisma.eventWaitlist.findMany({
          where: { event_id: eventId, notified: false },
          select: { id: true, user_id: true },
        });
        for (const w of waitlist) {
          await notify(w.user_id, {
            type: 'EVENT',
            title: `Tickets may be available: ${event.title}`,
            body: 'Check availability now — the event is coming up soon.',
            data: { eventId },
          });
          await prisma.eventWaitlist.update({ where: { id: w.id }, data: { notified: true } });
        }
      }

      return { reminded: userCount };
    },
    { connection: getRedisConnection(), concurrency: 5 }
  );

  worker.on('failed', (job, err) => {
    console.error(`[queue] event reminder job ${job?.id} failed:`, err.message);
  });
}
