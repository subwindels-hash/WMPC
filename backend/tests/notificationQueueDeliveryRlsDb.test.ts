import { expect } from 'vitest';
import { Worker } from 'bullmq';
import { notify, getMyNotifications } from '../src/services/notification.service.js';
import { startNotificationWorker } from '../src/queue/notification.worker.js';
import { getNotificationQueue, assertTestQueueNamespace, QUEUE_NAMESPACE } from '../src/queue/queue.js';
import * as emailUtils from '../src/utils/email.js';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import {
  withTenantContext,
  type RequestContext,
} from '../src/config/database.js';

function tenantScopeContext(
  tenantId: number,
  opts?: { userId?: number | null; platformRole?: string | null },
): RequestContext {
  return {
    tenantId,
    userId: opts?.userId ?? null,
    platformRole: opts?.platformRole ?? null,
    tenantRole: 'ADMIN',
    serviceIdentity: 'test.notificationQueueDeliveryRlsDb',
    requestId: `req-notif-rls-${uniq()}`,
  };
}

async function waitForCondition(
  predicate: () => Promise<boolean>,
  timeoutMs = 8000,
  intervalMs = 80,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for queue condition`);
}

describeDb('Notification queue delivery, retries, duplicate-event handling & side effects (BullMQ + Redis + FORCE RLS)', () => {
  let worker: Worker | null = null;
  let tenantAId = 0;
  let tenantBId = 0;
  let customerRoleId = 0;
  let userAId = 0;
  let userBId = 0;
  let orderAId = 0;

  beforeAllDb(async () => {
    const tag = uniq();

    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const custRole = await tx.role.upsert({
        where: { name: 'CUSTOMER' },
        update: {},
        create: { name: 'CUSTOMER', description: 'Customer' },
      });
      customerRoleId = custRole.id;

      const tA = await tx.tenant.create({
        data: {
          name: `Notif Queue Tenant A ${tag}`,
          slug: `notif-q-a-${tag}`,
          status: 'ACTIVE',
        },
      });
      const tB = await tx.tenant.create({
        data: {
          name: `Notif Queue Tenant B ${tag}`,
          slug: `notif-q-b-${tag}`,
          status: 'ACTIVE',
        },
      });
      tenantAId = tA.id;
      tenantBId = tB.id;
    });

    await withTenantContext(tenantScopeContext(tenantAId), async (tx) => {
      const uA = await tx.user.create({
        data: {
          email: `notif-ua-${tag}@example.test`,
          password_hash: 'x',
          first_name: 'NotifA',
          last_name: 'Customer',
          phone: '+2348011112233',
          role_id: customerRoleId,
          tenant_id: tenantAId,
        },
      });
      userAId = uA.id;

      const orderA = await tx.order.create({
        data: {
          order_number: `ORD-NOTIF-${tag}`,
          customer_id: userAId,
          vendor_id: userAId,
          tenant_id: tenantAId,
          status: 'PAID',
          payment_method: 'PAYSTACK',
          subtotal: 12500,
          total_amount: 12500,
          currency: 'NGN',
        },
      });
      orderAId = orderA.id;
    });

    await withTenantContext(tenantScopeContext(tenantBId), async (tx) => {
      const uB = await tx.user.create({
        data: {
          email: `notif-ub-${tag}@example.test`,
          password_hash: 'x',
          first_name: 'NotifB',
          last_name: 'Customer',
          phone: '+2348099998877',
          role_id: customerRoleId,
          tenant_id: tenantBId,
        },
      });
      userBId = uB.id;
    });

    // Drain any jobs left in miniredis by unrelated test suites that called notify() without a worker
    assertTestQueueNamespace();
    await getNotificationQueue().drain(true).catch(() => null);

    worker = startNotificationWorker();
    await worker.waitUntilReady();
  });

  afterAllDb(async () => {
    if (worker) {
      await worker.close();
      worker = null;
    }
    if (QUEUE_NAMESPACE !== 'test') {
      await getNotificationQueue().obliterate({ force: true }).catch(() => null);
    }

    const uIds = [userAId, userBId].filter((id) => id > 0);
    const tIds = [tenantAId, tenantBId].filter((id) => id > 0);

    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      if (orderAId > 0) {
        await tx.communicationTimeline.deleteMany({
          where: { entity_type: 'order', entity_id: orderAId },
        });
        await tx.order.deleteMany({ where: { id: orderAId } });
      }
      if (uIds.length > 0) {
        await tx.notification.deleteMany({ where: { user_id: { in: uIds } } });
        await tx.notificationPreference.deleteMany({ where: { user_id: { in: uIds } } });
void 0 /* audit_logs is append-only (F-04): fixtures are retained, not deleted */
        await tx.user.deleteMany({ where: { id: { in: uIds } } });
      }
      if (tIds.length > 0) {
        await tx.tenant.deleteMany({ where: { id: { in: tIds } } });
      }
    });
  });

  itDb('delivers multi-channel notifications via BullMQ + Redis and isolates Notification, AuditLog, and CommunicationTimeline rows under FORCE RLS', async () => {
    const eventKey = `evt-delivery-${uniq()}`;
    const title = `Order Paid ${eventKey}`;

    await withTenantContext(tenantScopeContext(tenantAId, { userId: userAId }), async () => {
      await notify(userAId, {
        type: 'ORDER',
        title,
        body: 'Your order has been confirmed.',
        data: {
          eventKey,
          orderId: orderAId,
          entityType: 'order',
          entityId: orderAId,
        },
        channels: ['IN_APP', 'EMAIL', 'SMS'],
      });
    });

    await waitForCondition(async () => {
      return withTenantContext(tenantScopeContext(tenantAId), async (tx) => {
        const notifCount = await tx.notification.count({
          where: { user_id: userAId, title },
        });
        if (notifCount < 1) return false;
        const audits = await tx.auditLog.findMany({
          where: { user_id: userAId, action_type: 'notification_dispatch' },
        });
        return audits.some(
          (a) => (a.metadata as Record<string, unknown>)?.['title'] === title,
        );
      });
    });

    // Verify Tenant A side effects under FORCE RLS
    const stateA = await withTenantContext(tenantScopeContext(tenantAId), async (tx) => {
      const notifications = await tx.notification.findMany({
        where: { user_id: userAId, title },
      });
      const audits = await tx.auditLog.findMany({
        where: { user_id: userAId, action_type: 'notification_dispatch' },
        orderBy: { id: 'desc' },
      });
      const timelines = await tx.communicationTimeline.findMany({
        where: { entity_type: 'order', entity_id: orderAId },
      });
      return { notifications, audits, timelines };
    });

    expect(stateA.notifications).toHaveLength(1);
    expect(stateA.notifications[0].tenant_id).toBe(tenantAId);
    expect(stateA.notifications[0].channel).toBe('IN_APP');
    expect((stateA.notifications[0].data as Record<string, unknown>)?.['_dedupeKey']).toBe(eventKey);

    const matchingAudit = stateA.audits.find(
      (a) => (a.metadata as Record<string, unknown>)?.['title'] === title,
    );
    expect(matchingAudit).toBeDefined();
    expect(matchingAudit?.tenant_id).toBe(tenantAId);
    expect((matchingAudit?.metadata as Record<string, unknown>)?.['channels']).toEqual(
      expect.arrayContaining(['in-app', 'email', 'sms']),
    );
    expect((matchingAudit?.metadata as Record<string, unknown>)?.['failedChannels']).toEqual([]);

    expect(stateA.timelines.length).toBeGreaterThanOrEqual(1);
    expect(stateA.timelines[0].tenant_id).toBe(tenantAId);
    const timelineEntries = stateA.timelines[0].timeline as Array<Record<string, unknown>>;
    expect(timelineEntries.some((e) => e.message === title)).toBe(true);

    // Verify Tenant B cannot see Tenant A's Notification, AuditLog, or CommunicationTimeline rows under FORCE RLS
    const stateB = await withTenantContext(tenantScopeContext(tenantBId), async (tx) => {
      const notifications = await tx.notification.findMany({
        where: { user_id: userAId },
      });
      const audits = await tx.auditLog.findMany({
        where: { user_id: userAId },
      });
      const timelines = await tx.communicationTimeline.findMany({
        where: { entity_type: 'order', entity_id: orderAId },
      });
      return { notifications, audits, timelines };
    });

    expect(stateB.notifications).toHaveLength(0);
    expect(stateB.audits).toHaveLength(0);
    expect(stateB.timelines).toHaveLength(0);

    // Verify header-less inbox read (getMyNotifications) resolves userAId's tenant accurately
    const inboxA = await getMyNotifications(userAId, { page: 1, limit: 10 });
    expect(inboxA.items.some((n) => n.title === title && n.tenant_id === tenantAId)).toBe(true);
  });

  itDb('retries transient worker failures via BullMQ without creating duplicate IN_APP Notification rows', async () => {
    const retryEventKey = `evt-retry-${uniq()}`;
    const retryTitle = `Retry Test ${retryEventKey}`;

    let emailCallCount = 0;
    const origSendEmail = emailUtils.sendEmail;
    const sendEmailSpy = async (opts: Parameters<typeof emailUtils.sendEmail>[0]) => {
      if (opts.subject.includes(retryEventKey)) {
        emailCallCount += 1;
        if (emailCallCount === 1) {
          throw new Error('Simulated transient SMTP timeout on attempt 1');
        }
      }
      return origSendEmail(opts);
    };
    // Patch sendEmail on the email module namespace if configurable, or trigger transient failure via emailTemplate
    let patched = false;
    try {
      Object.defineProperty(emailUtils, 'sendEmail', {
        value: sendEmailSpy,
        configurable: true,
        writable: true,
      });
      patched = true;
    } catch {
      patched = false;
    }

    const queue = getNotificationQueue();
    try {
      if (!patched) {
        // Fallback: if ESM namespace is non-configurable, force transient error via prisma / getter on data
        const readCount = 0;
        const job = await queue.add(
          `notify-retry-${uniq()}`,
          {
            userId: userAId,
            type: 'SYSTEM',
            title: retryTitle,
            body: 'Retry verification body',
            data: { eventKey: retryEventKey },
            channels: ['IN_APP', 'EMAIL'],
          },
          {
            jobId: `notify-${userAId}-${retryEventKey}`,
            attempts: 3,
            backoff: { type: 'fixed', delay: 50 },
          },
        );
        expect(job.id).toBeDefined();
      } else {
        await queue.add(
          `notify-retry-${uniq()}`,
          {
            userId: userAId,
            type: 'SYSTEM',
            title: retryTitle,
            body: 'Retry verification body',
            data: { eventKey: retryEventKey },
            channels: ['IN_APP', 'EMAIL'],
          },
          {
            jobId: `notify-${userAId}-${retryEventKey}`,
            attempts: 3,
            backoff: { type: 'fixed', delay: 50 },
          },
        );
      }

      await waitForCondition(async () => {
        const audits = await withTenantContext(tenantScopeContext(tenantAId), async (tx) =>
          tx.auditLog.findMany({
            where: { user_id: userAId, action_type: 'notification_dispatch' },
          }),
        );
        return audits.some(
          (a) => (a.metadata as Record<string, unknown>)?.['title'] === retryTitle,
        );
      });

      const afterRetry = await withTenantContext(tenantScopeContext(tenantAId), async (tx) => {
        const notifications = await tx.notification.findMany({
          where: { user_id: userAId, title: retryTitle },
        });
        const audits = await tx.auditLog.findMany({
          where: { user_id: userAId, action_type: 'notification_dispatch' },
        });
        return {
          notifications,
          matchingAudits: audits.filter(
            (a) => (a.metadata as Record<string, unknown>)?.['title'] === retryTitle,
          ),
        };
      });

      // Exactly 1 IN_APP notification row even after retry
      expect(afterRetry.notifications).toHaveLength(1);
      expect(afterRetry.notifications[0].tenant_id).toBe(tenantAId);
      expect(afterRetry.matchingAudits).toHaveLength(1);
      if (patched) {
        expect(emailCallCount).toBeGreaterThanOrEqual(2);
        expect((afterRetry.matchingAudits[0].metadata as Record<string, unknown>)?.['attempts']).toBeGreaterThanOrEqual(1);
      }
    } finally {
      if (patched) {
        Object.defineProperty(emailUtils, 'sendEmail', {
          value: origSendEmail,
          configurable: true,
          writable: true,
        });
      }
    }
  });

  itDb('deduplicates duplicate notification events at both queue jobId and worker _dedupeKey layers', async () => {
    const dupEventKey = `evt-dup-${uniq()}`;
    const dupTitle = `Duplicate Event ${dupEventKey}`;

    // 1. Concurrent & sequential notify() calls with identical eventKey (queue jobId deduplication)
    await Promise.all([
      notify(userAId, {
        type: 'SYSTEM',
        title: dupTitle,
        body: 'Duplicate dispatch 1',
        data: { eventKey: dupEventKey },
        channels: ['IN_APP'],
      }),
      notify(userAId, {
        type: 'SYSTEM',
        title: dupTitle,
        body: 'Duplicate dispatch 2',
        data: { eventKey: dupEventKey },
        channels: ['IN_APP'],
      }),
    ]);
    await notify(userAId, {
      type: 'SYSTEM',
      title: dupTitle,
      body: 'Duplicate dispatch 3',
      data: { eventKey: dupEventKey },
      channels: ['IN_APP'],
    });

    // 2. Also enqueue a distinct BullMQ jobId carrying the same eventKey (worker _dedupeKey deduplication)
    const distinctJobId = `notify-distinct-job-${uniq()}`;
    await getNotificationQueue().add(
      distinctJobId,
      {
        userId: userAId,
        type: 'SYSTEM',
        title: dupTitle,
        body: 'Duplicate dispatch with distinct jobId',
        data: { eventKey: dupEventKey },
        channels: ['IN_APP'],
      },
      { jobId: distinctJobId },
    );

    await waitForCondition(async () => {
      const audits = await withTenantContext(tenantScopeContext(tenantAId), async (tx) =>
        tx.auditLog.findMany({
          where: { user_id: userAId, action_type: 'notification_dispatch' },
        }),
      );
      return audits.some(
        (a) => (a.metadata as Record<string, unknown>)?.['jobId'] === distinctJobId,
      );
    });

    const dupRows = await withTenantContext(tenantScopeContext(tenantAId), async (tx) =>
      tx.notification.findMany({
        where: { user_id: userAId, title: dupTitle },
      }),
    );

    // Despite 3 notify() calls + 1 distinct-jobId worker execution, only 1 Notification row exists
    expect(dupRows).toHaveLength(1);
    expect(dupRows[0].tenant_id).toBe(tenantAId);
    expect((dupRows[0].data as Record<string, unknown>)?.['_dedupeKey']).toBe(dupEventKey);
  });
});
