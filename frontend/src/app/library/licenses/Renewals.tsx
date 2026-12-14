import { AgreementText, type Agreement } from '@/components/licensing/AgreementText';
import { PolicySummary } from '@/components/licensing/LegalPolicy';
import type { LegalPolicy } from '@/components/licensing/terms';
import MonthlySupport, { type SupportRenewal } from './MonthlySupport';
import { useState } from 'react';
import Link from 'next/link';
import { names, quantity, type AddOn } from '@/components/licensing/terms';
import {
  date,
  Loading,
  Modal,
  muted,
  Notice,
  primary,
  secondary,
  useAction,
  usePages,
  write,
} from '@/components/licensing/shared';

type Effect = { before: string | number | null; after: string | number };
type Upgrade = {
  kind: 'UPGRADE';
  source: string;
  target: string;
  count: number;
  amount: string;
  sourcePrice: string;
  targetPrice: string;
  coverage: { kind: 'SUPPORT' | 'UPDATE'; before: string; after: string }[];
};
const title = (o: AddOn | Upgrade) =>
  o.kind === 'UPGRADE' ? `Upgrade: ${o.source} → ${o.target}` : names[o.kind];
const extra = (o: AddOn | Upgrade) => (o.kind === 'UPGRADE' ? `${o.count} slots` : quantity(o));
const coverage = (value: string) =>
  value === 'NONE' ? 'Not included' : value === 'PERPETUAL' ? 'Perpetual' : new Date(value).toLocaleString();
function UpgradeDetails({ offer: o, currency }: { offer: Upgrade; currency: string }) {
  return (
    <div className="space-y-2 rounded-lg bg-orange-50 p-3 text-sm">
      <p>
        {currency} {o.targetPrice} − {currency} {o.sourcePrice} credit = {currency} {o.amount}
      </p>
      {o.coverage.map((r) => (
        <p key={r.kind}>
          {r.kind === 'SUPPORT' ? 'Support' : 'Updates'}: {coverage(r.before)} → {coverage(r.after)}
        </p>
      ))}
      <p>
        Coverage is measured from your original purchase. Existing renewals, extra slots, installations and
        perpetual use stay in place. Download limits do not reset.
      </p>
    </div>
  );
}
type Summary = { offer: AddOn | Upgrade; currency: string; total: string; inclusive: boolean; tax: string };
type Quote = Summary & {
  document?: Agreement;
  preview: Effect;
  quoteId: string;
  expiresAt: string;
  termsDigest: string;
  terms: string;
  legalPolicy?: LegalPolicy;
  refundPolicy: string;
};
type Receipt = Summary & {
  document?: Agreement;
  evidenceUnavailable?: boolean;
  cycle?: number;
  orderId: number;
  orderNumber: string;
  paidAt: string;
  acceptedAt?: string;
  applied: Effect;
};
const format = (value: Effect['before']) =>
  typeof value === 'number' ? `${value} slots` : value ? new Date(value).toLocaleString() : 'Not included';
export default function Renewals({ licenseId, refresh }: { licenseId: string; refresh: () => void }) {
  const path = `/licensing/me/licenses/${licenseId}/renewals`;
  const page = usePages<Receipt, { offers: Quote[]; supportRenewal?: SupportRenewal }>(path);
  const [quote, choose] = useState<Quote>();
  const [accepted, accept] = useState(false);
  const [paid, setPaid] = useState<Receipt>();
  const action = useAction();
  if (!page.data) return <Loading {...page} />;
  return (
    <>
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h3 className="font-bold">Renewals, upgrades & add-ons</h3>
          <p className={muted}>
            One-time purchases never enroll you in auto-renewal. Your license key and installations stay the same.
          </p>
        </div>
        <button className={secondary} onClick={page.first}>
          Refresh prices
        </button>
      </div>
      {page.data.supportRenewal && (
        <MonthlySupport licenseId={licenseId} value={page.data.supportRenewal} refresh={page.first} />
      )}
      {paid && (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          Payment confirmed · {title(paid.offer)}: {format(paid.applied.after)}
        </p>
      )}
      {!page.data.offers.length && (
        <p className={muted}>No paid changes are currently available for this license.</p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {page.data.offers.map((q) => (
          <article key={q.quoteId} className="space-y-3 rounded-xl border p-4">
            <h4 className="font-semibold">
              {title(q.offer)} · +{extra(q.offer)}
            </h4>
            <p className={muted}>
              {format(q.preview.before)} → {format(q.preview.after)}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>
                {q.currency} {q.total}
              </strong>
              <button
                className={secondary}
                disabled={paid?.offer.kind === q.offer.kind && paid.applied.before === q.preview.before}
                onClick={() => {
                  choose(q);
                  accept(false);
                }}
                aria-label={`Review ${title(q.offer)}`}
              >
                Review
              </button>
            </div>
          </article>
        ))}
      </div>
      <h3 className="border-t pt-4 font-bold">Payment history</h3>
      {!page.items?.length && <p className={muted}>No paid changes yet.</p>}
      {page.items?.map((r) => (
        <div className="flex flex-wrap justify-between gap-3 border-b pb-3 text-sm" key={r.orderId}>
          <div>
            <strong>
              {title(r.offer)} · +{extra(r.offer)}
            </strong>
            <p className={muted}>
              {date(r.paidAt)} · {r.currency} {r.total}
            </p>
            <p>
              {format(r.applied.before)} → {format(r.applied.after)}
            </p>
            {r.acceptedAt && <p className={muted}>Authorized {date(r.acceptedAt)}</p>}
            {r.cycle && <p>Monthly support · Cycle {r.cycle}</p>}
            {r.document ? (
              <AgreementText
                archived
                agreement={r.document}
                title={r.cycle ? 'Original monthly authorization' : 'Accepted amendment'}
              />
            ) : r.evidenceUnavailable ? (
              <p role="alert">Agreement verification failed. Contact support with the order number.</p>
            ) : (
              <p className={muted}>No separate text archive was saved for this payment.</p>
            )}
            {r.offer.kind === 'UPGRADE' && (
              <details>
                <summary>Upgrade details</summary>
                <UpgradeDetails offer={r.offer} currency={r.currency} />
              </details>
            )}
          </div>
          <Link className="text-orange-800 underline" href={`/orders?id=${r.orderId}`}>
            {r.orderNumber}
          </Link>
        </div>
      ))}
      {page.pager}
      {quote && (
        <Modal title={`Review ${title(quote.offer)}`} busy={action.busy} close={() => choose(undefined)}>
          <div className="space-y-4 text-sm">
            <strong>
              +{extra(quote.offer)} · {format(quote.preview.before)} → {format(quote.preview.after)}
            </strong>
            {quote.offer.kind === 'UPGRADE' ? (
              <UpgradeDetails offer={quote.offer} currency={quote.currency} />
            ) : (
              quote.offer.kind !== 'ADD_SEATS' && (
                <p>
                  Coverage starts at payment or the current expiry, whichever is later. The date shown is an
                  estimate. This does not reset download limits.
                </p>
              )
            )}
            <div className="space-y-1 rounded-lg bg-slate-50 p-3">
              <p>
                Price: {quote.currency} {quote.offer.amount}
              </p>
              <p>
                Tax{quote.inclusive ? ' (included)' : ''}: {quote.currency} {quote.tax}
              </p>
              <strong>
                Total: {quote.currency} {quote.total}
              </strong>
              <p className={muted}>Quote expires at {new Date(quote.expiresAt).toLocaleTimeString()}</p>
            </div>
            <PolicySummary policy={quote.legalPolicy} />
            <p className="whitespace-pre-wrap">{quote.terms}</p>
            <p className="whitespace-pre-wrap">Refund policy: {quote.refundPolicy}</p>
            {quote.document ? (
              <AgreementText agreement={quote.document} title="One-time amendment" />
            ) : (
              <p role="alert">Agreement unavailable. Refresh prices before paying.</p>
            )}
            <label className="flex items-start gap-2">
              <input type="checkbox" checked={accepted} onChange={(e) => accept(e.target.checked)} />I accept these
              terms and authorize this one-time wallet payment.
            </label>
            <Notice error={action.error} />
            <button
              className={primary}
              disabled={action.busy || !accepted || !quote.document}
              onClick={() =>
                action.run(async () => {
                  const result = await write<Receipt>(path, {
                    quoteId: quote.quoteId,
                    kind: quote.offer.kind,
                    expiresAt: quote.expiresAt,
                    acceptedTermsDigest: quote.termsDigest,
                    acceptedAgreementDigest: quote.document?.sha256,
                  });
                  setPaid(result);
                  choose(undefined);
                  page.first();
                  refresh();
                }, 'License updated')
              }
            >
              Pay {quote.currency} {quote.total} from wallet
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
