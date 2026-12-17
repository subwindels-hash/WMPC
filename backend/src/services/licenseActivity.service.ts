import { randomUUID } from 'node:crypto';
import { withTenantId } from '../config/database.js';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { packageRules } from '../config/licenseRollout.js';
import { createError } from '../middleware/errorHandler.js';
import { audit, licenseState, receipt, type Principal } from './licenseActivation.service.js';
import { manualPools } from './licenseTeam.service.js';
import { termsDigest } from './licensing.service.js';

type Tx = Prisma.TransactionClient;
type State = Awaited<ReturnType<typeof licenseState>>;
const missing = () => createError(404, 'ACTIVITY_UNAVAILABLE', 'Activity review is unavailable');
const stale = () => createError(409, 'ACTIVITY_CHANGED', 'Refresh and review the current activity first.');
export function products(tenant: number) {
  if (!['test', 'development'].includes(process.env.NODE_ENV ?? '')) return [];
  return (packageRules(process.env.LICENSE_ACTIVITY_REVIEW_V1) ?? [])
    .filter((r) => r.startsWith(`${tenant}:`))
    .map((r) => Number(r.split(':')[1]));
}
const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const decision = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('DISMISS'),
    reason: z.enum(['MIGRATION', 'REINSTALL', 'EXPECTED_USE', 'INSUFFICIENT_EVIDENCE']),
    digest,
  }),
  z.strictObject({ action: z.literal('ESCALATE'), reason: z.literal('UNEXPLAINED'), digest }),
  z.strictObject({ action: z.literal('UPHOLD'), reason: z.literal('REVIEWED') }),
  z.strictObject({
    action: z.enum(['OVERTURN', 'RESOLVE']),
    reason: z.enum(['EXPECTED_USE', 'INSUFFICIENT_EVIDENCE']),
  }),
]);
export const appeal = z.strictObject({
  action: z.literal('APPEAL'),
  reason: z.enum(['MIGRATION', 'REINSTALL', 'TRANSFER_SUPPORT', 'OTHER']),
});
const count = z.number().int().nonnegative();
const schema = z.strictObject({
  version: z.literal(1),
  capacity: count,
  opens: count,
  distinct: count,
  active: count,
  resets: count,
  licenseRevision: count,
  since: z.string().datetime(),
  signals: z.array(z.enum(['RESETS', 'VELOCITY', 'CONCURRENT_CHANGE'])),
});
type Counts = Pick<z.infer<typeof schema>, 'opens' | 'distinct' | 'active' | 'resets' | 'capacity'>;
// These are prompts for a person, not a score. Filling a paid multi-site
// allowance, or reinstalling on just one target, is not sharing evidence.
export function signals(c: Counts) {
  const result: z.infer<typeof schema>['signals'] = [];
  if (c.resets >= 2) result.push('RESETS');
  if (c.opens >= c.capacity + 3 && c.distinct > c.capacity) result.push('VELOCITY');
  if (c.active >= 2 && c.distinct >= c.capacity + 2) result.push('CONCURRENT_CHANGE');
  return result;
}
async function measure(tx: Tx, s: State, capacity: number, previous?: Date) {
  const { tenant_id, license_id } = s.base;
  const now = s.decision.asOf;
  const since = new Date(Math.max(+now - 86400000, previous?.getTime() ?? 0));
  // Return aggregates only. In particular an owner-entered close reason is
  // NOT proof of an administrative reset: require its immutable change fact.
  const [counts] = await tx.$queryRaw<Omit<Counts, 'capacity'>[]>`
 SELECT count(*) FILTER(WHERE a.opened_at>${since})::int opens,
 count(DISTINCT a.target_digest) FILTER(WHERE a.opened_at>${since})::int AS "distinct",
 count(DISTINCT a.target_digest) FILTER(WHERE a.closed_at IS NULL)::int active,
 count(*) FILTER(WHERE a.closed_at>${since} AND a.closed_at<=${now} AND EXISTS(
 SELECT FROM license_changes c WHERE c.tenant_id=a.tenant_id AND c.license_id=a.license_id AND c.kind='ADMIN_RESET' AND c.source_fact_id=a.id::text))::int resets
 FROM license_activations a WHERE a.tenant_id=${tenant_id} AND a.license_id=${license_id} AND a.ownership_epoch=1 AND a.environment='PRODUCTION'
 AND a.opened_at<=${now} AND (a.closed_at IS NULL OR a.closed_at>${since})`;
  const facts = { ...counts, capacity };
  const snapshot = schema.parse({
    ...facts,
    version: 1,
    signals: signals(facts),
    since: since.toISOString(),
    licenseRevision: s.decision.revision,
  });
  // The moving window's timestamp alone must not stale every preview. Bind
  // all counts, the unit, event watermark, rules and current license revision.
  return { snapshot, digest: termsDigest({ ...s.base, ...snapshot, since: previous?.toISOString() ?? null }) };
}
async function load(tx: Tx, p: Principal, s: State) {
  const staff = p.scope === 'ADMIN' && p.reviewActivity;
  if (
    (!staff && p.scope !== 'OWNER') ||
    !products(p.tenant).includes(s.decision.productId) ||
    s.ownership.epoch !== 1 ||
    s.ownership.holderType !== 'USER' ||
    s.line.agreement_id !== null ||
    s.line.units !== 1
  )
    return;
  const rows = await tx.licenseActivityReview.findMany({ where: s.base, orderBy: { sequence: 'desc' }, take: 10 });
  const last = rows[0];
  const pending = last?.action === 'ESCALATE' || last?.action === 'APPEAL';
  const capacity = s.key.activation_cap;
  const eligible =
    s.standing &&
    capacity &&
    capacity <= 10 &&
    ['SINGLE_SITE', 'MULTI_SITE'].includes(s.terms.type) &&
    !manualPools(p.tenant).some((r) => r.license === s.decision.licenseId);
  if (!staff && (!last || last.action === 'DISMISS')) return;
  if (!last && !eligible) return;
  const preview = staff && !pending && eligible && capacity ? await measure(tx, s, capacity, last?.observed_at) : null;
  const actions: string[] = [];
  if (!staff) {
    if (last.action === 'ESCALATE') actions.push('APPEAL');
  } else if (p.actor !== s.line.seller_id && p.actor !== s.line.customer_id) {
    if (preview?.snapshot.signals.length) actions.push('DISMISS', 'ESCALATE');
    if (last?.action === 'ESCALATE') actions.push('RESOLVE');
    if (last?.action === 'APPEAL' && rows[1]?.actor_id !== p.actor) actions.push('OVERTURN', 'UPHOLD');
  }
  const items = (staff ? rows : rows.slice(0, 1)).map((row) => ({
    action: row.action,
    reason: row.reason,
    observedAt: row.observed_at,
    at: row.created_at,
    snapshot: schema.parse(row.snapshot),
    ...(staff ? { actorId: row.actor_id } : {}),
  }));
  return { version: (last?.sequence ?? 0) + 1, actions, preview, items };
}
export async function summary(tx: Tx, p: Principal, s: State) {
  const activityReview = await load(tx, p, s);
  return activityReview ? { activityReview } : {};
}
export async function record(
  tx: Tx,
  p: Principal,
  id: string,
  body: z.infer<typeof decision> | z.infer<typeof appeal>,
  version: number,
  token: string,
) {
  if (body.action === 'APPEAL' ? p.scope !== 'OWNER' : p.scope !== 'ADMIN' || !p.reviewActivity) throw missing();
  const s = await licenseState(tx, p, { publicId: id });
  const data = await load(tx, p, s);
  if (!data) throw missing();
  const eventId = randomUUID();
  const prior = await receipt(tx, p, 'ACTIVITY_REVIEW', token, JSON.stringify([id, body, version]), eventId);
  if (prior) return { eventId: prior };
  if (data.version !== version || !data.actions.includes(body.action)) throw stale();
  const now = s.decision.asOf;
  const fresh = 'digest' in body;
  if (fresh && data.preview?.digest !== body.digest) throw stale();
  const snapshot = fresh ? data.preview!.snapshot : data.items[0].snapshot;
  const observed_at = fresh ? now : data.items[0].observedAt;
  await tx.licenseActivityReview.create({
    data: withTenantId({
      id: eventId,
      ...s.base,
      sequence: version,
      actor_id: p.actor,
      action: body.action,
      reason: body.reason,
      snapshot,
      observed_at,
      created_at: now,
    }),
  });
  await audit(tx, p, `ACTIVITY_${body.action}`, s.key.id, { eventId, version });
  if (body.action !== 'APPEAL' && body.action !== 'DISMISS') {
    const tenant_id = p.tenant,
      user_id = s.line.customer_id;
    const n = await tx.notification.create({
      data: withTenantId({
        tenant_id,
        user_id,
        type: 'SYSTEM',
        channel: 'IN_APP',
        title: 'License activity review',
        body: 'Open My Licenses to review the activity summary and available actions. Your access has not changed.',
        data: { workspace: 'myLicenses', licenseId: id },
      }),
    });
    await tx.notificationInbox.create({ data: withTenantId({ tenant_id, user_id, notification_id: n.id, priority: 'MEDIUM' }) });
  }
  return { eventId };
}
