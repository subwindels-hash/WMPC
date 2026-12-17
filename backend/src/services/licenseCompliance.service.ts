import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { withTenantId, withFreshTenantContext } from '../config/database.js';
import { authIdentityContext } from './authContext.js';
import { packageRules } from '../config/licenseRollout.js';
import { createError } from '../middleware/errorHandler.js';
import { audit, licenseState, purchaseRecord, receipt, type Principal } from './licenseActivation.service.js';
import { checkoutDigest, termsSchema } from './licensing.service.js';

type Tx = Prisma.TransactionClient;
type State = Awaited<ReturnType<typeof licenseState>>;
const unavailable = () => createError(404, 'COMPLIANCE_UNAVAILABLE', 'Usage review is unavailable for this license');
const stale = () => createError(409, 'COMPLIANCE_CHANGED', 'Refresh the declaration and check the available actions.');
const rules = () =>
  ['test', 'development'].includes(process.env.NODE_ENV ?? '')
    ? (packageRules(process.env.LICENSE_USAGE_REVIEW_V1) ?? [])
    : [];
export const enabled = (tenant: number) => rules().some((pair) => pair.startsWith(`${tenant}:`));
export const products = (tenant: number) =>
  rules()
    .filter((pair) => pair.startsWith(`${tenant}:`))
    .map((pair) => Number(pair.split(':')[1]));
const environment = z.enum(['PRODUCTION', 'STAGING', 'DEVELOPMENT', 'LOCALHOST']);
const usage = z
  .strictObject({ installations: z.number().int().min(0).max(1000000), environments: z.array(environment).max(4) })
  .refine(
    (v) =>
      new Set(v.environments).size === v.environments.length &&
      (v.installations === 0) === (v.environments.length === 0) &&
      v.environments.length <= v.installations,
    'Select the distinct environments in use.',
  );
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const grounds = z.enum(['SCOPE_INTERPRETATION', 'PURCHASE_RECORD', 'PRIOR_EXCEPTION']);
const revision = z.number().int().positive();
export const declaration = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('DECLARE'),
    usage,
    acceptedDigest: digest,
    licenseRevision: revision,
    confirm: z.literal(true),
  }),
  z.strictObject({ action: z.literal('APPEAL'), grounds }),
]);
const reason = z
  .string()
  .trim()
  .min(3)
  .max(160)
  .regex(/^[\p{L}\p{N} .,:#_/-]+$/u);
export const review = z.discriminatedUnion('action', [
  z.strictObject({ action: z.enum(['FINDING', 'CLEAR']), reason }),
  z.strictObject({ action: z.enum(['UPHOLD', 'OVERTURN']), reason, agreementSha256: digest.optional() }),
  z.strictObject({ action: z.literal('EXCEPTION'), days: z.number().int().min(1).max(30), reason }),
]);
const snapshot = z.object({
  acceptedDigest: digest,
  planRevision: revision,
  licenseRevision: revision,
  limit: revision,
  allowed: z.array(environment),
  usage,
  issues: z.array(z.enum(['LIMIT', 'ENVIRONMENT'])),
});
const evidence = z.object({ snapshot, agreementSha256: digest.optional(), grounds: grounds.optional(), reason: reason.optional() });
export function compareUsage(declared: z.infer<typeof usage>, limit: number, allowed: string[]) {
  const issues: ('LIMIT' | 'ENVIRONMENT')[] = [];
  if (declared.installations > limit) issues.push('LIMIT');
  if (declared.environments.some((v) => !allowed.includes(v))) issues.push('ENVIRONMENT');
  return issues;
}
// The accepted line is immutable. Never use the newest published plan or infer
// a usage declaration from downloads, telemetry, disputes or risk indicators.
async function contract(tx: Tx, s: State) {
  const { tenant_id, revision_id, order_item_id, purchased_version_id } = s.line;
  if (
    !rules().includes(`${tenant_id}:${s.decision.productId}`) ||
    s.ownership.epoch !== 1 ||
    s.ownership.holderType !== 'USER' ||
    s.line.agreement_id !== null
  )
    return null;
  const plan = await tx.licensePlanRevision.findUniqueOrThrow({ where: { tenant_id, id: revision_id } });
  const terms = termsSchema.parse(plan.terms);
  if (!['SINGLE_SITE', 'MULTI_SITE'].includes(terms.type) || !terms.activation.limit) return null;
  const item = await tx.orderItem.findUniqueOrThrow({
    where: { tenant_id, id: order_item_id },
    select: { license_quote_digest: true },
  });
  const release = purchased_version_id
    ? await tx.productVersion.findUniqueOrThrow({
        where: { tenant_id, id: purchased_version_id },
        select: { id: true, compatibility: true },
      })
    : null;
  return {
    planRevision: plan.revision,
    acceptedDigest: item.license_quote_digest ?? checkoutDigest(plan.terms, release),
    ...(terms.legalPolicy ? { legalPolicy: terms.legalPolicy } : {}),
    terms: terms.terms,
    allowed: terms.activation.environments,
    originalLimit: terms.activation.limit,
  };
}
export function effectiveStatus(action: string, expires: Date | null, now: Date) {
  return action === 'EXCEPTION' && expires && expires <= now ? 'EXPIRED' : action;
}
// A staff history response must not rely on role claims alone: ordinary readers
// can inspect activations, but cannot see declarations or internal reasons.
export async function reviewer(p: Principal, permission: 'review_compliance'|'review_activity'|'review_policy'='review_compliance') {
  const actor = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({
      where: { id: p.actor },
      select: {
        tenant_id: true,
        account_status: true,
        role: {
          select: {
            name: true,
            permissions: {
              where: { resource: 'licensing', action: { in: ['read', permission] } },
              select: { action: true },
            },
          },
        },
      },
    }),
  );
  if (!actor || actor.account_status !== 'ACTIVE' || (actor.tenant_id !== null && actor.tenant_id !== p.tenant))
    return false;
  const actions = actor.role.permissions.map((v) => v.action);
  return (
    actor.role.name === 'SUPER_ADMIN' ||
    (actor.role.name === 'ADMIN' && actions.includes('read') && actions.includes(permission))
  );
}
async function load(tx: Tx, p: Principal, s: State) {
  if (p.scope !== 'OWNER' && !(p.scope === 'ADMIN' && p.reviewUsage)) return null;
  const policy = await contract(tx, s);
  if (!policy) return null;
  const rows = await tx.licenseComplianceEvent.findMany({ where: s.base, orderBy: { sequence: 'desc' }, take: 10 });
  const head = rows[0];
  const status = effectiveStatus(head?.action ?? 'NONE', head?.expires_at ?? null, s.decision.asOf);
  const version = (head?.sequence ?? 0) + 1;
  const limit = s.key.activation_cap;
  const canDeclare = s.standing && s.currentRevisionId === s.line.revision_id && !!limit && status !== 'APPEAL';
  if (!head && !canDeclare) return null;
  const items = rows.map((row) => {
    const data = evidence.parse(row.evidence);
    return {
      sequence: row.sequence,
      action: row.action,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      snapshot: data.snapshot,
      grounds: data.grounds,
      ...(data.agreementSha256 ? { agreementSha256: data.agreementSha256 } : {}),
      ...(p.scope === 'ADMIN' ? { actorId: row.actor_id, reason: data.reason } : {}),
    };
  });
  const actions: string[] = [];
  if (p.scope === 'OWNER') {
    if (canDeclare) actions.push('DECLARE');
    if (status === 'FINDING') actions.push('APPEAL');
  } else if (p.actor !== s.line.seller_id && p.actor !== s.line.customer_id) {
    if (status === 'DECLARE') actions.push(...(items[0].snapshot.issues.length ? ['FINDING', 'EXCEPTION'] : ['CLEAR']));
    if (status === 'APPEAL' && rows[1]?.actor_id !== p.actor) actions.push('UPHOLD', 'OVERTURN');
  }
  // Disclose only the document (never the payer receipt) to an eligible
  // second reviewer during the appeal. Missing evidence must not default
  // to today's terms, nor should it suspend the buyer's license.
  const reviewReceipt = status === 'APPEAL' && actions.includes('UPHOLD') && !!s.line.acceptance_v1;
  const record = reviewReceipt ? await purchaseRecord(tx, s) : null;
  const agreement = record?.status === 'PERSONAL_V1' ? record.agreement : undefined;
  const evidenceUnavailable = record?.status === 'REVIEW';
  return { policy, version, status, limit, actions: evidenceUnavailable ? [] : actions, items,
    licenseRevision: s.decision.revision, ...(agreement ? { agreement } : {}),
    ...(evidenceUnavailable ? { evidenceUnavailable: true } : {}) };

}
export async function summary(tx: Tx, p: Principal, s: State) {
  const result = await load(tx, p, s);
  return result ? { compliance: result } : {};
}
export async function record(
  tx: Tx,
  p: Principal,
  id: string,
  body: z.infer<typeof declaration> | z.infer<typeof review>,
  version: number,
  token: string,
) {
  const owner = body.action === 'DECLARE' || body.action === 'APPEAL';
  if (p.scope !== (owner ? 'OWNER' : 'ADMIN') || !enabled(p.tenant)) throw unavailable();
  const s = await licenseState(tx, p, { publicId: id });
  const data = await load(tx, p, s);
  if (!data) throw unavailable();
  const eventId = randomUUID();
  const prior = await receipt(tx, p, 'USAGE_REVIEW', token, JSON.stringify([id, version, body]), eventId);
  if (prior) return { eventId: prior };
  if (data.version !== version || !data.actions.includes(body.action)) throw stale();
  const { policy, licenseRevision, limit } = data;
  if ((body.action === 'UPHOLD' || body.action === 'OVERTURN') &&
      body.agreementSha256 !== data.agreement?.sha256) throw stale();
  const document = data.agreement ? { agreementSha256: data.agreement.sha256 } : {};
  let facts = data.items[0]?.snapshot;
  if (body.action === 'DECLARE') {
    if (!limit || body.acceptedDigest !== policy.acceptedDigest || body.licenseRevision !== licenseRevision)
      throw stale();
    facts = {
      planRevision: policy.planRevision,
      acceptedDigest: policy.acceptedDigest,
      licenseRevision,
      limit,
      allowed: policy.allowed,
      usage: body.usage,
      issues: compareUsage(body.usage, limit, policy.allowed),
    };
  }
  if (!facts) throw stale();
  const now = s.decision.asOf;
  const expires_at = body.action === 'EXCEPTION' ? new Date(+now + body.days * 86400000) : null;
  await tx.licenseComplianceEvent.create({
    data: withTenantId({
      ...s.base,
      id: eventId,
      sequence: version,
      revision_id: s.line.revision_id,
      actor_id: p.actor,
      action: body.action,
      created_at: now,
      expires_at,
      evidence: {
        snapshot: facts,
        ...document,
        ...(body.action === 'APPEAL' ? { grounds: body.grounds } : {}),
        ...('reason' in body ? { reason: body.reason } : {}),
      },
    }),
  });
  await audit(tx, p, `USAGE_${body.action}`, s.key.id, { eventId, version, ...document });
  if (!owner) {
    const user_id = s.line.customer_id,
      tenant_id = p.tenant;
    const n = await tx.notification.create({
      data: withTenantId({
        tenant_id,
        user_id,
        type: 'SYSTEM',
        channel: 'IN_APP',
        title: 'License usage review',
        body: 'A reviewer updated your declaration. Open My Licenses to see the decision and next steps. Your license rights have not changed.',
        data: { workspace: 'myLicenses', licenseId: id },
      }),
    });
    await tx.notificationInbox.create({ data: withTenantId({ tenant_id, user_id, notification_id: n.id, priority: 'MEDIUM' }) });
  }
  return { eventId };
}
