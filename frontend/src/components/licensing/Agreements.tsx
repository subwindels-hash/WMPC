'use client';
import { useState } from 'react';
import { AgreementText, type Agreement } from './AgreementText';
import { TermsView } from './Offer';
import {
  card,
  field,
  human,
  label,
  Loading,
  muted,
  Notice,
  primary,
  secondary,
  useAction,
  usePages,
  write,
} from './shared';
import type { Terms } from './terms';

type Revision = { revisionId: number; revision: number; terms: Terms };
type Quote = {
  document?: Agreement;
  agreementId: string;
  digest: string;
  revision: number;
  terms: Terms;
  seats: number;
  state: string;
  expiresAt: string;
  decidedAt: string | null;
  redeemed?: boolean;
  canCheckout?: boolean;
  orderId?: number;
};
type Inbox = { product: string; organization: string; sellerId: number; channel?: string; available?: Revision[] };
const stamp = (v: string) => new Date(v).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
type Total = {
  amount: string;
  tax: string;
  total: string;
  currency: string;
  expiresAt: string;
  checkoutDigest: string;
  version: string;
};
function WalletCheckout({ quote, organization, refresh }: { quote: Quote; organization: string; refresh: () => void }) {
  const [preview, setPreview] = useState<Total>();
  const action = useAction();
  const ref = { agreementId: quote.agreementId, digest: quote.digest };
  const path = '/licensing/me/agreements';
  return (
    <div className="space-y-3 rounded-lg border border-slate-200 p-4 text-sm">
      <p>
        Pay from your wallet. <strong>{organization}</strong> will own the license. You must remain its verified owner
        to manage access. Team delegation lasts up to 365 days, subject to license eligibility.
      </p>
      <p className={muted}>Pay by {stamp(quote.expiresAt)}. Acceptance alone does not reserve a payment.</p>
      <Notice error={action.error} />
      {!preview ? (
        <button
          disabled={action.busy}
          className={secondary}
          onClick={() =>
            void action.run(async () => {
              setPreview(await write<Total>(path, { ...ref, action: 'REVIEW_TOTAL' }));
            }, 'Wallet total ready for review')
          }
        >
          Review wallet total
        </button>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void action.run(async () => {
              try {
                await write(path, {
                  ...ref,
                  action: 'PAY_WALLET',
                  confirm: true,
                  checkoutDigest: preview.checkoutDigest,
                  expiresAt: preview.expiresAt,
                });
              } finally {
                setPreview(undefined);
                refresh();
              }
            }, 'Organization license purchased');
          }}
        >
          <p>
            Stable release {preview.version} · Total valid until {stamp(preview.expiresAt)}
          </p>
          <dl>
            {Object.entries({ 'Before tax': preview.amount, Tax: preview.tax, 'Wallet debit': preview.total }).map(
              ([label, value]) => (
                <div key={label} className="flex justify-between gap-2 border-b py-2">
                  <dt>{label}</dt>
                  <dd className="font-semibold">
                    {preview.currency} {value}
                  </dd>
                </div>
              ),
            )}
          </dl>
          <label className="flex items-start gap-2">
            <input type="checkbox" required />I authorize this wallet debit for one organization license with{' '}
            {quote.seats} team seats.
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={action.busy} className={secondary} onClick={() => setPreview(undefined)}>
              Cancel
            </button>
            <button disabled={action.busy} className={primary}>
              Pay {preview.currency} {preview.total} from wallet
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function Agreements({ productId, onPurchase }: { productId?: number; onPurchase?: () => void }) {
  const vendor = productId !== undefined;
  const path = vendor ? `/products/${productId}/agreements` : '/licensing/me/agreements';
  const page = usePages<Quote, Inbox>(path);
  const [choice, setChoice] = useState<number>();
  const [confirm, setConfirm] = useState('');
  const action = useAction();
  const data = page.data;
  if (!data) return <Loading {...page} />;
  const selected = data.available?.find((r) => r.revisionId === choice);
  function submit(body: object) {
    void action.run(async () => {
      try {
        await write(path, body);
      } finally {
        setConfirm('');
        setChoice(undefined);
        page.first();
      }
    }, 'Quote updated');
  }
  return (
    <section className={`${card} space-y-4`} aria-label="Enterprise quotes">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className={muted}>Enterprise quotes · {data.organization}</p>
          <h2 className="text-lg font-bold">
            {data.product} · Seller #{data.sellerId}
          </h2>
        </div>
        <button
          className={secondary}
          onClick={() => {
            setConfirm('');
            page.first();
          }}
          disabled={action.busy}
        >
          Refresh quotes
        </button>
      </div>
      <p className="text-sm">
        One license per quote. Team seats are separate from activation slots. Accepting records the terms only. No
        payment is taken and no license is issued.
      </p>
      {vendor &&
        (data.available?.length ? (
          <form
            className="space-y-3 rounded-lg bg-slate-50 p-4"
            key={data.channel}
            onSubmit={(e) => {
              e.preventDefault();
              if (!selected) return;
              const f = new FormData(e.currentTarget);
              submit({
                action: 'OFFER',
                channel: data.channel,
                revisionId: selected.revisionId,
                amount: Number(f.get('amount')).toFixed(2),
                seats: Number(f.get('seats')),
                validDays: Number(f.get('days')),
              });
            }}
          >
            <label className={label}>
              Published enterprise plan
              <select
                className={field}
                required
                value={selected?.revisionId ?? ''}
                onChange={(e) => setChoice(Number(e.target.value))}
              >
                <option value="" disabled>
                  Choose a revision
                </option>
                {data.available.map((r) => (
                  <option key={r.revisionId} value={r.revisionId}>
                    {r.terms.name} · v{r.revision} · {r.terms.activation.limit} slots
                  </option>
                ))}
              </select>
            </label>
            {selected && (
              <div className="space-y-3" key={selected.revisionId}>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className={label}>
                    Price before tax (NGN)
                    <input
                      className={field}
                      name="amount"
                      type="number"
                      required
                      step="0.01"
                      min="0.01"
                      max="9999999999.99"
                      defaultValue={selected.terms.price.amount}
                    />
                  </label>
                  <label className={label}>
                    Team seats
                    <input type="number" name="seats" className={field} required min={1} max={100} defaultValue={1} />
                  </label>
                  <label className={label}>
                    Valid for (days)
                    <input type="number" name="days" className={field} required min={1} max={30} defaultValue={7} />
                  </label>
                </div>
                <label className="flex gap-2 text-sm">
                  <input type="checkbox" required />
                  Send this private offer to {data.organization}. The catalog price will not change.
                </label>
                <button className={primary} disabled={action.busy}>
                  Send quote
                </button>
              </div>
            )}
          </form>
        ) : (
          <p className={muted}>Publish an eligible enterprise plan with a fixed activation limit to send quotes.</p>
        ))}
      <Notice error={action.error} />
      {!data.items.length && <p className={muted}>No quotes yet.</p>}
      {data.items.map((q) => {
        const open = ['OFFERED', 'UNAVAILABLE'].includes(q.state);
        const actions = vendor ? ['WITHDRAW'] : q.state === 'OFFERED' && q.document ? ['ACCEPT', 'DECLINE'] : ['DECLINE'];
        return (
          <article className="space-y-3 border-t pt-4" key={q.agreementId}>
            <div className="flex flex-wrap justify-between gap-2">
              <strong>
                {q.terms.name} · v{q.revision} · {q.seats} team seats
              </strong>
              <span className="text-sm font-semibold">{q.redeemed ? 'Redeemed' : human(q.state)}</span>
            </div>
            <p className={muted}>
              Quote {q.agreementId.slice(-8)} ·{' '}
              {q.decidedAt ? `Decision ${stamp(q.decidedAt)}` : `Response deadline ${stamp(q.expiresAt)}`}
            </p>
            <p className="text-sm font-semibold">
              {q.terms.price.currency} {q.terms.price.amount} before tax
            </p>
            <details>
              <summary className="cursor-pointer text-sm font-semibold">Review terms and coverage</summary>
              <TermsView terms={q.terms} />
            </details>
            {q.document ? (
              <AgreementText agreement={q.document} archived={confirm !== q.agreementId + 'ACCEPT'}
                title={q.state === 'ACCEPTED' ? 'Accepted enterprise agreement' : 'Original enterprise offer'} />
            ) : (
              <p className={muted}>No text archive was saved for this quote.{open && ' Request a new quote to accept.'}</p>
            )}
            {!vendor && q.orderId && (
              <p>
                Purchased for {data.organization} ·{' '}
                <a className="font-semibold underline" href={`/library/licenses?orderId=${q.orderId}`}>
                  View order #{q.orderId} license
                </a>
              </p>
            )}
            {!vendor && q.canCheckout && !q.redeemed && (
              <WalletCheckout
                quote={q}
                organization={data.organization}
                refresh={() => {
                  page.first();
                  onPurchase?.();
                }}
              />
            )}
            {open && (
              <div className="flex flex-wrap gap-2">
                {actions.map((kind) => {
                  const key = q.agreementId + kind;
                  return confirm === key ? (
                    <div key={kind} className="space-y-2 text-sm">
                      <p>
                        {human(kind)} the {q.terms.price.currency} {q.terms.price.amount} quote for {data.organization}?
                        {kind === 'ACCEPT' && ' I accept this offer and refund policy on behalf of the organization.'}
                        {' '}This decision cannot be changed.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button className={secondary} disabled={action.busy} onClick={() => setConfirm('')}>
                          Cancel
                        </button>
                        <button
                          className={primary}
                          disabled={action.busy}
                          onClick={() => submit({
                            action: kind, agreementId: q.agreementId, digest: q.digest,
                            ...(kind === 'ACCEPT' ? { offerSha256: q.document?.sha256 } : {}),
                          })}
                        >
                          Confirm {kind.toLowerCase()}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      key={kind}
                      disabled={action.busy}
                      className={kind === 'ACCEPT' ? primary : secondary}
                      onClick={() => setConfirm(key)}
                    >
                      {human(kind)} quote
                    </button>
                  );
                })}
              </div>
            )}
          </article>
        );
      })}
      {page.pager}
    </section>
  );
}
