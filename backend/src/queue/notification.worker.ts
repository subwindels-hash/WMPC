import { Worker, Job } from 'bullmq';
import { PrismaClient, Prisma, NotificationChannel } from '@prisma/client';
import { QUEUES, getRedisConnection, NotificationJobPayload } from './queue.js';
import { sendEmail } from '../utils/email.js';
import { env } from '../config/env.js';

const prisma = new PrismaClient();

// ---- SMS provider abstraction (spec: multi-channel email/in-app/SMS) ----
// Any HTTP SMS provider can be wired here via SMS_API_URL + SMS_API_KEY.
// Falls back to a no-op log in dev when unconfigured.

async function sendSms(phone: string, message: string): Promise<boolean> {
  if (!env.SMS_API_URL || !env.SMS_API_KEY) {
    console.log(`[sms] (dev, no provider) to=${phone} :: ${message}`);
    return true;
  }
  try {
    const res = await fetch(env.SMS_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.SMS_API_KEY}`,
      },
      body: JSON.stringify({
        to: phone,
        from: env.SMS_SENDER,
        message,
      }),
    });
    return res.ok;
  } catch (error) {
    console.error('[sms] send failed:', error);
    return false;
  }
}

// ---- Channel preference resolution ----

interface ChannelPrefs {
  inApp: boolean;
  email: boolean;
  sms: boolean;
}

async function getChannelPrefs(userId: number): Promise<ChannelPrefs> {
  const prefs = await prisma.notificationPreference.findMany({ where: { user_id: userId } });
  const byChannel = new Map(prefs.map((p) => [p.channel, p]));
  const pick = (channel: NotificationChannel, field: 'in_app_enabled' | 'email_enabled' | 'sms_enabled') => {
    const p = byChannel.get(channel);
    return p ? p[field] : true; // default: opted-in
  };
  return {
    inApp: pick('IN_APP', 'in_app_enabled'),
    email: pick('EMAIL', 'email_enabled'),
    sms: pick('SMS', 'sms_enabled'),
  };
}

// ---- Worker ----
// Retry with exponential backoff is configured on the queue (attempts: 5);
// on final failure the job is retained (removeOnFail) as a dead-letter record.

export function startNotificationWorker(): void {
  const worker = new Worker<NotificationJobPayload>(
    QUEUES.notifications,
    async (job: Job<NotificationJobPayload>) => {
      const { userId, type, title, body, data, channels } = job.data;
      const requested = channels?.length ? channels : ['IN_APP', 'EMAIL'];
      const prefs = await getChannelPrefs(userId);

      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) return;

      const results: string[] = [];

      // 1. In-app (always persisted; read by NotificationCenter)
      if (requested.includes('IN_APP') && prefs.inApp) {
        await prisma.notification.create({
          data: {
            user_id: userId,
            type,
            channel: 'IN_APP' as const,
            title,
            body,
            data: (data ?? {}) as Prisma.InputJsonValue,
          },
        });
        results.push('in-app');
      }

      // 2. Email
      if (requested.includes('EMAIL') && prefs.email) {
        const ok = await sendEmail({
          to: user.email,
          subject: title,
          text: body || title,
        });
        if (ok) results.push('email');
      }

      // 3. SMS
      if (requested.includes('SMS') && prefs.sms && user.phone) {
        const ok = await sendSms(user.phone, `${title}${body ? ` — ${body}` : ''}`);
        if (ok) results.push('sms');
      }

      // Audit trail for multi-channel dispatch
      await prisma.auditLog.create({
        data: {
          user_id: userId,
          role: undefined,
          action_type: 'notification_dispatch',
          entity_type: 'notification',
          metadata: {
            type,
            title,
            channels: results,
            jobId: job.id,
            attempts: job.attemptsMade,
          } as Prisma.InputJsonValue,
        },
      });
    },
    { connection: getRedisConnection(), concurrency: 10 }
  );

  worker.on('failed', (job, err) => {
    console.error(`[queue] notification job ${job?.id} failed after retries:`, err.message);
  });

  worker.on('completed', (job) => {
    console.log(`[queue] notification job ${job.id} delivered (${job.returnvalue})`);
  });
}
