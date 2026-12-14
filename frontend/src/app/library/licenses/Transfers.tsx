'use client';
import { PolicySummary } from '@/components/licensing/LegalPolicy';
import type { LegalPolicy } from '@/components/licensing/terms';
import api from '@/lib/api';
import {
  card,
  field,
  human,
  label,
  muted,
  Notice,
  primary,
  secondary,
  useAction,
  useData,
  write,
} from '@/components/licensing/shared';

const path = '/licensing/me/transfers';
type Ref = { licenseId: string; revision: number };
type Offer = Ref & {
  offerId: string;
  expiresAt: string;
  enabled: boolean;
  product: string;
  plan: string;
  terms: string;
  legalPolicy?: LegalPolicy;
  refundPolicy: string;
  consumed: number;
  downloadLimit: number | null;
  deliveryEndsAt: string | null;
  rights: Record<string, { mode: string; endsAt: string | null }>;
};
export type TransferState = { canOffer: true } | { offerId: string; expiresAt: string };
const time = (value: string) => new Date(value).toLocaleString();

function Confirmation({ reference, offer, refresh }: { reference: Ref; offer?: Offer; refresh: () => void }) {
  const change = useAction();
  const { licenseId, revision } = reference;
  return (
    <form
      className="space-y-3 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        form.reset();
        void change.run(
          async () => {
            const grant = await api.post('/account-security/step-up', {
              purpose: 'LICENSE_TRANSFER',
              licenseId,
              password: data.get('password'),
              totpCode: data.get('totp') || undefined,
            });
            if (!form.isConnected || document.hidden) throw new Error('Return to My Licenses and confirm again.');
            const decision = offer
              ? { action: 'ACCEPT', offerId: offer.offerId, consumed: offer.consumed }
              : { action: 'OFFER', customerId: data.get('customerId'), email: data.get('email') };
            try {
              await write(path, { licenseId, revision, ...decision, confirm: true }, undefined, 'post', undefined, {
                'X-Step-Up-Token': grant.data.data.token,
              });
            } finally {
              refresh();
            }
          },
          offer ? 'License transferred to you' : 'Transfer invitation sent',
        );
      }}
    >
      {!offer && (
        <>
          <p>
            Enter the same customer’s ID and verified email. They have 24 hours to accept. You keep access until they
            accept and can cancel before then.
          </p>
          <label className={label}>
            Recipient customer ID
            <input
              className={field}
              name="customerId"
              required
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="6 digits"
            />
          </label>
          <label className={label}>
            Recipient email
            <input className={field} required type="email" name="email" autoComplete="off" />
          </label>
        </>
      )}
      <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
        Acceptance replaces the key, disconnects installations and ends the previous holder’s access. The original buyer
        keeps the invoice. Coverage dates and download usage do not reset. This license cannot be transferred again or
        extended after transfer.
      </p>
      <label className={label}>
        Current password
        <input className={field} type="password" name="password" required autoComplete="current-password" />
      </label>
      <label className={label}>
        Authenticator code, if enabled
        <input className={field} name="totp" inputMode="numeric" autoComplete="one-time-code" />
      </label>
      <label className="flex gap-2 items-start">
        <input type="checkbox" required />
        {offer
          ? 'I accept the terms and remaining rights shown above.'
          : 'I checked the recipient and understand that acceptance is permanent.'}
      </label>
      <Notice error={change.error} />
      <button className={primary} disabled={change.busy}>
        {offer ? 'Accept transfer' : 'Send transfer invitation'}
      </button>
    </form>
  );
}
function EndOffer({
  action,
  reference,
  refresh,
}: {
  action: 'DECLINE' | 'CANCEL';
  reference: Ref & { offerId: string };
  refresh: () => void;
}) {
  const change = useAction();
  const { licenseId, revision, offerId } = reference;
  return (
    <div>
      <Notice error={change.error} />
      <button
        className={secondary}
        disabled={change.busy}
        onClick={() =>
          void change.run(
            async () => {
              try {
                await write(path, { action, licenseId, revision, offerId });
              } finally {
                refresh();
              }
            },
            action === 'DECLINE' ? 'Transfer declined' : 'Transfer cancelled',
          )
        }
      >
        {human(action)} transfer
      </button>
    </div>
  );
}
export function TransferControl({
  state,
  licenseId,
  revision,
  refresh,
}: Ref & { state: TransferState; refresh: () => void }) {
  const reference = { licenseId, revision };
  if ('offerId' in state)
    return (
      <div className={`${card} p-4 space-y-2`}>
        <h3 className="font-semibold">Transfer pending</h3>
        <p>Expires {time(state.expiresAt)}</p>
        <EndOffer action="CANCEL" reference={{ ...reference, offerId: state.offerId }} refresh={refresh} />
      </div>
    );
  return (
    <details className={`${card} p-4`}>
      <summary className="cursor-pointer font-semibold">Transfer this license</summary>
      <div className="mt-3">
        <Confirmation reference={reference} refresh={refresh} />
      </div>
    </details>
  );
}
export function TransferInbox({ changed }: { changed: () => void }) {
  const page = useData<{ items: Offer[] }>(path);
  const refresh = () => {
    page.reload();
    changed();
  };
  if (page.error)
    return (
      <div role="alert">
        Transfer invitations unavailable.{' '}
        <button className={secondary} onClick={page.reload}>
          Retry
        </button>
      </div>
    );
  if (!page.data?.items.length) return null;
  return (
    <section className={`${card} p-5 space-y-3`} aria-label="Incoming license transfers">
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="text-lg font-bold">Incoming license transfers</h2>
        <button className={secondary} onClick={page.reload}>
          Refresh invitations
        </button>
      </div>
      {page.data.items.map((offer) => (
        <details key={`${offer.offerId}:${offer.revision}:${offer.consumed}`} className="border-t pt-3 text-sm">
          <summary className="cursor-pointer font-semibold">
            {offer.product} · {human(offer.plan)} · Expires {time(offer.expiresAt)}
          </summary>
          <div className="mt-3 space-y-3 max-w-xl">
            <dl>
              {Object.entries(offer.rights).map(([key, right]) => (
                <div className="flex flex-wrap justify-between gap-2 border-b py-2" key={key}>
                  <dt>{human(key)}</dt>
                  <dd>{right.endsAt ? time(right.endsAt) : human(right.mode)}</dd>
                </div>
              ))}
            </dl>
            <p>
              {offer.downloadLimit === null
                ? 'No download count limit'
                : `${Math.max(0, offer.downloadLimit - offer.consumed)} of ${offer.downloadLimit} downloads remaining`}
              {offer.deliveryEndsAt && ` · Delivery ends ${time(offer.deliveryEndsAt)}`}
            </p>
            <PolicySummary policy={offer.legalPolicy} />
      <p className="whitespace-pre-wrap break-words">{offer.terms}</p>
            <p className={muted}>Refund policy: {offer.refundPolicy}</p>
            {offer.enabled ? (
              <Confirmation reference={offer} offer={offer} refresh={refresh} />
            ) : (
              <p>Acceptance is currently paused.</p>
            )}
            <EndOffer action="DECLINE" reference={offer} refresh={refresh} />
          </div>
        </details>
      ))}
    </section>
  );
}
