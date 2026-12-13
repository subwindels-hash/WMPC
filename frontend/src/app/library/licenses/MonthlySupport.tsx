import api from '@/lib/api';
import { card, field, label, muted, Notice, primary, secondary, useAction, write } from '@/components/licensing/shared';

type Schedule = {
  due: string;
  end: string;
  consent: {
    currency: string;
    total: string;
    tax: string;
    inclusive: boolean;
    offer: { amount: string };
    terms: string;
    refundPolicy: string;
    anchorDay: number;
  };
};
export type SupportRenewal = {
  last?: Schedule & {
    mandateId: string;
    cycle: number;
    state: 'CANCELLED' | 'REVIEW' | 'EXPIRED' | 'UNFUNDED' | 'SCHEDULED' | 'RETRY';
  };
  offer?: Schedule & { authorization: string; expiresAt: string };
};
const time = (value: string) => new Date(value).toLocaleString();
const reason = {
  CANCELLED: 'Cancelled',
  REVIEW: 'Review the current offer before restarting',
  EXPIRED: 'Support expired',
  UNFUNDED: 'Insufficient wallet balance',
  SCHEDULED: 'Scheduled',
  RETRY: 'Insufficient funds · retry scheduled',
};
function Terms({ schedule }: { schedule: Schedule }) {
  const { consent: c, due, end } = schedule;
  return (
    <>
      <p>
        <strong>
          {c.currency} {c.total} per month
        </strong>{' '}
        from your wallet · Price {c.offer.amount} · Tax {c.tax}
        {c.inclusive ? ' (included)' : ''}
      </p>
      <p>
        Next payment: <strong>{time(due)}</strong>. Current support ends {time(end)}.
      </p>
      <p>
        Each payment extends support by one month, to day {c.anchorDay} UTC or the last day of shorter months. Use and
        updates stay unchanged.
      </p>
      <p>
        We send an inbox notice at least 7 days before billing, which starts 3 days before expiry. If funds are low, we
        retry up to twice, 24 hours apart. No payment means no extension or grace period.
      </p>
      <p>
        Cancel here before payment to stop future charges. Cancellation does not refund past payments. Changes to price,
        tax or terms require new consent.
      </p>
      <p className="whitespace-pre-wrap">{c.terms}</p>
      <p className="whitespace-pre-wrap">Refund policy: {c.refundPolicy}</p>
    </>
  );
}
export default function MonthlySupport({
  licenseId,
  value: { last, offer },
  refresh,
}: {
  licenseId: string;
  value: SupportRenewal;
  refresh: () => void;
}) {
  const action = useAction();
  const path = `/licensing/me/licenses/${licenseId}/support-mandate`;
  const active = last && (last.state === 'RETRY' || last.state === 'SCHEDULED');
  return (
    <section aria-label="Monthly support" className={`${card} p-4 space-y-3 text-sm`}>
      <h4 className="font-semibold">Monthly support auto-renewal · {active ? 'On' : 'Off'}</h4>
      {last && (
        <p className={muted}>
          {reason[last.state]} · Cycle {last.cycle}
        </p>
      )}
      {active && (
        <>
          <Terms schedule={last} />
          <button
            type="button"
            disabled={action.busy}
            className={secondary}
            onClick={() =>
              action.run(async () => {
                await write(path, { action: 'STOP', mandateId: last.mandateId });
                refresh();
              }, 'Future support payments stopped')
            }
          >
            Cancel auto-renewal
          </button>
        </>
      )}
      {!active && offer && (
        <details key={offer.authorization}>
          <summary className="cursor-pointer font-semibold">
            Review monthly wallet payments · {offer.consent.currency} {offer.consent.total}
          </summary>
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const fields = new FormData(form);
              form.reset();
              void action.run(async () => {
                const grant = await api.post('/account-security/step-up', {
                  purpose: 'LICENSE_SUPPORT_MANDATE',
                  licenseId,
                  password: fields.get('password'),
                  totpCode: fields.get('totp') || undefined,
                });
                if (!form.isConnected || document.hidden) throw new Error('Return to My Licenses to confirm.');
                await write(
                  path,
                  { action: 'START', authorization: offer.authorization, expiresAt: offer.expiresAt, confirm: true },
                  undefined,
                  'post',
                  undefined,
                  { 'X-Step-Up-Token': grant.data.data.token },
                );
                refresh();
              }, 'Monthly support scheduled');
            }}
          >
            <Terms schedule={offer} />
            <p className={muted}>No charge today. Offer expires {time(offer.expiresAt)}.</p>
            <label className={label}>
              Account password
              <input className={field} name="password" type="password" autoComplete="current-password" required />
            </label>
            <label className={label}>
              Authenticator code if enabled
              <input className={field} name="totp" inputMode="numeric" autoComplete="one-time-code" />
            </label>
            <label className="flex items-start gap-2">
              <input type="checkbox" required />I accept these terms and authorize recurring monthly wallet payments for
              support until I cancel.
            </label>
            <button className={primary} disabled={action.busy}>
              Enable monthly support
            </button>
          </form>
        </details>
      )}
      <Notice error={action.error} />
    </section>
  );
}
