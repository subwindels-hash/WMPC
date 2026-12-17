import { randomUUID } from 'node:crypto';
import type { LicenseNotice, Prisma } from '@prisma/client';
import { withTenantId, withFreshTenantContext } from '../config/database.js';
import { sendEmail } from '../utils/email.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';
import { licenseState } from './licenseActivation.service.js';
import { compareVersion, purchasedNumber, scanStates } from './productVersion.service.js';

type Tx = Prisma.TransactionClient;
const context = (tenantId: number) => ({
  tenantId,
  userId: null,
  tenantRole: null,
  platformRole: null,
  serviceIdentity: 'license.notices',
});
const titles: Record<string, string> = {
  DISPUTE_HOLD: 'License access paused for dispute review',
  DISPUTE_RELEASE: 'One license dispute hold was lifted',
  ORDER_REFUND: 'License cancelled after an order refund',
  ORDER_CANCELLED: 'License cancelled with the order',
  UNIT_REFUND: 'License cancelled after a unit refund',
  ISSUE: 'License issued',
  ACTIVATE: 'New license activation',
  DEACTIVATE: 'Installation released',
  ADMIN_RESET: 'Installation reset by staff',
  SUSPEND: 'License suspended',
  REINSTATE: 'License reinstated',
  REVOKE: 'License revoked',
  EXTEND_SUPPORT: 'Support extended',
  RENEW_SUPPORT: 'Support renewal confirmed',
  RENEW_USE: 'Usage renewal confirmed',
  RENEW_UPDATE: 'Update renewal confirmed',
  ADD_SEATS: 'Extra activation slots purchased',
  UPGRADE: 'License package upgraded',
  RECOVERY_OPEN: 'Account recovery purchase review opened. Contact Windels if this was not you.',
  RECOVERY_CONFIRM: 'Purchase review confirmed. Your account and license have not changed.',
  RECOVERY_DECLINE: 'Purchase review declined. Your account and license have not changed.',
  KEY_ROTATED: 'License key replaced. Contact Windels if this was not you.',
  TICKET_OPENED: 'New technical support request',
  BURST: 'Repeated activation attempts',
};
const day = 86400000;

// Each publication expands one bounded page per transaction. The cursor and
// recipient jobs commit together. Recheck withdrawal again at actual dispatch.
async function expand(tx: Tx, n: LicenseNotice) {
  const tenant_id = n.tenant_id;
  const version = await tx.productVersion.findFirst({
    where: {
      id: n.version_id!,
      tenant_id,
      withdrawn_at: null,
      published_at: { not: null },
      channel: 'stable',
      scan_state: { in: scanStates() },
    },
  });
  if (!version) return 'SKIPPED';
  const keys = await tx.licenseKey.findMany({
    where: {
      tenant_id,
      digital_product_id: version.digital_product_id,
      seller_id: version.seller_id,
      base_line_id: { not: null },
      purchased_at: { lt: version.published_at! },
      id: { gt: n.after_id },
    },
    select: { id: true },
    orderBy: { id: 'asc' },
    take: 100,
  });
  if (keys.length)
    await tx.licenseNotice.createMany({
      data: keys.map((k) => ({
        tenant_id,
        license_id: k.id,
        version_id: version.id,
        kind: 'RELEASE',
        audience: 'BUYER',
        event_key: `${n.event_key}:${k.id}`,
      })),
      skipDuplicates: true,
    });
  if (keys.length < 100) return 'EXPANDED';
  await tx.licenseNotice.update({
    where: { id: n.id, tenant_id, lease: n.lease },
    data: { after_id: keys[99].id, attempts: 0, due_at: new Date(), lease: null, lease_until: null },
  });
  return null;
}

async function message(tx: Tx, n: LicenseNotice) {
  const tenant = n.tenant_id;
  const state = await licenseState(tx, { tenant, actor: 0, scope: 'ADMIN' }, { unit: n.license_id! });
  const now = state.decision.asOf;
  // Do not redirect old holder events to the new account. Future deadline
  // reminders still follow the right, independent of when they were queued.
  if (state.ownership.cause === 'TRANSFER' && !n.deadline && !n.version_id && n.audience === 'BUYER') {
    // Retries move due_at forward. Compare the original immutable event instead.
    const change = /^change:(\d+)$/.exec(n.event_key);
    if (
      !change ||
      !(await tx.licenseChange.findFirst({
        where: { ...state.base, id: BigInt(change[1]), sequence: { gt: state.ownership.epoch } },
        select: { id: true },
      }))
    )
      return null;
  }
  const seller = n.audience === 'SELLER';
  let title = titles[n.kind];
  const eligible = state.standing;
  if (
    !state.validPayment &&
    ['ISSUE', 'RENEW_USE', 'RENEW_SUPPORT', 'RENEW_UPDATE', 'ADD_SEATS', 'UPGRADE'].includes(n.kind)
  )
    return null;
  if (n.deadline) {
    const current = state.rights.find((r) => r.kind === n.right_kind);
    const days = Number(n.kind.slice(7));
    const due = +n.deadline - days * day;
    if (!eligible || current?.ends_at?.getTime() !== +n.deadline || +now < due || +now >= due + day) return null;
    const label = n.right_kind === 'USE' ? 'Usage' : n.right_kind === 'UPDATE' ? 'Update coverage' : 'Support';
    title = `${label} ${days ? 'expires' : 'expired'} ${n.deadline.toISOString().slice(0, 10)} UTC`;
  } else if (n.version_id) {
    if (!state.decision.updates.allowed) return null;
    const v = await tx.productVersion.findFirst({
      where: {
        tenant_id: tenant,
        id: n.version_id,
        digital_product_id: state.line.digital_product_id,
        seller_id: state.line.seller_id,
        channel: 'stable',
        withdrawn_at: null,
        published_at: { lte: now },
        scan_state: { in: scanStates() },
      },
    });
    if (!v) return null;
    const purchased = await purchasedNumber(tx, state);
    if (purchased && compareVersion(v.version, purchased) <= 0) return null;
    title = `${v.kind === 'SECURITY' ? 'Security update' : 'Software update'} ${v.version} published`;
  }
  if (!title) return null;
  if (!seller && !state.ownership.operatorActive) return null;
  const user_id = seller ? state.line.seller_id : state.ownership.operatorId;
  const user = await tx.user.findFirst({
    where: { id: user_id, tenant_id: tenant, account_status: 'ACTIVE' },
    select: {
      email: true,
      email_verified: true,
      notification_preferences: {
        where: { channel: { in: ['IN_APP', 'EMAIL'] } },
        select: { channel: true, in_app_enabled: true, email_enabled: true },
      },
    },
  });
  if (!user) return null;
  const prefs = user.notification_preferences;
  const target = seller ? `Product licensing for product #${state.decision.productId}` : 'My Licenses';
  const body = `Order #${state.line.order_id} · Product #${state.decision.productId}. Open ${target} in Windels for details.`;
  const inbox = prefs.find((r) => r.channel === 'IN_APP')?.in_app_enabled !== false;
  const email =
    process.env.LICENSE_EMAIL_ENABLED === 'true' &&
    user.email_verified &&
    prefs.find((r) => r.channel === 'EMAIL')?.email_enabled !== false
      ? user.email
      : null;
  return { title, body, user_id, inbox, email, seller };
}

// The lease protects the SMTP hand-off, which must not hold database locks.
// A crash after SMTP acceptance is at-least-once. The durable inbox is once only.
export async function dispatchLicenseNotices(tenant_id: number, limit = 40, mail = sendEmail) {
  const ctx = context(tenant_id);
  const active = await withFreshTenantContext(ctx, (tx) =>
    tx.tenant.findFirst({ where: { id: tenant_id, status: 'ACTIVE' }, select: { id: true } }),
  );
  if (!active) return 0;
  let processed = 0;
  for (let i = 0; i < Math.min(100, limit); i++) {
    const lease = randomUUID();
    const claim = await withFreshTenantContext(ctx, async (tx) => {
      const [row] = await tx.$queryRaw<
        { id: bigint; attempts: number }[]
      >`UPDATE license_notices SET lease=${lease}::uuid,lease_until=clock_timestamp()+interval '10 minutes',attempts=attempts+1
   WHERE tenant_id=${tenant_id} AND id=(SELECT id FROM license_notices WHERE tenant_id=${tenant_id} AND outcome IS NULL AND due_at<=now() AND (lease_until IS NULL OR lease_until<now()) ORDER BY due_at,id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id,attempts`;
      return row;
    });
    if (!claim) break;
    processed++;
    const where = { id: claim.id, tenant_id, lease };
    const finish = { lease: null, lease_until: null };
    const settle = async (success: boolean) =>
      withFreshTenantContext(ctx, (tx) =>
        tx.licenseNotice.updateMany({
          where,
          data: {
            ...finish,
            outcome: success ? 'EMAILED' : claim.attempts >= 5 ? 'FAILED' : null,
            ...(success ? {} : { due_at: new Date(Date.now() + 60000 * 2 ** Math.min(claim.attempts, 6)) }),
          },
        }),
      );
    try {
      const email = await withFreshTenantContext(ctx, async (tx) => {
        const n = await tx.licenseNotice.findFirst({ where });
        if (!n) return;
        const complete = async (outcome: string) => {
          await tx.licenseNotice.update({ where, data: { ...finish, outcome } });
        };
        if (n.attempts > 5) return complete('FAILED');
        if (n.audience === 'FANOUT') {
          const result = await expand(tx, n);
          if (result) await complete(result);
          return;
        }
        const m = await message(tx, n);
        if (!m) return complete('SKIPPED');
        const { user_id, title, body } = m;
        // Several licenses may cover the same product. Only the first eligible
        // one may announce this version to the buyer, including on SMTP retry.
        if (n.version_id) {
          const event_key = `recipient:${n.version_id}:${user_id}`;
          const winner = await tx.licenseNotice.upsert({
            where: { tenant_id_event_key_audience: { tenant_id, event_key, audience: 'BUYER' } },
            create: {
              tenant_id,
              event_key,
              audience: 'BUYER',
              license_id: n.license_id,
              version_id: n.version_id,
              kind: 'RELEASE_RECIPIENT',
              outcome: `CLAIMED:${n.id}`,
            },
            update: {},
            select: { outcome: true },
          });
          if (winner.outcome !== `CLAIMED:${n.id}`) return complete('SKIPPED');
        }
        if (m.inbox && !n.inbox_done) {
          const created = await tx.notification.create({
            data: withTenantId({
              tenant_id,
              user_id,
              type: 'SYSTEM',
              title,
              body,
              channel: 'IN_APP',
              data: { _dedupeKey: `license:${n.id}`, workspace: m.seller ? 'sellerLicensing' : 'myLicenses' },
            }),
          });
          await tx.notificationInbox.create({
            data: withTenantId({ tenant_id, user_id, notification_id: created.id, priority: n.kind === 'BURST' ? 'HIGH' : 'MEDIUM' }),
          });
          await appendRealtimeEvent(tx, {
            eventType: 'notification.created',
            entityType: 'notification',
            entityId: created.id,
            userIds: [user_id],
            payload: { version: created.created_at.toISOString() },
          });
          await tx.licenseNotice.update({ where, data: { inbox_done: true } });
        }
        if (!m.email) return complete(m.inbox || n.inbox_done ? 'INBOX' : 'SKIPPED');
        return { to: m.email, subject: `Windels · ${title}`, text: `${title}\n${body}` };
      });
      if (email) await settle(await mail(email));
    } catch {
      await settle(false);
    }
  }
  return processed;
}

let running = false;
export async function sweepLicenseNotices() {
  if (running) return;
  running = true;
  try {
    let after = 0;
    for (;;) {
      const tenants = await withFreshTenantContext(
        { ...context(0), tenantId: null, platformRole: 'SUPER_ADMIN' },
        (tx) =>
          tx.tenant.findMany({
            where: { id: { gt: after }, status: 'ACTIVE' },
            orderBy: { id: 'asc' },
            take: 50,
            select: { id: true },
          }),
      );
      for (const t of tenants) {
        try {
          const { reconcileRefunds } = await import('./adminLicensing.service.js');
          await reconcileRefunds(t.id);
        } catch {
          console.error('[licensing] tenant refund sweep failed', t.id);
        }
        try {
          await dispatchLicenseNotices(t.id);
        } catch {
          console.error('[licensing] tenant notice sweep failed', t.id);
        }
        after = t.id;
      }
      if (tenants.length < 50) break;
    }
  } finally {
    running = false;
  }
}
