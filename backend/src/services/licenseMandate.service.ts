import { createHmac, randomUUID } from 'node:crypto';
import type { LicenseSupportCycle, Prisma } from '@prisma/client';
import { z } from 'zod';
import { withTenantId, getServiceContext, withFreshCommerceContext } from '../config/database.js';
import { packageRules, salesAllowed } from '../config/licenseRollout.js';
import { createError } from '../middleware/errorHandler.js';
import type { StepUpClaims } from './identitySecurity/stepUp.service.js';
import { audit, licenseState, receipt, type Principal } from './licenseActivation.service.js';
import { purchase, quotes } from './licenseRenewal.service.js';
import {
  agreementDocument,
  archivedAgreement,
  canonicalJson,
  keyMaterial,
  termsDigest,
} from './licensing.service.js';

type Tx = Prisma.TransactionClient;
type State = Awaited<ReturnType<typeof licenseState>>;
type Offers = Awaited<ReturnType<typeof quotes>>;
const day = 86400000;
const open = { in: ['SCHEDULED', 'RETRY'] };
const rules = () =>
  ['development', 'test'].includes(process.env.NODE_ENV ?? '')
    ? (packageRules(process.env.LICENSE_SUPPORT_MONTHLY_V1) ?? [])
    : [];
const stale = () =>
  createError(409, 'MANDATE_CHANGED', 'Refresh support renewal details and review the current offer.');
export const input = z.discriminatedUnion('action', [
  z
    .object({
      action: z.literal('START'),
      confirm: z.literal(true),
      acceptedAgreementDigest: z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .optional(),
      authorization: z.string().regex(/^[a-f0-9]{64}$/),
      expiresAt: z.string().datetime(),
    })
    .strict(),
  z.object({ action: z.literal('STOP'), mandateId: z.string().uuid() }).strict(),
]);

async function eligible(tx: Tx, s: State, offers: Offers) {
  const { tenant_id } = s.base;
  const { productId, use, support } = s.decision;
  const q = offers.find(
    (x) => x.offer.kind === 'RENEW_SUPPORT' && x.offer.unit === 'MONTH' && x.offer.count === 1,
  );
  if (
    !q ||
    q.currency !== 'NGN' ||
    !rules().includes(`${tenant_id}:${productId}`) ||
    !salesAllowed(tenant_id, productId, 'WALLET') ||
    !s.standing ||
    !support.allowed ||
    !support.endsAt ||
    !use.allowed ||
    use.mode !== 'PERPETUAL' ||
    s.ownership.epoch !== 1 ||
    s.ownership.holderType !== 'USER' ||
    s.line.units !== 1 ||
    s.terms.type !== 'SINGLE_SITE' ||
    !s.ownership.wallet_ledger_id
  )
    return;
  const transfer = await tx.licenseChange.findFirst({
    where: { ...s.base, transfer_to: { not: null } },
    orderBy: { sequence: 'desc' },
  });
  if (transfer?.kind === 'TRANSFER_OFFER' && transfer.transfer_until! > s.decision.asOf) return;
  const [owner] = await tx.$queryRaw<
    { id: number }[]
  >`SELECT id FROM users WHERE tenant_id=${tenant_id} AND id=${s.line.customer_id} AND email_verified AND account_status='ACTIVE' AND NOT is_demo FOR SHARE`;
  if (!owner) return;
  // A prior day-based amendment may have shifted the deadline away from
  // its original month anchor. Do not assume the buyer agreed to that shift.
  const anchorDay = s.rights.find((r) => r.kind === 'SUPPORT')!.starts_at!.getUTCDate();
  const lastDay = new Date(support.endsAt);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  if (support.endsAt.getUTCDate() !== Math.min(anchorDay, lastDay.getUTCDate())) return;
  const consent = {
    version: 1,
    method: 'WALLET',
    productId,
    sellerId: s.line.seller_id,
    revisionId: q.revisionId,
    termsDigest: q.termsDigest,
    ...(q.legalPolicy ? { legalPolicy: q.legalPolicy } : {}),
    terms: q.terms,
    refundPolicy: q.refundPolicy,
    offer: q.offer,
    currency: q.currency,
    total: q.total,
    tax: q.tax,
    inclusive: q.inclusive,
    taxType: q.taxType ?? null,
    taxRate: q.taxRate ?? null,
    anchorDay,
    advanceDays: 3,
    noticeDays: 7,
    retryHours: 24,
    maxAttempts: 3,
    graceDays: 0,
    cancellation: 'STOP_FUTURE_DEBITS',
  };
  return { q, consent, end: support.endsAt };
}
type Consent = NonNullable<Awaited<ReturnType<typeof eligible>>>['consent'];

// The first schedule is part of the authorization, not the payment-worker clock.
export function supportDocument(licenseId: string, c: Consent, due: Date, end: Date) {
  return archivedAgreement(
    [
      'Windels monthly support authorization · English · TEXT_V1',
      `License ${licenseId} · Product #${c.productId} · Seller #${c.sellerId} · Revision #${c.revisionId}`,
      `${c.currency} ${c.total} per month from my wallet. Price ${c.offer.amount} · Tax ${c.tax}${c.inclusive ? ' (included)' : ''}.`,
      `First payment: ${due.toISOString()}. Initial support ends: ${end.toISOString()}.`,
      `Each payment extends support by one month to day ${c.anchorDay} UTC or the last day of shorter months. Use and updates stay unchanged.`,
      `Inbox notice at least ${c.noticeDays} days before billing. Payment starts ${c.advanceDays} days before expiry.`,
      `If funds are low: up to ${c.maxAttempts} attempts, ${c.retryHours} hours apart. No payment means no extension or grace period.`,
      'Cancel before payment to stop future debits. Past payments are not refunded by cancellation.',
      'A changed price, tax or plan requires new consent.',
      '',
      'Seller terms',
      c.terms,
      '',
      'Refund policy',
      c.refundPolicy,
      ...(c.legalPolicy ? ['', 'Usage policy (JSON)', canonicalJson(c.legalPolicy)] : []),
      '',
      'I accept these terms and authorize recurring monthly wallet payments for support until I cancel.',
    ].join('\n'),
  );
}

// Read-only projection. Invalid evidence must not block the STOP action.
function evidence(value: Prisma.JsonValue) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { evidenceUnavailable: true };
  if (value.version === 1 && !('document' in value)) return {};
  const parsed = agreementDocument.safeParse(value.document);
  return value.version === 2 && parsed.success && parsed.data.sha256 === value.acceptedAgreementDigest
    ? { document: parsed.data }
    : { evidenceUnavailable: true };
}

async function proposal(tx: Tx, s: State, offers: Offers, previous: string | null) {
  const current = await eligible(tx, s, offers);
  if (!current) return;
  const { q, consent, end } = current;
  const due = new Date(+end - consent.advanceDays * day);
  if (+due - +s.decision.asOf < consent.noticeDays * day) return;
  const document = supportDocument(s.decision.licenseId, consent, due, end);
  const authorization = createHmac('sha256', keyMaterial().lookup)
    .update(`support:v2:${q.quoteId}:${previous}:${termsDigest(consent)}:${document.sha256}`)
    .digest('hex');
  return { authorization, document, due, end, consent, quoteId: q.quoteId, expiresAt: q.expiresAt };
}
function latest(tx: Tx, s: State) {
  return tx.licenseSupportCycle.findFirst({
    where: { ...s.base, owner_id: s.ownership.operatorId },
    orderBy: [{ notified_at: 'desc' }, { cycle: 'desc' }],
  });
}
export async function summary(tx: Tx, s: State, offers: Offers) {
  const last = await latest(tx, s);
  const active = last && open.in.includes(last.state);
  const offer = active ? undefined : await proposal(tx, s, offers, last?.id ?? null);
  if (!last && !offer) return null;
  // One terminal cycle per closed mandate. An audit timestamp is optional:
  // never substitute the acceptance or billing deadline for a missing STOP.
  const closed = last
    ? await tx.$queryRaw<
        Array<{
          mandateId: string;
          cycle: number;
          acceptedAt: Date;
          state: string;
          consent: Prisma.JsonValue;
          stoppedAt: Date | null;
        }>
      >`
    SELECT c.mandate_id "mandateId",c.cycle,c.accepted_at "acceptedAt",c.state,c.consent,
      CASE WHEN c.state='CANCELLED' THEN (SELECT min(a.created_at) FROM audit_logs a
        WHERE a.tenant_id=c.tenant_id AND a.user_id=c.owner_id AND a.entity_type='license'
          AND a.entity_id=c.license_id AND a.action_type='licensing.SUPPORT_STOP'
          AND a.metadata->>'mandateId'=c.mandate_id::text) END "stoppedAt"
    FROM license_support_cycles c WHERE c.tenant_id=${s.base.tenant_id} AND c.license_id=${s.key.id}
      AND c.owner_id=${s.ownership.operatorId} AND c.state IN ('CANCELLED','REVIEW','EXPIRED','UNFUNDED')
    ORDER BY c.notified_at DESC,c.id DESC LIMIT 10`
    : [];
  return {
    offer,
    history: closed.map(({ consent, ...facts }) => ({ ...facts, ...evidence(consent) })),
    last: last && {
      ...evidence(last.consent),
      acceptedAt: last.accepted_at,
      mandateId: last.mandate_id,
      cycle: last.cycle,
      state: last.state,
      due: last.due_at,
      end: last.coverage_end,
      consent:
        last.consent && typeof last.consent === 'object' && 'document' in last.consent
          ? { ...last.consent, document: undefined }
          : last.consent,
    },
  };
}
async function notify(tx: Tx, c: LicenseSupportCycle, body: string) {
  const tenant_id = c.tenant_id,
    user_id = c.owner_id;
  const n = await tx.notification.create({
    data: withTenantId({
      tenant_id,
      user_id,
      type: 'SYSTEM',
      channel: 'IN_APP',
      title: 'Monthly license support',
      body,
      data: { workspace: 'myLicenses', cycle: c.cycle },
    }),
  });
  await tx.notificationInbox.create({ data: withTenantId({ tenant_id, user_id, notification_id: n.id, priority: 'HIGH' }) });
}
async function schedule(tx: Tx, data: Prisma.LicenseSupportCycleCreateInput, total: string) {
  const c = await tx.licenseSupportCycle.create({ data });
  await notify(
    tx,
    c,
    `${c.cycle > 1 ? 'Payment confirmed. ' : ''}Support cycle ${c.cycle}: NGN ${total} from your wallet on ${c.due_at.toISOString()}. Cancel before payment in My Licenses.`,
  );
}
export async function change(
  tx: Tx,
  p: Principal,
  id: string,
  body: z.infer<typeof input>,
  token: string,
  proof?: StepUpClaims,
) {
  if (p.scope !== 'OWNER') throw stale();
  const s = await licenseState(tx, p, { publicId: id });
  const now = s.decision.asOf;
  if (body.action === 'START') {
    const age = +now - Date.parse(proof?.reauthenticatedAt ?? '');
    if (
      proof?.purpose !== 'LICENSE_SUPPORT_MANDATE' ||
      proof.userId !== p.actor ||
      proof.licenseId !== id ||
      !(age >= 0 && age <= 300000)
    )
      throw createError(401, 'STEP_UP_REQUIRED', 'Confirm your identity for this license');
  }
  const mandateId = body.action === 'START' ? randomUUID() : body.mandateId;
  const prior = await receipt(tx, p, 'SUPPORT_MANDATE', token, JSON.stringify([id, body]), mandateId);
  if (prior) return { mandateId: prior };
  const last = await latest(tx, s);
  if (body.action === 'STOP') {
    if (!last || last.mandate_id !== mandateId) throw stale();
    if (open.in.includes(last.state)) {
      await tx.licenseSupportCycle.update({ where: { id: last.id }, data: { state: 'CANCELLED' } });
      await notify(tx, last, 'Auto-renewal stopped. Existing payments and coverage are unchanged.');
    }
  } else {
    if ((last && open.in.includes(last.state)) || Date.parse(body.expiresAt) <= +now) throw stale();
    const offer = await proposal(tx, s, await quotes(tx, s, body.expiresAt), last?.id ?? null);
    if (
      !offer ||
      offer.authorization !== body.authorization ||
      offer.document.sha256 !== body.acceptedAgreementDigest
    )
      throw stale();
    await schedule(
      tx,
      {
        ...s.base,
        id: randomUUID(),
        mandate_id: mandateId,
        cycle: 1,
        owner_id: p.actor,
        consent: {
          ...offer.consent,
          version: 2,
          document: offer.document,
          acceptedAgreementDigest: body.acceptedAgreementDigest,
        },
        accepted_at: now,
        notified_at: now,
        coverage_end: offer.end,
        due_at: offer.due,
      },
      offer.consent.total,
    );
  }
  await audit(tx, p, `SUPPORT_${body.action}`, s.key.id, {
    mandateId,
    ...(body.action === 'START' ? { agreementSha256: body.acceptedAgreementDigest } : { cycle: last?.cycle }),
  });
  return { mandateId };
}

// Scan IDs only. Serialize with refunds and one-off changes wallet first, then
// the same license lock as STOP. A winning STOP also cancels a newly queued successor.
async function settle(tx: Tx, tenant: number, id: string) {
  const where = { id, tenant_id: tenant, state: open };
  const hint = await tx.licenseSupportCycle.findFirst({ where });
  if (!hint) return;
  const actor = hint.owner_id;
  await tx.$queryRaw`SELECT id FROM wallets WHERE tenant_id=${tenant} AND user_id=${actor} FOR UPDATE`;
  const p: Principal = { tenant, actor, scope: 'OWNER' };
  const s = await licenseState(tx, p, { unit: hint.license_id });
  const now = s.decision.asOf;
  const c = await tx.licenseSupportCycle.findFirst({ where: { ...where, due_at: { lte: now } } });
  if (!c) return;
  const stop = async (state: string, attempts = c.attempts) => {
    await tx.licenseSupportCycle.update({ where: { id }, data: { state, attempts } });
    await notify(tx, c, `Support auto-renewal stopped (${state}). No debit. Review coverage in My Licenses.`);
  };
  if (now >= c.coverage_end) return stop('EXPIRED');
  const expiresAt = new Date(Math.min(+now + 300000, +c.coverage_end)).toISOString();
  const current = await eligible(tx, s, await quotes(tx, s, expiresAt));
  const archive = evidence(c.consent);
  if (!current || +current.end !== +c.coverage_end || archive.evidenceUnavailable) return stop('REVIEW');
  // Only compare the economic and policy fields against the latest offer.
  // Carry the original document forward unchanged, even after a template update.
  const consent = archive.document
    ? {
        ...current.consent,
        version: 2,
        document: archive.document,
        acceptedAgreementDigest: archive.document.sha256,
      }
    : current.consent;
  if (termsDigest(consent) !== termsDigest(c.consent)) return stop('REVIEW');
  const { q } = current;
  const wallet = await tx.wallet.findFirst({ where: { tenant_id: tenant, user_id: actor } });
  if (!wallet || wallet.currency !== q.currency || wallet.is_frozen) return stop('REVIEW');
  const attempts = c.attempts + 1;
  if (wallet.balance.minus(wallet.frozen_balance).lt(q.total)) {
    const due_at = new Date(+now + day);
    if (attempts >= consent.maxAttempts || due_at >= c.coverage_end) return stop('UNFUNDED', attempts);
    await tx.licenseSupportCycle.update({ where: { id }, data: { state: 'RETRY', attempts, due_at } });
    return notify(
      tx,
      c,
      `Insufficient wallet funds. No debit. Next attempt for NGN ${q.total}: ${due_at.toISOString()}. Cancel in My Licenses.`,
    );
  }
  const result = await purchase(
    tx,
    p,
    s.decision.licenseId,
    { kind: 'RENEW_SUPPORT', quoteId: q.quoteId, acceptedTermsDigest: q.termsDigest, expiresAt },
    id,
    {
      mandateId: c.mandate_id,
      cycle: c.cycle,
      acceptedAt: c.accepted_at.toISOString(),
      document: archive.document,
    },
  );
  const paid = z
    .object({ orderId: z.number(), paidAt: z.string(), applied: z.object({ after: z.string() }) })
    .parse(result);
  await tx.licenseSupportCycle.update({
    where: { id },
    data: { state: 'PAID', paid_order_id: paid.orderId, attempts },
  });
  const end = new Date(paid.applied.after);
  await schedule(
    tx,
    {
      ...s.base,
      id: randomUUID(),
      mandate_id: c.mandate_id,
      cycle: c.cycle + 1,
      owner_id: actor,
      consent,
      accepted_at: c.accepted_at,
      notified_at: new Date(paid.paidAt),
      coverage_end: end,
      due_at: new Date(+end - consent.advanceDays * day),
    },
    q.total,
  );
}
export async function sweep() {
  for (const tenant of new Set(rules().map((pair) => Number(pair.split(':')[0])))) {
    const ctx = { ...getServiceContext('license-support'), tenantId: tenant, platformRole: null, userId: null };
    const due = await withFreshCommerceContext(ctx, (tx) =>
      tx.licenseSupportCycle.findMany({
        where: { tenant_id: tenant, state: open, due_at: { lte: new Date() } },
        orderBy: [{ due_at: 'asc' }, { id: 'asc' }],
        take: 50,
        select: { id: true },
      }),
    );
    for (const { id } of due) {
      try {
        await withFreshCommerceContext(ctx, (tx) => settle(tx, tenant, id));
      } catch {
        console.error('[sweep] support payment transaction failed', { tenant, cycleId: id });
      }
    }
  }
}
