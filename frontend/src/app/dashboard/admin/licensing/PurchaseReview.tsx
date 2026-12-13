import { useState } from 'react';
import {
  field,
  human,
  label,
  muted,
  Notice,
  primary,
  secondary,
  useAction,
  write,
  type CaseHeaders,
} from '@/components/licensing/shared';
export type ReviewInfo = {
  status: 'NEW' | 'PENDING' | 'CONFIRMED' | 'DECLINED' | 'EXPIRED' | 'COOLDOWN';
  enabled: boolean;
  eligible: boolean;
  openedByMe: boolean;
  expiresAt: string | null;
  nextReviewAt: string | null;
};
export default function PurchaseReview({
  info,
  path,
  headers,
  revision,
  done,
}: {
  info?: ReviewInfo;
  path: string;
  headers: CaseHeaders;
  revision: number;
  done: () => void;
}) {
  const [choice, choose] = useState<'OPEN' | 'CONFIRM' | 'DECLINE'>();
  const task = useAction();
  const reason = headers['X-Case-Reason'];
  if (!info)
    return (
      <p className={muted}>
        For account recovery, search with the verified support case reference as the reason (LIC- followed by 6–24
        uppercase letters or digits).
      </p>
    );
  const pending = info.status === 'PENDING';
  const editable = info.enabled && (info.status === 'NEW' || (pending && !info.openedByMe));
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
      <h3 className="font-semibold">
        Purchase review · {reason} · {human(info.status)}
      </h3>
      <p>For identity support only. This review cannot restore access, replace a key or change ownership.</p>
      {info.status === 'COOLDOWN' && info.nextReviewAt && (
        <p>New review available {new Date(info.nextReviewAt).toLocaleString()}.</p>
      )}
      {info.status === 'EXPIRED' && <p>The evidence has expired. Use a new case after the 24-hour cooldown.</p>}
      {pending && info.expiresAt && <p>Decision due before {new Date(info.expiresAt).toLocaleString()}.</p>}
      {pending && info.openedByMe && <p>A different reviewer must decide this case.</p>}
      {!info.enabled && <p>New decisions are paused for this tenant.</p>}
      {!info.eligible && (
        <p>License not eligible for confirmation. Resolve account, payment or access restrictions first.</p>
      )}
      {editable && !choice && (
        <div className="flex flex-wrap gap-2">
          {info.eligible && (
            <button className={secondary} onClick={() => choose(pending ? 'CONFIRM' : 'OPEN')}>
              {pending ? 'Confirm purchase' : 'Open purchase review'}
            </button>
          )}
          {pending && (
            <button className={secondary} onClick={() => choose('DECLINE')}>
              Decline review
            </button>
          )}
        </div>
      )}
      {editable && choice && (
        <form
          autoComplete="off"
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            if (!f.has('reviewed')) return;
            const data =
              choice === 'DECLINE'
                ? {}
                : {
                    orderNumber: f.get('number'),
                    paidDate: f.get('date'),
                    currency: f.get('currency'),
                    total: f.get('amount'),
                  };
            task.run(async () => {
              await write(
                path + '/actions',
                { action: `RECOVERY_${choice}`, reason, reviewed: true, ...data },
                revision,
                'post',
                undefined,
                headers,
              );
              form.reset();
              choose(undefined);
              done();
            }, 'Review recorded. No account access changed.');
          }}
        >
          {choice !== 'DECLINE' && (
            <>
              <p className={muted}>
                Use the original receipt supplied through identity support. The opening reviewer must first complete the
                email verification in Security Review for this case. Never enter keys or verification codes here.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className={label}>
                  Order number
                  <input className={field} name="number" required minLength={6} maxLength={48} />
                </label>
                <label className={label}>
                  Payment date (UTC)
                  <input className={field} name="date" type="date" required />
                </label>
                <label className={label}>
                  Currency
                  <input className={field} name="currency" required pattern="[A-Z]{3}" placeholder="NGN" />
                </label>
                <label className={label}>
                  Whole order total
                  <input
                    className={field}
                    name="amount"
                    required
                    inputMode="decimal"
                    pattern="[0-9]{1,10}[.][0-9]{2}"
                    placeholder="0.00"
                  />
                </label>
              </div>
            </>
          )}
          <label className="flex gap-2">
            <input type="checkbox" name="reviewed" required />I independently reviewed the evidence for this unit and
            case.
          </label>
          <Notice error={task.error} />
          <button disabled={task.busy} className={primary}>
            {choice === 'DECLINE'
              ? 'Record decline'
              : choice === 'OPEN'
                ? 'Send for second review'
                : 'Record confirmation'}
          </button>{' '}
          <button type="button" disabled={task.busy} className={secondary} onClick={() => choose(undefined)}>
            Cancel
          </button>
        </form>
      )}
    </section>
  );
}
