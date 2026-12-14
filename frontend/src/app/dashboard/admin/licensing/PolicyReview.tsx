import { useState } from 'react';
import { TermsView } from '@/components/licensing/Offer';
import type { Terms } from '@/components/licensing/terms';
import {
  type CaseHeaders,
  field,
  get,
  label,
  muted,
  Notice,
  primary,
  secondary,
  useAction,
  write,
} from '@/components/licensing/shared';

type Revision = {
  revision: number;
  terms: Terms;
  licenseRevisionId: number;
  policyDecision?: 'APPROVED' | 'REJECTED';
};
type Review = Revision & {
  state: 'DRAFT' | 'PUBLISHED' | 'RETIRED';
  termsDigest: string;
  product: string;
  productId: number;
  sellerId: number;
  previous: Revision | null;
};
export default function PolicyReview({ headers }: { headers: CaseHeaders }) {
  const [review, setReview] = useState<Review>();
  const action = useAction();
  return (
    <section className="my-4 space-y-4 text-sm">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const id = Number(new FormData(event.currentTarget).get('id'));
          setReview(undefined);
          void action.run(async () => {
            setReview(
              await get<Review>(`/policies/policies/${id}/versions?subject=LICENSE_PLAN`, undefined, headers),
            );
          }, 'Opened policy review');
        }}
      >
        <label className={label}>
          Policy review number
          <input
            className={field}
            type="number"
            min={1}
            max={2147483647}
            name="id"
            required
            disabled={action.busy}
            onChange={() => setReview(undefined)}
          />
        </label>
        <button className={secondary} disabled={action.busy}>
          Review terms
        </button>
      </form>
      <Notice error={action.error} />
      {review && (
        <article className="space-y-4 rounded-xl border p-4">
          <h3 className="text-base font-semibold">
            {review.product} · {review.terms.name} v{review.revision}
          </h3>
          <p className={muted}>
            Product #{review.productId} · Seller #{review.sellerId} · Review #{review.licenseRevisionId}
          </p>
          {review.previous && (
            <details>
              <summary className="cursor-pointer font-semibold">
                Previous publication · revision {review.previous.revision}
              </summary>
              <TermsView terms={review.previous.terms} />
            </details>
          )}
          <TermsView terms={review.terms} />
          <p className="break-all font-mono text-xs">Terms SHA-256: {review.termsDigest}</p>
          {review.state === 'DRAFT' && !review.policyDecision ? (
            <form
              key={review.licenseRevisionId}
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                void action.run(async () => {
                  const result = await write<Revision>(
                    '/policies/approvals',
                    {
                      subject: 'LICENSE_PLAN',
                      policyId: review.licenseRevisionId,
                      digest: review.termsDigest,
                      decision: data.get('decision'),
                      reason: data.get('reason'),
                    },
                    review.revision,
                    'post',
                    undefined,
                    headers,
                  );
                  setReview({ ...review, policyDecision: result.policyDecision });
                }, 'Decision recorded');
              }}
            >
              <p>
                Compare the permissions, price, written terms and refund policy. Reject conflicting clauses. This
                decision is final for this revision and does not publish it.
              </p>
              <label className={label}>
                Decision
                <select className={field} required name="decision" defaultValue="">
                  <option value="">Choose a decision</option>
                  <option value="APPROVED">Approve</option>
                  <option value="REJECTED">Reject</option>
                </select>
              </label>
              <label className={label}>
                Reason or case reference
                <textarea className={field} name="reason" minLength={3} maxLength={500} required />
              </label>
              <button className={primary} disabled={action.busy}>
                Record decision
              </button>
            </form>
          ) : (
            <p role="status">Policy decision: {review.policyDecision ?? review.state}</p>
          )}
        </article>
      )}
    </section>
  );
}
