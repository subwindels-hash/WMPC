import { reconcile } from './license-reconciliation.js';
import { Prisma } from '@prisma/client';
import type { Client } from 'pg';
import {
  agreementDigest,
  checkoutDigest,
  personalReceipt,
  packageDigest,
  termsDigest,
  termsSchema,
} from '../src/services/licensing.service.js';

type Line = {
  tenant_id: number;
  order_id: number;
  order_item_id: number;
  digital_product_id: number;
  seller_id: number;
  customer_id: number;
  accepted_at: Date | null;
  acceptance_v1: string | null;
  agreement_en_v1: string | null;
  units: number;
  linked: boolean | null;
  product: number;
  revision: number;
  terms: Prisma.JsonValue;
  policy_decision: string | null;
  policy_digest: string | null;
  policy_reviewer_id: number | null;
  policy_reviewed_at: Date | null;
  release: string | null;
  compatibility: Prisma.JsonValue;
  quoted_revision: number | null;
  quote: string | null;
  enterprise: boolean;
  checkout: string | null;
  agreement: null | {
    channel: { tenant: number; org: number; ownerMember: number; owner: number; seller: number; product: number };
    offer_en_v1: string | null;
    public_id: string;
    amount: string;
    currency: string;
    seats: number;
    offered_at: string;
    expires_at: string;
    digest: string;
  };
};

// Reconstruct from historical rows, including retired plans and withdrawn releases.
// A matching quote is not an affirmative acceptance receipt.
export function classifyLine(row: Line) {
  if (row.agreement_en_v1 && !row.acceptance_v1) return 'invalidReceipt';
  if (!row.linked) return 'brokenLink';
  const plan = termsSchema.safeParse(row.terms);
  if (!plan.success || !plan.data.terms.trim() || !plan.data.refundPolicy.trim()) return 'invalidTerms';
  if (
    plan.data.legalPolicy &&
    (row.policy_decision !== 'APPROVED' ||
      !row.policy_reviewed_at ||
      !row.policy_reviewer_id ||
      row.policy_reviewer_id === row.seller_id ||
      row.policy_digest !== termsDigest(row.terms) ||
      row.enterprise !== (plan.data.type === 'ENTERPRISE') ||
      (!row.enterprise && !row.acceptance_v1))
  )
    return 'invalidPolicy';
  if (row.enterprise) {
    const a = row.agreement;
    if (
      !a ||
      row.acceptance_v1 !== null ||
      row.accepted_at !== null ||
      !row.release ||
      row.units !== 1 ||
      plan.data.type !== 'ENTERPRISE' ||
      row.quoted_revision !== row.revision ||
      !row.checkout ||
      !/^[a-f0-9]{64}$/.test(row.checkout)
    )
      return 'invalidAgreement';
    const digest = agreementDigest(
      {
        ...a,
        amount: new Prisma.Decimal(a.amount),
        revision_id: row.revision,
        offered_at: new Date(a.offered_at),
        expires_at: new Date(a.expires_at),
      },
      termsDigest(a.channel),
      row.terms,
    );
    return digest === a.digest && digest === row.quote ? 'enterpriseAccepted' : 'invalidAgreement';
  }
  if (row.checkout !== null) return 'invalidAgreement';
  const release = row.release ? { id: row.release, compatibility: row.compatibility } : null;
  const priced = row.quoted_revision !== null || row.quote !== null;
  if (
    priced &&
    (row.quoted_revision !== row.revision ||
      row.quote !== packageDigest(row.product, row.revision, row.terms, release))
  )
    return 'invalidQuote';
  if (row.acceptance_v1 === null && row.accepted_at === null) return priced ? 'packageMatched' : 'revisionOnly';
  if (!row.accepted_at || !row.acceptance_v1) return 'invalidReceipt';
  const digest = personalReceipt(
    { ...row, revision_id: row.revision, purchased_version_id: row.release, accepted_at: row.accepted_at },
    row.quote ?? checkoutDigest(row.terms, release),
  );
  return digest === row.acceptance_v1 ? 'personalAccepted' : 'invalidReceipt';
}

// Called inside license-check's read-only, repeatable-read runtime scope. A cursor
// bounds application memory, and LEFT JOINs keep broken references in the census.
export async function contractInventory(db: Client, tenantId: number) {
  const counts = {
    revisionOnly: 0,
    packageMatched: 0,
    enterpriseAccepted: 0,
    personalAccepted: 0,
    invalidReceipt: 0,
    invalidPolicy: 0,
    brokenLink: 0,
    invalidTerms: 0,
    invalidQuote: 0,
    invalidAgreement: 0,
  };
  let lines = 0;
  let units = 0;
  await db.query(
    `DECLARE contract_lines NO SCROLL CURSOR FOR
    SELECT l.tenant_id, l.order_id, l.order_item_id, l.digital_product_id, l.seller_id, l.customer_id,
      r.policy_decision, r.policy_reviewer_id, r.policy_reviewed_at, r.policy_digest,
      l.accepted_at, l.acceptance_v1, l.agreement_en_v1, l.units, l.revision_id revision, r.terms, i.product_id product,
      i.license_revision_id quoted_revision, i.license_quote_digest quote,
      v.id release, v.compatibility, l.checkout_digest checkout, l.agreement_id IS NOT NULL enterprise,
      (r.published_at IS NOT NULL AND d.id IS NOT NULL AND i.id IS NOT NULL AND o.id IS NOT NULL
        AND (l.purchased_version_id IS NULL OR v.id IS NOT NULL)
        AND i.total_price=i.unit_price*l.units AND i.unit_price>0
        AND (l.agreement_id IS NOT NULL OR (ltrim(i.unit_price::text,'0')=ltrim(r.terms#>>'{price,amount}','0')
          AND o.currency=r.terms#>>'{price,currency}'))) linked,
      CASE WHEN a.id IS NOT NULL THEN jsonb_build_object(
        'channel',jsonb_build_object('tenant',a.tenant_id,'org',a.org_id,'ownerMember',a.owner_member_id,
          'owner',a.owner_id,'seller',a.seller_id,'product',a.product_id),
        'offer_en_v1',a.offer_en_v1,'public_id',a.public_id,'amount',a.amount::text,'currency',a.currency,'seats',a.seats,
        'offered_at',a.offered_at,'expires_at',a.expires_at,'digest',a.digest) END agreement
    FROM license_lines l
    LEFT JOIN license_plan_revisions r ON r.tenant_id=l.tenant_id AND r.id=l.revision_id
      AND r.digital_product_id=l.digital_product_id AND r.seller_id=l.seller_id
    LEFT JOIN digital_products d ON d.tenant_id=l.tenant_id AND d.id=l.digital_product_id
    LEFT JOIN orders o ON o.tenant_id=l.tenant_id AND o.id=l.order_id
      AND o.customer_id=l.customer_id AND o.vendor_id=l.seller_id
    LEFT JOIN order_items i ON i.tenant_id=l.tenant_id AND i.id=l.order_item_id AND i.order_id=o.id
      AND i.product_id=d.product_id AND i.quantity=l.units
    LEFT JOIN product_versions v ON v.tenant_id=l.tenant_id AND v.id=l.purchased_version_id
      AND v.digital_product_id=l.digital_product_id AND v.seller_id=l.seller_id
    LEFT JOIN license_agreements a ON a.tenant_id=l.tenant_id AND a.id=l.agreement_id
      AND a.owner_id=l.customer_id AND a.seller_id=l.seller_id AND a.digital_product_id=l.digital_product_id
      AND a.product_id=i.product_id AND a.revision_id=l.revision_id AND a.decision='ACCEPTED'
      AND a.decided_at>=a.offered_at AND a.decided_at<a.expires_at AND a.amount=i.unit_price AND a.currency=o.currency
    WHERE l.tenant_id=$1`,
    [tenantId],
  );
  for (;;) {
    const { rows } = await db.query<Line>('FETCH FORWARD 128 FROM contract_lines');
    for (const row of rows) {
      counts[classifyLine(row)]++;
      lines++;
      units += row.units;
    }
    if (rows.length < 128) break;
  }
  await db.query('CLOSE contract_lines');
  // Count from orders too: a missing line cannot be found by scanning lines alone.
  const {
    rows: [gap],
  } = await db.query<{ mismatches: number }>(
    `
    SELECT count(*)::int mismatches FROM orders o LEFT JOIN (
      SELECT order_id, sum(units) units FROM license_lines WHERE tenant_id=$1 GROUP BY order_id
    ) l ON l.order_id=o.id
    WHERE o.tenant_id=$1 AND o.managed_units<>coalesce(l.units,0)`,
    [tenantId],
  );
  const reconciliation = await reconcile(db, tenantId);
  const unresolved =
    counts.brokenLink +
    counts.invalidTerms +
    counts.invalidQuote +
    counts.invalidAgreement +
    counts.invalidPolicy +
    counts.invalidReceipt;
  return {
    reconciliation,
    ok: reconciliation.discrepancies === 0 && lines > 0 && unresolved === 0 && gap.mismatches === 0,
    orderUnitMismatches: gap.mismatches,
    tenantId,
    lines,
    units,
    counts,
    unresolved,
    termsOnly: counts.revisionOnly + counts.packageMatched,
    productionAuthorized: false,
  };
}
