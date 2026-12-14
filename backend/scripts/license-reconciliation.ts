import { Prisma } from '@prisma/client';
import type { Client } from 'pg';
import { z } from 'zod';
import {
  addOn,
  agreementDocument,
  planInput,
  rightWindow,
  termsDigest,
} from '../src/services/licensing.service.js';

// Use the same tenant-limited read-only snapshot as the base contract census.
// No IDs, document contents or monetary amounts leave this module.
async function scan<T extends Record<string, unknown>>(
  db: Client,
  tenant: number,
  sql: string,
  visit: (row: T) => void,
) {
  await db.query(`DECLARE evidence_rows NO SCROLL CURSOR FOR ${sql}`, [tenant]);
  for (;;) {
    const { rows } = await db.query<T>('FETCH FORWARD 64 FROM evidence_rows');
    for (const row of rows) visit(row);
    if (rows.length < 64) break;
  }
  await db.query('CLOSE evidence_rows');
}

const money = z.string().regex(/^\d{1,10}\.\d{2}$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const date = z.string().datetime();
const id = z.number().int().positive();
const price = { currency: z.string(), total: money, tax: money, inclusive: z.boolean() };
const archive = { document: agreementDocument.optional(), acceptedAgreementDigest: hash.optional() };
const upgrade = z.object({
  kind: z.literal('UPGRADE'),
  count: id,
  amount: money,
  sourceRevisionId: id,
  sourcePrice: money,
  targetPrice: money,
  coverage: z
    .array(
      z.object({
        kind: z.enum(['SUPPORT', 'UPDATE']),
        after: z.union([date, z.enum(['NONE', 'PERPETUAL'])]),
      }),
    )
    .length(2),
});
const purchase = z.object({
  ...price,
  ...archive,
  orderId: id,
  orderNumber: z.string(),
  revisionId: id,
  termsDigest: hash,
  acceptedAt: date.optional(),
  paidAt: date,
  mandateId: z.string().uuid().optional(),
  cycle: id.optional(),
  offer: z.union([addOn, upgrade]),
  applied: z.object({ right: z.string(), before: z.union([id, date, z.null()]), after: z.union([id, date]) }),
});
const consent = z.object({
  ...price,
  ...archive,
  version: z.union([z.literal(1), z.literal(2)]),
  method: z.literal('WALLET'),
  revisionId: id,
  productId: id,
  sellerId: id,
  termsDigest: hash,
  terms: z.string(),
  refundPolicy: z.string(),
  offer: addOn,
  anchorDay: id.max(31),
  advanceDays: z.literal(3),
  noticeDays: z.literal(7),
  retryHours: z.literal(24),
  maxAttempts: z.literal(3),
  graceDays: z.literal(0),
  cancellation: z.literal('STOP_FUTURE_DEBITS'),
});

type Revision = { terms: Prisma.JsonValue; approved: string | null };
function revision(row: Revision, digest: string) {
  const t = planInput.safeParse(row.terms).data;
  if (!t || termsDigest(row.terms) !== digest || (t.legalPolicy && row.approved !== digest)) return;
  return t;
}
function amountMatches(p: z.infer<typeof purchase> | z.infer<typeof consent>) {
  return new Prisma.Decimal(p.offer.amount).plus(p.inclusive ? 0 : p.tax).eq(p.total);
}

type Change = Revision & {
  purchase: Prisma.JsonValue;
  kind: string;
  paid: boolean;
  refunded: string | null;
  linked: boolean;
  paid_at: Date | null;
  subtotal: string;
  total: string;
  tax: string;
  currency: string;
  cycle_link: boolean;
  base_revision: number;
  base_price: string;
  cap: number | null;
  rights: Record<string, string> | null;
};
// Compare a historical promise as a floor. Later extensions or a perpetual
// upgrade may legitimately exceed it. Never treat an expired right as missing.
function covered(row: Change, kind: string, after: string) {
  const current = row.rights?.[kind];
  if (!current) return false;
  return after === 'NONE' || current === 'PERPETUAL' || Date.parse(current) >= Date.parse(after);
}
export function classifyChange(row: Change) {
  const p = purchase.safeParse(row.purchase).data;
  if (
    !p ||
    p.offer.kind !== row.kind ||
    !row.linked ||
    !row.paid_at ||
    p.paidAt !== row.paid_at.toISOString()
  )
    return 'invalidReceipt';
  if (
    p.document?.sha256 !== p.acceptedAgreementDigest ||
    !!p.document !== !!p.acceptedAt ||
    (p.acceptedAt && Date.parse(p.acceptedAt) > +row.paid_at)
  )
    return 'invalidReceipt';
  if (!row.cycle_link) return 'invalidMandate';
  const t = revision(row, p.termsDigest);
  if (!t || t.price.currency !== p.currency) return 'invalidPlan';
  if (
    !amountMatches(p) ||
    p.total !== row.total ||
    p.currency !== row.currency ||
    p.tax !== row.tax ||
    p.offer.amount !== row.subtotal
  )
    return 'paymentReview';
  const { offer, applied } = p;
  if (offer.kind === 'UPGRADE') {
    if (
      t.upgradeFromRevisionId !== row.base_revision ||
      offer.sourceRevisionId !== row.base_revision ||
      offer.sourcePrice !== row.base_price ||
      offer.targetPrice !== t.price.amount ||
      !new Prisma.Decimal(offer.sourcePrice).plus(offer.amount).eq(offer.targetPrice) ||
      new Set(offer.coverage.map((c) => c.kind)).size !== 2
    )
      return 'invalidPlan';
  } else if (!t.addOns?.some((a) => termsDigest(a) === termsDigest(offer))) return 'invalidPlan';
  if (row.refunded === 'ORDER_CANCELLED') return 'cancelled';
  if (row.refunded === 'ORDER_REFUND') return 'refunded';
  if (!row.paid || row.refunded) return 'paymentReview';
  if (offer.kind === 'UPGRADE' || offer.kind === 'ADD_SEATS') {
    if (
      applied.right !== 'SEATS' ||
      typeof applied.before !== 'number' ||
      typeof applied.after !== 'number' ||
      applied.before + offer.count !== applied.after ||
      !row.cap ||
      row.cap < applied.after ||
      (offer.kind === 'UPGRADE' && !offer.coverage.every((c) => covered(row, c.kind, c.after)))
    )
      return 'rightsReview';
  } else {
    if (
      applied.right !== offer.kind.slice(6) ||
      typeof applied.after !== 'string' ||
      typeof applied.before === 'number' ||
      Date.parse(applied.after) <= Math.max(+row.paid_at, applied.before ? Date.parse(applied.before) : 0) ||
      !covered(row, applied.right, applied.after)
    )
      return 'rightsReview';
    const prior = applied.before ? new Date(applied.before) : null;
    const anchor = prior && prior > row.paid_at ? prior : row.paid_at;
    // An earlier monthly start can restore day 29–31 after a short month.
    // Later lapses reset starts_at, so don't infer it from today's right.
    const term = { mode: 'FINITE' as const, unit: offer.unit, count: offer.count };
    const after = new Date(applied.after);
    const day = anchor === prior && offer.unit === 'MONTH' ? after.getUTCDate() : anchor.getUTCDate();
    if (
      (day > anchor.getUTCDate() &&
        new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0)).getUTCDate() !==
          anchor.getUTCDate()) ||
      +rightWindow(anchor, term, day).ends_at! !== +after
    )
      return 'rightsReview';
  }
  return p.document ? 'archived' : 'legacy';
}

type Cycle = Revision & {
  consent: Prisma.JsonValue;
  linked: boolean;
  chain: boolean;
  settlement: boolean;
  state: string;
};
export function classifyCycle(row: Cycle) {
  const c = consent.safeParse(row.consent).data;
  if (
    !c ||
    !row.linked ||
    c.document?.sha256 !== c.acceptedAgreementDigest ||
    (c.version === 2) !== !!c.document ||
    !amountMatches(c)
  )
    return 'invalidConsent';
  const t = revision(row, c.termsDigest);
  if (
    !t ||
    c.currency !== 'NGN' ||
    t.price.currency !== c.currency ||
    c.terms !== t.terms ||
    c.refundPolicy !== t.refundPolicy ||
    c.offer.kind !== 'RENEW_SUPPORT' ||
    c.offer.unit !== 'MONTH' ||
    c.offer.count !== 1 ||
    !t.addOns?.some((a) => termsDigest(a) === termsDigest(c.offer))
  )
    return 'invalidConsent';
  if (!row.chain) return 'brokenChain';
  if (!row.settlement) return 'invalidSettlement';
  return c.version === 2 ? 'archived' : 'legacy';
}

const issues = `WITH issued AS (
  SELECT l.id,l.units,o.paid_at,o.status,count(k.id) n,
    count(*) FILTER (WHERE NOT o.is_demo AND o.gift_card_id IS NULL AND o.total_amount>0 AND o.status<>'PENDING'
      AND k.unit_ordinal BETWEEN 1 AND l.units AND k.assigned_to_user_id=l.customer_id
      AND k.seller_id=l.seller_id AND k.digital_product_id=l.digital_product_id AND
      CASE WHEN o.payment_method='WALLET' THEN w.id IS NOT NULL AND a.id IS NOT NULL AND c.source_fact_id='wallet:'||w.id
      ELSE g.id IS NOT NULL AND c.source_fact_id='gateway:'||g.id END) proven,
    count(*) FILTER (WHERE k.id IS NOT NULL AND 3=(SELECT count(DISTINCT r.kind) FROM license_rights r
      WHERE r.tenant_id=l.tenant_id AND r.license_id=k.id AND r.kind IN ('SUPPORT','USE','UPDATE'))) rights
  FROM license_lines l JOIN orders o ON o.tenant_id=l.tenant_id AND o.id=l.order_id
  LEFT JOIN license_keys k ON k.tenant_id=l.tenant_id AND k.base_line_id=l.id
  LEFT JOIN license_changes c ON c.tenant_id=k.tenant_id AND c.license_id=k.id AND c.sequence=1 AND c.kind='ISSUE'
  LEFT JOIN wallet_ledger w ON w.tenant_id=l.tenant_id AND w.id=c.wallet_ledger_id AND w.amount=o.total_amount
    AND w.related_entity='order' AND w.related_entity_id=o.id AND w.category='PURCHASE' AND w.type='DEBIT'
    AND w.status='COMPLETED' AND w.reversed_by IS NULL
  LEFT JOIN wallets a ON a.tenant_id=l.tenant_id AND a.id=w.wallet_id AND a.user_id=l.customer_id AND a.currency=o.currency
  LEFT JOIN payment_transactions g ON g.tenant_id=l.tenant_id AND g.id=c.payment_transaction_id AND g.order_id=o.id
    AND g.user_id=l.customer_id AND g.amount=o.total_amount AND g.currency=o.currency AND g.status='SUCCESS'
    AND g.gateway::text=o.payment_method::text AND g.gateway_reference=o.payment_reference AND length(g.metadata->>'verified_at')>0
  WHERE l.tenant_id=$1 GROUP BY l.id,o.id
) SELECT count(*) FILTER (WHERE paid_at IS NULL AND n=0 AND status IN ('PENDING','CANCELLED'))::int unpaid,
  count(*) FILTER (WHERE paid_at IS NOT NULL AND n=units AND proven=n AND rights=n)::int matched,
  count(*) FILTER (WHERE (paid_at IS NULL AND (n>0 OR status NOT IN ('PENDING','CANCELLED'))) OR
    (paid_at IS NOT NULL AND (n<>units OR proven<>n OR rights<>n)))::int review FROM issued`;

const changes = `SELECT c.kind,c.purchase,k.activation_cap cap,l.revision_id base_revision,i.unit_price::text base_price,
  o.subtotal::text,o.total_amount::text total,o.tax_amount::text tax,o.currency,o.paid_at,
  license_change_paid(c.tenant_id,c.license_id,c.change_order_id,c.wallet_ledger_id) paid,
  license_refund_state(c.tenant_id,c.change_order_id,c.license_id) refunded,
  (o.id::text=c.purchase->>'orderId' AND o.order_number=c.purchase->>'orderNumber' AND l.agreement_id IS NULL
    AND (c.upgrade_revision_id IS NULL OR c.upgrade_revision_id=r.id)) linked,
  r.terms,CASE WHEN r.policy_decision='APPROVED' THEN r.policy_digest END approved,
  (SELECT jsonb_object_agg(x.kind,coalesce(x.ends_at::text,x.mode::text)) FROM license_rights x
    WHERE x.tenant_id=c.tenant_id AND x.license_id=c.license_id) rights,
  CASE WHEN sc.id IS NULL THEN NOT (c.purchase ?| ARRAY['mandateId','cycle']) ELSE
    c.kind='RENEW_SUPPORT' AND sc.state='PAID' AND sc.mandate_id::text=c.purchase->>'mandateId'
      AND sc.cycle::text=c.purchase->>'cycle' AND c.source_fact_id='amend:'||sc.id::text END cycle_link
  FROM license_changes c
  LEFT JOIN license_keys k ON k.tenant_id=c.tenant_id AND k.id=c.license_id
  LEFT JOIN license_lines l ON l.tenant_id=c.tenant_id AND l.id=k.base_line_id
  LEFT JOIN order_items i ON i.tenant_id=c.tenant_id AND i.id=l.order_item_id
  LEFT JOIN orders o ON o.tenant_id=c.tenant_id AND o.id=c.change_order_id
  LEFT JOIN license_plan_revisions r ON r.tenant_id=c.tenant_id AND r.id::text=c.purchase->>'revisionId'
    AND r.digital_product_id=l.digital_product_id AND r.seller_id=l.seller_id AND r.published_at IS NOT NULL
  LEFT JOIN license_support_cycles sc ON sc.tenant_id=c.tenant_id AND sc.license_id=c.license_id AND sc.paid_order_id=c.change_order_id
  WHERE c.tenant_id=$1 AND c.change_order_id IS NOT NULL`;

const cycles = `SELECT s.state,s.consent,r.terms,CASE WHEN r.policy_decision='APPROVED' THEN r.policy_digest END approved,
  (s.owner_id=l.customer_id AND s.consent->>'productId'=i.product_id::text AND s.consent->>'sellerId'=l.seller_id::text
    AND l.agreement_id IS NULL AND l.units=1) linked,
  ((s.cycle=1 OR (prev.state='PAID' AND prev.license_id=s.license_id AND prev.owner_id=s.owner_id AND
    prev.consent=s.consent AND prev.accepted_at=s.accepted_at)) AND (s.state<>'PAID' OR successor.id IS NOT NULL)) chain,
  ((s.state<>'PAID' AND s.paid_order_id IS NULL) OR (s.state='PAID' AND c.kind='RENEW_SUPPORT' AND c.source_fact_id='amend:'||s.id::text
    AND c.purchase->>'mandateId'=s.mandate_id::text AND c.purchase->>'cycle'=s.cycle::text
    AND (s.consent->>'version'='1' OR c.purchase->>'acceptedAt'=to_char(s.accepted_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
    AND c.purchase->>'paidAt'=to_char(successor.notified_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    AND c.purchase->'document' IS NOT DISTINCT FROM s.consent->'document'
    AND c.purchase->'offer'=s.consent->'offer' AND c.purchase->'total'=s.consent->'total'
    AND c.purchase->'termsDigest'=s.consent->'termsDigest' AND c.purchase->'revisionId'=s.consent->'revisionId'
    AND c.purchase->'tax'=s.consent->'tax' AND c.purchase->'inclusive'=s.consent->'inclusive'
    AND c.purchase#>>'{applied,before}'=to_char(s.coverage_end AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    AND c.purchase#>>'{applied,after}'=to_char(successor.coverage_end AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) settlement
  FROM license_support_cycles s
  LEFT JOIN license_keys k ON k.tenant_id=s.tenant_id AND k.id=s.license_id
  LEFT JOIN license_lines l ON l.tenant_id=s.tenant_id AND l.id=k.base_line_id
  LEFT JOIN order_items i ON i.tenant_id=s.tenant_id AND i.id=l.order_item_id
  LEFT JOIN license_plan_revisions r ON r.tenant_id=s.tenant_id AND r.id::text=s.consent->>'revisionId'
    AND r.digital_product_id=l.digital_product_id AND r.seller_id=l.seller_id AND r.published_at IS NOT NULL
  LEFT JOIN license_support_cycles prev ON prev.tenant_id=s.tenant_id AND prev.mandate_id=s.mandate_id AND prev.cycle=s.cycle-1
  LEFT JOIN license_support_cycles successor ON successor.tenant_id=s.tenant_id AND successor.mandate_id=s.mandate_id AND successor.cycle=s.cycle+1
  LEFT JOIN license_changes c ON c.tenant_id=s.tenant_id AND c.license_id=s.license_id AND c.change_order_id=s.paid_order_id
  WHERE s.tenant_id=$1`;

export async function reconcile(db: Client, tenant: number) {
  const {
    rows: [issuance],
  } = await db.query<{ matched: number; unpaid: number; review: number }>(issues, [tenant]);
  const amendments = {
    archived: 0,
    legacy: 0,
    cancelled: 0,
    refunded: 0,
    invalidReceipt: 0,
    invalidPlan: 0,
    invalidMandate: 0,
    paymentReview: 0,
    rightsReview: 0,
  };
  const support = {
    archived: 0,
    legacy: 0,
    invalidConsent: 0,
    brokenChain: 0,
    invalidSettlement: 0,
    stoppedForReview: 0,
  };
  await scan<Change>(db, tenant, changes, (row) => {
    amendments[classifyChange(row)]++;
  });
  await scan<Cycle>(db, tenant, cycles, (row) => {
    support[classifyCycle(row)]++;
    if (row.state === 'REVIEW') support.stoppedForReview++;
  });
  // The settlement writer records this marker in the same transaction. Scan
  // the order side too, since a missing change cannot flag itself.
  const {
    rows: [gap],
  } = await db.query<{ missing: number }>(
    `
    SELECT count(DISTINCT h.order_id)::int missing FROM order_status_history h
    JOIN orders o ON o.tenant_id=h.tenant_id AND o.id=h.order_id
    LEFT JOIN license_changes c ON c.tenant_id=h.tenant_id AND c.change_order_id=h.order_id
    WHERE h.tenant_id=$1 AND h.status='PENDING' AND h.note='License amendment'
      AND o.paid_at IS NOT NULL AND c.id IS NULL`,
    [tenant],
  );
  const discrepancies =
    gap.missing +
    issuance.review +
    amendments.invalidReceipt +
    amendments.invalidPlan +
    amendments.invalidMandate +
    amendments.paymentReview +
    amendments.rightsReview +
    support.invalidConsent +
    support.brokenChain +
    support.invalidSettlement;
  return { issuance, amendments, support, missingAmendments: gap.missing, discrepancies };
}
