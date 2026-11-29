import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { PrismaClient, NotificationType, NotificationChannel } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { getNotificationQueue, type NotificationJobPayload } from '../queue/notificationQueue.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ---- Enqueue multi-channel notification (fire-and-forget via BullMQ) ----


// ------------------------------------------------------------------
// Module 18 (2026-08-12) — Notification read posture.
// The inbox is USER-owned data served to header-less clients (mobile,
// API, socket). Post-FORCE a NULL-GUC read returns zero rows — the
// inbox would silently empty. Reads resolve the caller's OWN tenant
// (record-derived via authIdentityContext, module-12 doctrine) and run
// under notificationUserContext(<user.tenant_id>).
// ------------------------------------------------------------------
export function notificationUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'notification.user',
    requestId: undefined,
  };
}

export async function resolveNotificationUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

export async function notify(
  userId: number,
  input: {
    type: NotificationType;
    title: string;
    body?: string;
    data?: Record<string, unknown>;
    channels?: NotificationChannel[];
  }
): Promise<void> {
  const payload: NotificationJobPayload = {
    userId,
    type: input.type,
    title: input.title,
    body: input.body,
    data: input.data,
    channels: input.channels,
  };
  // Session 36 — notifications are best-effort by doctrine: a queue outage (or
  // an absent Redis) must never roll back the business action that produced the
  // notification (order payment, subscription activation, entitlement grant).
  // Guarded around BOTH construction (Bull connects eagerly and throws when
  // Redis is absent) and the async enqueue.
  const rawEventKey =
    input.data?.eventKey ??
    input.data?.idempotencyKey ??
    input.data?.dedupeKey;
  let enqueuedToBull = false;
  try {
    const queue = getNotificationQueue();
    const enqueuePromise =
      rawEventKey != null && String(rawEventKey).trim().length > 0
        ? queue.add(`notify-${userId}-${Date.now()}`, payload, {
            jobId: `notify-${userId}-${String(rawEventKey).replace(/:/g, '_')}`,
          })
        : queue.add(`notify-${userId}-${Date.now()}`, payload);
    let timeoutHandle: NodeJS.Timeout | undefined;
    const timeoutGuard = new Promise<'TIMEOUT'>((resolve) => {
      timeoutHandle = setTimeout(() => resolve('TIMEOUT'), 400);
      timeoutHandle.unref?.();
    });
    const outcome = await Promise.race([
      enqueuePromise.then(() => 'ENQUEUED' as const).catch((e) => {
        console.error('[notify] queue enqueue failed (non-fatal):', (e as Error).message);
        return 'FAILED' as const;
      }),
      timeoutGuard,
    ]);
    if (timeoutHandle) clearTimeout(timeoutHandle);
    // ioredis' offline queue accepts `add()` while Redis is unreachable and
    // resolves optimistically. Treating that as delivered silently dropped the
    // notification whenever the worker/Redis was down, so only a genuinely
    // connected queue counts — otherwise the direct database fallback below
    // persists the in-app row.
    const queueClient = (queue as unknown as { client?: { status?: string } }).client;
    const queueConnected = queueClient ? queueClient.status === 'ready' : true;
    enqueuedToBull = outcome === 'ENQUEUED' && queueConnected;
  } catch (e) {
    console.error('[notify] queue unavailable (non-fatal):', (e as Error).message);
  }

  // Fallback when Redis/BullMQ is offline: persist the in-app notification row
  // directly in PostgreSQL so customer notifications are never lost or hung.
  //
  // IMPORTANT: the fallback runs in a FRESH transaction, never the caller's
  // ambient one. This block is documented "best-effort; never blocks delivery",
  // but a caught SQL error inside a SHARED Postgres transaction leaves that
  // transaction aborted (25P02) — silently poisoning the surrounding business
  // action (settlement dispatch, order payment, entitlement grant). A failed
  // notification insert must roll back only its own transaction.
  if (!enqueuedToBull && (!input.channels || input.channels.includes('IN_APP'))) {
    try {
      const tenantId = await resolveNotificationUserTenant(userId);
      // Two separate transactions: the notification row must survive even if
      // the realtime fan-out fails. Sharing one transaction meant a failing
      // realtime event aborted the INSERT and the notification disappeared.
      const created = await withFreshTenantContext(notificationUserContext(tenantId), (dbtx) =>
        dbtx.notification.create({
          data: {
            tenant_id: tenantId,
            user_id: userId,
            type: input.type,
            channel: 'IN_APP',
            title: input.title,
            body: input.body ?? '',
            data: (input.data ?? {}) as never,
          },
          select: { id: true, created_at: true },
        }),
      );
      try {
        await withFreshTenantContext(notificationUserContext(tenantId), (dbtx) =>
          appendRealtimeEvent(dbtx, {
            eventType: 'notification.created', entityType: 'notification', entityId: created.id,
            userIds: [userId], payload: { version: created.created_at.toISOString() },
          }),
        );
      } catch {
        /* realtime fan-out is best-effort */
      }
    } catch {
      /* best-effort fallback */
    }
  }

  if (!enqueuedToBull && (!input.channels || input.channels.includes('PUSH'))) {
    try {
      await dispatchPushToUser(userId, {
        title: input.title,
        body: input.body,
        data: { ...(input.data ?? {}), type: input.type },
      });
    } catch {
      /* push fallback is best-effort */
    }
  }

  // Session 16 Deep Batch 2 (Step 152 v4.7): every notification is attached to
  // its owning entity's unified communication timeline (Customer/Vendor/Order/
  // Ticket/Case/Workflow). Previously appendTimeline existed with no producers
  // — the timeline was always empty. Best-effort; never blocks delivery.
  try {
    const entityType = input.data?.entityType as string | undefined;
    const entityId = input.data?.entityId != null ? Number(input.data.entityId) : undefined;
    if (entityType && entityId != null && Number.isFinite(entityId)) {
      const { appendTimeline } = await import('./notificationCenter.service.js');
      // Same isolation as the fallback above: a timeline write must never
      // abort the caller's ambient transaction (best-effort, non-fatal).
      await withFreshTenantContext(
        notificationUserContext(await resolveNotificationUserTenant(userId)),
        () => appendTimeline(entityType, entityId, {
          channel: (input.channels?.[0] ?? 'IN_APP').toLowerCase(),
          sender: 'system',
          receiver: String(userId),
          message: input.title,
          status: 'SENT',
        }),
      );
    }
  } catch { /* non-fatal */ }
}

// ---- In-app notification center ----

export async function getMyNotifications(userId: number, query: { page?: number; limit?: number; unreadOnly?: boolean; type?: string; archived?: boolean }) {
  // Module 18 — user-owned inbox read under the caller's OWN tenant.
  return withTenantContext(notificationUserContext(await resolveNotificationUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where = {
      user_id: userId,
      ...(query.unreadOnly ? { read_at: null } : {}),
      ...(query.type ? { type: query.type as NotificationType } : {}),
      archived: query.archived === true,
    };

    const [items, total, unread] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { user_id: userId, read_at: null } }),
    ]);

    return {
      items,
      unread,
      meta: paginationMeta(page, limit, total),
    };
  });
}

export async function markNotificationRead(userId: number, notificationId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notification.service'), async (dbtx) => {
  const prisma = dbtx;

  const notification = await prisma.notification.findFirst({
    where: { id: notificationId, user_id: userId },
  });
  if (!notification) throw createError(404, 'NOT_FOUND', 'Notification not found');
  if (!notification.read_at) {
    await prisma.notification.update({
      where: { id: notificationId },
      data: { read_at: new Date() },
    });
  }
  return prisma.notification.findUniqueOrThrow({ where: { id: notificationId } });
  });}

export async function markAllNotificationsRead(userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notification.service'), async (dbtx) => {
  const prisma = dbtx;

  const result = await prisma.notification.updateMany({
    where: { user_id: userId, read_at: null },
    data: { read_at: new Date() },
  });
  return { updated: result.count };
  });}

export async function deleteNotification(userId: number, notificationId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notification.service'), async (dbtx) => {
  const prisma = dbtx;

  const notification = await prisma.notification.findFirst({
    where: { id: notificationId, user_id: userId },
  });
  if (!notification) throw createError(404, 'NOT_FOUND', 'Notification not found');
  await prisma.notification.delete({ where: { id: notificationId } });
  return { deleted: true };
  });}


export async function archiveNotification(userId: number, notificationId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notification.service'), async (dbtx) => {
  const prisma = dbtx;

  const notification = await prisma.notification.findFirst({ where: { id: notificationId, user_id: userId } });
  if (!notification) throw createError(404, 'NOT_FOUND', 'Notification not found');
  return prisma.notification.update({ where: { id: notificationId }, data: { archived: true, read_at: notification.read_at ?? new Date() } });
  });}

export async function archiveAllNotifications(userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notification.service'), async (dbtx) => {
  const prisma = dbtx;

  const result = await prisma.notification.updateMany({ where: { user_id: userId, archived: false }, data: { archived: true, read_at: new Date() } });
  return { updated: result.count };
  });}

export async function unarchiveNotification(userId: number, notificationId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notification.service'), async (dbtx) => {
  const prisma = dbtx;

  const notification = await prisma.notification.findFirst({ where: { id: notificationId, user_id: userId } });
  if (!notification) throw createError(404, 'NOT_FOUND', 'Notification not found');
  return prisma.notification.update({ where: { id: notificationId }, data: { archived: false } });
  });}

export async function getNotificationHistory(userId: number, query: { page?: number; limit?: number; type?: string }) {
  return getMyNotifications(userId, { ...query, archived: false });
}

// ---- Notification preferences ----

export async function getMyPreferences(userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notification.service'), async (dbtx) => {
  const prisma = dbtx;

  const prefs = await prisma.notificationPreference.findMany({ where: { user_id: userId } });
  const channels: NotificationChannel[] = ['IN_APP', 'EMAIL', 'SMS', 'PUSH'];
  // Ensure a row exists per channel so the UI has a complete shape
  for (const channel of channels) {
    if (!prefs.some((p) => p.channel === channel)) {
      await prisma.notificationPreference.upsert({
        where: { user_id_channel: { user_id: userId, channel } },
        update: {},
        create: { user_id: userId, channel },
      });
    }
  }
  return prisma.notificationPreference.findMany({ where: { user_id: userId } });
  });}

export async function updateMyPreference(userId: number, channel: NotificationChannel, data: {
  inAppEnabled?: boolean;
  emailEnabled?: boolean;
  smsEnabled?: boolean;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notification.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!['IN_APP', 'EMAIL', 'SMS', 'PUSH'].includes(channel)) {
    throw createError(400, 'INVALID_CHANNEL', 'Channel must be IN_APP, EMAIL, SMS or PUSH');
  }
  return prisma.notificationPreference.upsert({
    where: { user_id_channel: { user_id: userId, channel } },
    update: {
      ...(data.inAppEnabled !== undefined ? { in_app_enabled: data.inAppEnabled } : {}),
      ...(data.emailEnabled !== undefined ? { email_enabled: data.emailEnabled } : {}),
      ...(data.smsEnabled !== undefined ? { sms_enabled: data.smsEnabled } : {}),
    },
    create: {
      user_id: userId,
      channel,
      in_app_enabled: data.inAppEnabled ?? true,
      email_enabled: data.emailEnabled ?? true,
      sms_enabled: data.smsEnabled ?? false,
    },
  });
  });}

// ---- Web Push & Mobile Push Subscriptions ----

export async function getPushPublicKey() {
  const { resolveVapidKeys } = await import('../utils/webPushCrypto.js');
  const vapid = resolveVapidKeys();
  return {
    publicKey: vapid.publicKey,
    ephemeral: vapid.ephemeral,
    supportedPlatforms: ['WEB_PUSH', 'EXPO_IOS', 'EXPO_ANDROID'],
  };
}

export async function listMyPushSubscriptions(userId: number) {
  const tenantId = await resolveNotificationUserTenant(userId);
  return withTenantContext(notificationUserContext(tenantId), async (dbtx) =>
    dbtx.pushSubscription.findMany({
      where: { user_id: userId, is_active: true },
      orderBy: { updated_at: 'desc' },
      select: {
        id: true,
        platform: true,
        endpoint: true,
        device_label: true,
        is_active: true,
        last_delivered_at: true,
        created_at: true,
        updated_at: true,
      },
    }),
  );
}

export async function registerPushSubscription(
  userId: number,
  input: {
    platform?: 'WEB_PUSH' | 'EXPO_IOS' | 'EXPO_ANDROID';
    endpoint: string;
    p256dhKey?: string;
    authKey?: string;
    deviceLabel?: string;
  },
) {
  const platform = input.platform ?? 'WEB_PUSH';
  const endpoint = input.endpoint.trim();
  if (!endpoint) throw createError(400, 'INVALID_ENDPOINT', 'Push subscription endpoint is required');

  if (platform === 'WEB_PUSH') {
    if (!input.p256dhKey || !input.authKey) {
      throw createError(400, 'INVALID_WEB_PUSH_KEYS', 'Web Push subscriptions require p256dh and auth keys');
    }
  } else if (!/^ExponentPushToken\[.+\]$|^ExpoPushToken\[.+\]$/.test(endpoint)) {
    throw createError(400, 'INVALID_EXPO_TOKEN', 'Invalid Expo push token format');
  }

  const tenantId = await resolveNotificationUserTenant(userId);
  return withTenantContext(notificationUserContext(tenantId), async (dbtx) => {
    const saved = await dbtx.pushSubscription.upsert({
      where: { user_id_endpoint: { user_id: userId, endpoint } },
      update: {
        platform,
        p256dh_key: input.p256dhKey ?? null,
        auth_key: input.authKey ?? null,
        device_label: input.deviceLabel?.trim() || null,
        is_active: true,
      },
      create: {
        tenant_id: tenantId,
        user_id: userId,
        platform,
        endpoint,
        p256dh_key: input.p256dhKey ?? null,
        auth_key: input.authKey ?? null,
        device_label: input.deviceLabel?.trim() || null,
        is_active: true,
      },
    });
    await dbtx.notificationPreference.upsert({
      where: { user_id_channel: { user_id: userId, channel: 'PUSH' } },
      update: { in_app_enabled: true },
      create: { tenant_id: tenantId, user_id: userId, channel: 'PUSH', in_app_enabled: true },
    });
    return {
      id: saved.id,
      platform: saved.platform,
      endpoint: saved.endpoint,
      deviceLabel: saved.device_label,
      isActive: saved.is_active,
      createdAt: saved.created_at,
    };
  });
}

export async function removePushSubscription(userId: number, subscriptionId: number) {
  const tenantId = await resolveNotificationUserTenant(userId);
  return withTenantContext(notificationUserContext(tenantId), async (dbtx) => {
    const row = await dbtx.pushSubscription.findFirst({
      where: { id: subscriptionId, user_id: userId },
    });
    if (!row) throw createError(404, 'NOT_FOUND', 'Push subscription not found');
    await dbtx.pushSubscription.update({
      where: { id: subscriptionId },
      data: { is_active: false },
    });
    return { removed: true };
  });
}

export async function dispatchPushToUser(
  userId: number,
  payload: { title: string; body?: string; data?: Record<string, unknown> },
): Promise<{ deliveredCount: number; attemptedCount: number }> {
  const tenantId = await resolveNotificationUserTenant(userId);
  const subs = await withFreshTenantContext(notificationUserContext(tenantId), (dbtx) =>
    dbtx.pushSubscription.findMany({
      where: { user_id: userId, is_active: true },
    }),
  );
  if (subs.length === 0) return { deliveredCount: 0, attemptedCount: 0 };

  const { sendWebPushMessage, sendExpoPushMessage } = await import('../utils/webPushCrypto.js');
  let deliveredCount = 0;

  for (const sub of subs) {
    try {
      let delivered = false;
      let gone = false;
      if (sub.platform === 'WEB_PUSH' && sub.p256dh_key && sub.auth_key) {
        const res = await sendWebPushMessage(
          { endpoint: sub.endpoint, p256dhKey: sub.p256dh_key, authKey: sub.auth_key },
          {
            title: payload.title,
            body: payload.body ?? '',
            url: resolveNotificationDeepLink(payload.data),
            data: payload.data ?? {},
          },
        );
        delivered = res.delivered;
        gone = res.gone;
      } else if (sub.platform === 'EXPO_IOS' || sub.platform === 'EXPO_ANDROID') {
        const res = await sendExpoPushMessage(sub.endpoint, payload);
        delivered = res.delivered;
        gone = res.gone;
      }

      if (gone) {
        await withFreshTenantContext(notificationUserContext(tenantId), (dbtx) =>
          dbtx.pushSubscription.update({ where: { id: sub.id }, data: { is_active: false } }),
        );
      } else if (delivered) {
        deliveredCount++;
        await withFreshTenantContext(notificationUserContext(tenantId), (dbtx) =>
          dbtx.pushSubscription.update({ where: { id: sub.id }, data: { last_delivered_at: new Date() } }),
        );
      }
    } catch {
      /* individual endpoint failures do not abort sibling devices */
    }
  }

  return { deliveredCount, attemptedCount: subs.length };
}

function resolveNotificationDeepLink(data?: Record<string, unknown>): string {
  if (!data) return '/notification-center';
  if (typeof data.url === 'string' && data.url.startsWith('/')) return data.url;
  if (typeof data.orderId === 'number') return `/orders?id=${data.orderId}`;
  if (typeof data.productId === 'number') return `/products/${data.productId}`;
  return '/notification-center';
}

export async function sendTestPushNotification(userId: number) {
  await notify(userId, {
    type: 'SYSTEM',
    title: 'WMPC Push Notifications Active',
    body: 'Real-time order updates, price drops, and restock alerts are enabled on this device.',
    data: { url: '/notification-center' },
    channels: ['IN_APP', 'PUSH'],
  });
  const direct = await dispatchPushToUser(userId, {
    title: 'WMPC Push Notifications Active',
    body: 'Real-time order updates, price drops, and restock alerts are enabled on this device.',
    data: { url: '/notification-center' },
  });
  return { sent: true, ...direct };
}

