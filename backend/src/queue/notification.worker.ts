import { Worker, Job } from 'bullmq';
import { Prisma, NotificationChannel } from '@prisma/client';
import { QUEUES } from './queueNames.js';
import { getRedisConnection } from './queueConnection.js';
import type { NotificationJobPayload } from './notificationQueue.js';
import { discardJob, classifyFailedJob, recordJobCompleted } from './jobOutcome.js';
import { renderTemplate, sendEmail } from '../utils/email.js';
import { env } from '../config/env.js';
import { withTenantContext, getServiceContext, tenantContextStorage } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { maskPhone, redactError } from '../utils/redact.js';
import { appendRealtimeEvent } from '../services/realtimeEvent.service.js';

// ------------------------------------------------------------------
// FORCE-RLS phase 5a (2026-08-12): queue workers have NO request ALS
// context. Reads that resolve the recipient across tenants run under a
// platform context (platformRole 'SUPER_ADMIN' GUC); row writes run
// under the recipient's own tenant GUC so WITH CHECK passes after the
// per-domain FORCE flips. Email/SMS network calls are NEVER made while
// holding a PG transaction.
// ------------------------------------------------------------------

// ---- SMS provider abstraction (spec: multi-channel email/in-app/SMS) ----
// Any HTTP SMS provider can be wired here via SMS_API_URL + SMS_API_KEY.
// Falls back to a no-op log in dev when unconfigured.

async function sendSms(phone: string, message: string): Promise<boolean> {
  if (!env.SMS_API_URL || !env.SMS_API_KEY) {
    // This used to log the number and the full message body and then
    // `return true`. Two defects in three lines:
    //
    //  1. SMS_API_URL/SMS_API_KEY are optional in EVERY environment, so a
    //     production deploy that forgot them took this branch. The caller
    //     pushed 'sms' onto the delivered channels and the audit log
    //     recorded a dispatch. Password resets, verification codes and
    //     order updates were dropped while the evidence said delivered —
    //     the same failure as marking an erasure complete without erasing.
    //  2. The message body is exactly where one-time codes live, so the
    //     credential was written to stdout alongside the number.
    //
    // Unconfigured is now a failure in production, and the dev sink logs a
    // masked number and the message LENGTH, never its contents.
    if (env.NODE_ENV === 'production') {
      console.error('[sms] no provider configured — message not sent (set SMS_API_URL and SMS_API_KEY)');
      return false;
    }
    console.log(`[sms] (dev, no provider) to=${maskPhone(phone)} :: ${message.length} chars`);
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
    console.error('[sms] send failed:', redactError(error));
    return false;
  }
}

// ---- Channel preference resolution ----

interface ChannelPrefs {
  inApp: boolean;
  email: boolean;
  sms: boolean;
  push: boolean;
}

async function getChannelPrefs(userId: number): Promise<ChannelPrefs> {
  // Preferences are read by user_id across tenants → platform-scoped read.
  const prefs = await withTenantContext(
    getServiceContext('worker.notification', { platformRole: 'SUPER_ADMIN' }),
    async (dbtx) => dbtx.notificationPreference.findMany({ where: { user_id: userId } }),
  );
  const byChannel = new Map(prefs.map((p) => [p.channel, p]));
  const pick = (channel: NotificationChannel, field: 'in_app_enabled' | 'email_enabled' | 'sms_enabled') => {
    const p = byChannel.get(channel);
    return p ? p[field] : true; // default: opted-in
  };
  return {
    inApp: pick('IN_APP', 'in_app_enabled'),
    email: pick('EMAIL', 'email_enabled'),
    sms: pick('SMS', 'sms_enabled'),
    push: pick('PUSH', 'in_app_enabled'),
  };
}

// ---- Worker ----
// Retry with exponential backoff is configured on the queue (attempts: 5);
// on final failure the job is retained (removeOnFail) as a dead-letter record.

/** Format an order amount in the currency the order was placed in. */
function formatOrderAmount(amount: unknown, currency: string | null | undefined): string {
  const numeric = Number(amount);
  const code = (currency || 'NGN').toUpperCase();
  if (!Number.isFinite(numeric)) return '—';
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: code, minimumFractionDigits: 2 }).format(numeric);
  } catch {
    return `${code} ${numeric.toFixed(2)}`;
  }
}

export function startNotificationWorker(): Worker<NotificationJobPayload> {
  return tenantContextStorage.run(undefined as unknown as RequestContext, () => {
  const worker = new Worker<NotificationJobPayload>(
    QUEUES.notifications,
    async (job: Job<NotificationJobPayload>) =>
      tenantContextStorage.run(undefined as unknown as RequestContext, async () => {
      const { userId, type, title, body, data, channels } = job.data;
      // Malformed payloads can never succeed: discard, do not retry.
      if (!Number.isInteger(userId) || userId <= 0 || typeof title !== 'string' || title.length === 0 || typeof type !== 'string') {
        throw discardJob(QUEUES.notifications, job, 'malformed_payload', {
          userIdType: typeof userId,
          hasTitle: typeof title === 'string' && title.length > 0,
          hasType: typeof type === 'string',
        });
      }
      const requested = channels?.length ? channels : ['IN_APP', 'EMAIL', 'PUSH'];
      const prefs = await getChannelPrefs(userId);

      // Recipient resolution spans tenants → platform-scoped read.
      const user = await withTenantContext(
        getServiceContext('worker.notification', { platformRole: 'SUPER_ADMIN' }),
        async (dbtx) =>
          dbtx.user.findUnique({
            where: { id: userId },
            select: { id: true, tenant_id: true, first_name: true, last_name: true, email: true, phone: true },
          }),
      );
      // Recipient missing (deleted, or a job from another environment). Retrying
      // cannot create the user, so the job is discarded loudly, not completed.
      if (!user) {
        throw discardJob(QUEUES.notifications, job, 'recipient_not_found', { userId, type });
      }

      const results: string[] = [];

      // Channels that were requested and attempted but did not go out. The

      // audit row used to record only successes, so a total delivery failure

      // and a successful dispatch produced the same evidence: an empty or

      // partial `channels` list with nothing saying anything was attempted.

      const failed: string[] = [];

      // 1. In-app (always persisted; read by NotificationCenter)
      const dedupeKey = String(
        (data as Record<string, unknown> | undefined)?.eventKey ??
          (data as Record<string, unknown> | undefined)?.idempotencyKey ??
          (data as Record<string, unknown> | undefined)?.dedupeKey ??
          (data as Record<string, unknown> | undefined)?._dedupeKey ??
          `job:${job.id}`,
      );
      if (requested.includes('IN_APP') && prefs.inApp) {
        // Write under the recipient's own tenant GUC. Deduplicate by eventKey /
        // jobId so worker retries and duplicate event dispatches never insert
        // duplicate IN_APP notification rows.
        await withTenantContext(
          getServiceContext('worker.notification', { tenantId: user.tenant_id ?? null }),
          async (dbtx) => {
            const prisma = dbtx;
            // Serialize concurrent worker deliveries for the same (userId, type, dedupeKey)
            // so findFirst + create cannot race under BullMQ concurrency or multiple replicas.
            await prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${userId}:${type}:${dedupeKey}`}))`;
            const existing = await prisma.notification.findFirst({
              where: {
                user_id: userId,
                type,
                channel: 'IN_APP',
                data: { path: ['_dedupeKey'], equals: dedupeKey },
              },
              select: { id: true },
            });
            if (!existing) {
              const created = await prisma.notification.create({
                data: {
                  tenant_id: user.tenant_id ?? undefined,
                  user_id: userId,
                  type,
                  channel: 'IN_APP' as const,
                  title,
                  body,
                  data: { ...(data ?? {}), _dedupeKey: dedupeKey } as Prisma.InputJsonValue,
                },
              });
              await appendRealtimeEvent(prisma, {
                eventType: 'notification.created', entityType: 'notification', entityId: created.id,
                userIds: [userId], payload: { version: created.created_at.toISOString() },
              });
            }
          },
        );
        results.push('in-app');
      }

      // 2. Email — Deep Batch 2 (Session 6): render through the DB-backed
      // EmailTemplate system for the transactional templates it defines
      // (order_confirmation / payout_processed), falling back to the raw
      // title/body when a template is absent, mismatched, or fails.
      if (requested.includes('EMAIL') && prefs.email) {
        let subject = title;
        let text = body || title;
        try {
          const { renderNamedTemplate } = await import('../services/emailTemplate.service.js');
          const payload = (data ?? {}) as Record<string, unknown>;
          if (type === 'ORDER' && typeof payload.orderId === 'number') {
            const order = await withTenantContext(
              getServiceContext('worker.notification', { platformRole: 'SUPER_ADMIN' }),
              async (dbtx) =>
                dbtx.order.findUnique({
                  where: { id: payload.orderId as number },
                  select: { order_number: true, total_amount: true, currency: true },
                }),
            );
            if (order) {
              const rendered = await renderNamedTemplate('order_confirmation', {
                first_name: user.first_name ?? 'Customer',
                order_number: order.order_number,
                // The order's own (transaction) currency — never a hardcoded
                // one, so a receipt can never claim a currency the charge was
                // not made in.
                total: formatOrderAmount(order.total_amount, order.currency),
              });
              subject = rendered.subject;
              text = rendered.body;
            }
          } else if (type === 'WALLET' && payload.kind === 'payout') {
            const rendered = await renderNamedTemplate('payout_processed', {
              first_name: user.first_name ?? 'Vendor',
              amount: String(payload.amount ?? ''),
            });
            subject = rendered.subject;
            text = rendered.body;
          }
        } catch (tplErr) {
          console.error('[notify-worker] template render failed, sending raw body:', (tplErr as Error).message);
        }
        const newsletterHtml = typeof (data as Record<string, unknown> | undefined)?.newsletterHtml === 'string'
          ? renderTemplate(String((data as Record<string, unknown>).newsletterHtml), {
              first_name: user.first_name ?? 'WMPC member',
              last_name: user.last_name ?? '',
              email: user.email,
              unsubscribe_url: `${env.FRONTEND_URL.replace(/\/$/, '')}/profile#newsletter`,
            })
          : undefined;
        const ok = await sendEmail({
          to: user.email,
          subject: renderTemplate(subject, { first_name: user.first_name ?? 'WMPC member', last_name: user.last_name ?? '', email: user.email }),
          text: renderTemplate(text, { first_name: user.first_name ?? 'WMPC member', last_name: user.last_name ?? '', email: user.email }),
          html: newsletterHtml,
        });
        if (ok) results.push('email');
        else failed.push('email');
      }

      // 3. SMS
      if (requested.includes('SMS') && prefs.sms && user.phone) {
        const ok = await sendSms(user.phone, `${title}${body ? ` — ${body}` : ''}`);
        if (ok) results.push('sms');
        else failed.push('sms');
      }

      // 4. Web Push & Mobile Expo Push
      if (requested.includes('PUSH') && prefs.push) {
        try {
          const { dispatchPushToUser } = await import('../services/notification.service.js');
          const pushRes = await dispatchPushToUser(userId, {
            title,
            body,
            data: { ...(data ?? {}), type },
          });
          if (pushRes.deliveredCount > 0) results.push('push');
          else if (pushRes.attemptedCount > 0) failed.push('push');
        } catch {
          failed.push('push');
        }
      }

      // Audit trail for multi-channel dispatch. Explicit tenant stamp:
      // queue workers have no request ALS context — attribute from the
      // recipient user's tenant (same source as the notification row above).
      // Written under the recipient's own tenant GUC.
      await withTenantContext(
        getServiceContext('worker.notification', { tenantId: user.tenant_id ?? null }),
        async (dbtx) => {
          const prisma = dbtx;
          await prisma.auditLog.create({
            data: {
              tenant_id: user.tenant_id ?? undefined,
              user_id: userId,
              role: undefined,
              action_type: 'notification_dispatch',
              entity_type: 'notification',
              metadata: {
                type,
                title,
                channels: results,
                failedChannels: failed,
                jobId: job.id,
                attempts: job.attemptsMade,
              } as Prisma.InputJsonValue,
            },
          });
        },
      );
      return results;
      }),
    { connection: getRedisConnection(), concurrency: 10 }
  );

  worker.on('failed', (job, err) => {
    classifyFailedJob(QUEUES.notifications, job, err);
    console.error(`[queue] notification job ${job?.id} failed (attempt ${job?.attemptsMade ?? '?'}):`, redactError(err));
  });

  worker.on('completed', (job) => {
    recordJobCompleted(QUEUES.notifications);
    console.log(`[queue] notification job ${job.id} delivered (${job.returnvalue})`);
  });
  return worker;
  });
}
