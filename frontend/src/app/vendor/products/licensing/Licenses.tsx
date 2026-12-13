import { useState } from 'react';
import {
  Badge,
  card,
  date,
  deadline,
  Duration,
  Empty,
  field,
  human,
  label,
  Loading,
  Modal,
  muted,
  Notice,
  primary,
  secondary,
  useAction,
  usePages,
  write,
  type Scope,
  type Term,
  type Right,
} from '@/components/licensing/shared';

type Unit = {
  licenseId: string;
  customer: string;
  orderNumber: string;
  plan: string;
  purchasedAt: string;
  standing: string;
  capacity: number | null;
  used: number;
};
type Decision = {
  revision: number;
  status: string;
  use: Right;
  support: Right;
  updates: Right;
  activation: { used: number; limit: number | null };
};
type Registration = {
  activationId: string;
  installationId: string;
  target: string;
  environment: string;
  installedVersion: string | null;
  openedAt: string;
  closedAt: string | null;
  reason: string | null;
};
function Events({ path }: { path: string }) {
  const page = usePages<{ id: number; action: string; at: string; code?: string }>(path + '/events');
  return (
    <>
      <h3 className="font-semibold">Activity & failed activations</h3>
      {!page.items ? (
        <Loading {...page} />
      ) : page.items.length ? (
        page.items.map((e) => (
          <p className="border-t pt-2 text-sm" key={e.id}>
            {new Date(e.at).toLocaleString()} · {human(e.action)} {e.code && `· ${human(e.code)}`}
          </p>
        ))
      ) : (
        <p className={muted}>No recorded activity.</p>
      )}
      {page.pager}
    </>
  );
}
function Detail({ unit, can, refresh, close }: Scope & { unit: Unit; close: () => void }) {
  const path = `/licenses/${unit.licenseId}`;
  const page = usePages<Registration, { decision: Decision }>(path + '/activations');
  const d = page.data?.decision;
  const [choice, setChoice] = useState('');
  const [term, setTerm] = useState<Term>({ mode: 'FINITE', unit: 'MONTH', count: 1 });
  const change = useAction();
  const actions = [d?.status === 'SUSPENDED' ? 'REINSTATE' : 'SUSPEND', 'EXTEND_SUPPORT', 'REVOKE'].filter((v) =>
    can(v.toLowerCase()),
  );
  return (
    <Modal title={unit.customer} close={close} busy={change.busy}>
      <p className={muted}>
        {unit.plan} · Order {unit.orderNumber} · {date(unit.purchasedAt)}
        <br />
        {unit.licenseId}
      </p>
      {!d ? (
        <Loading {...page} />
      ) : (
        <>
          <Badge value={d.status} />
          <dl className="grid gap-2 sm:grid-cols-3">
            {[d.use, d.support, d.updates].map((r, i) => (
              <div className="rounded-lg bg-slate-50 p-3 text-sm" key={i}>
                <dt className="font-bold">{['Usage', 'Support', 'Updates'][i]}</dt>
                <dd>
                  {deadline(r)}
                  <br />
                  {r.allowed
                    ? r.daysRemaining === null
                      ? 'Available'
                      : `${r.daysRemaining} days left`
                    : 'Unavailable'}
                </dd>
              </div>
            ))}
          </dl>
          {actions.length > 0 && d.status !== 'REVOKED' && (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                const reason = new FormData(e.currentTarget).get('reason');
                const grant = choice === 'EXTEND_SUPPORT';
                change.run(async () => {
                  await write(
                    path + (grant ? '/extensions' : '/actions'),
                    grant ? { term, reason } : { action: choice, reason },
                    d.revision,
                  );
                  refresh();
                  close();
                }, 'License updated');
              }}
            >
              <label className={label}>
                Manage license
                <select className={field} value={choice} onChange={(e) => setChoice(e.target.value)}>
                  <option value="">Choose action</option>
                  {actions.map((a) => (
                    <option key={a} value={a}>
                      {human(a)}
                    </option>
                  ))}
                </select>
              </label>
              {choice && (
                <>
                  {choice === 'EXTEND_SUPPORT' && (
                    <Duration title="Complimentary support only" value={term} set={setTerm} />
                  )}
                  {choice === 'REVOKE' && (
                    <label className="block text-sm text-red-800">
                      <input type="checkbox" required /> I understand revocation is permanent.
                    </label>
                  )}
                  <label className={label}>
                    Reason
                    <textarea name="reason" className={field} required minLength={3} maxLength={500} />
                  </label>
                  <Notice error={change.error} />
                  <button className={primary} disabled={change.busy}>
                    Confirm {human(choice).toLowerCase()}
                  </button>
                </>
              )}
            </form>
          )}
          <h3 className="font-semibold">
            Installations · {d.activation.used} / {d.activation.limit ?? '∞'} in use
          </h3>
          {!page.items?.length ? (
            <p className={muted}>No registrations.</p>
          ) : (
            page.items.map((a) => (
              <div className={`${card} p-3 text-sm`} key={a.activationId}>
                <strong>{a.target || a.installationId}</strong> · {human(a.environment)} ·{' '}
                {a.installedVersion || 'Version unknown'}
                <p>
                  {date(a.openedAt)} – {a.closedAt ? date(a.closedAt) : 'Open'} {a.reason}
                </p>
              </div>
            ))
          )}
          {page.pager}
          <Events path={path} />
        </>
      )}
    </Modal>
  );
}
function Results({ scope, q }: { scope: Scope; q: string }) {
  const [unit, setUnit] = useState<Unit>();
  const page = usePages<Unit>(`/licenses?productId=${scope.product.productId}&q=${encodeURIComponent(q)}`);
  return (
    <>
      {!page.items ? (
        <Loading {...page} />
      ) : !page.items.length ? (
        <Empty
          title={q ? 'No matches' : 'No licenses issued'}
          text="Confirmed managed purchases for this product appear here."
        />
      ) : (
        page.items.map((u) => (
          <button
            key={u.licenseId}
            onClick={() => setUnit(u)}
            className="flex w-full flex-wrap items-center justify-between gap-3 border-t py-4 text-left text-sm hover:bg-slate-50"
          >
            <span className="basis-52">
              <strong>{u.customer}</strong>
              <br />
              {u.orderNumber}
            </span>
            <span>
              {u.plan}
              <br />
              {date(u.purchasedAt)}
            </span>
            <span>
              {u.used} / {u.capacity ?? '∞'} slots
            </span>
            <Badge value={u.standing} />
            <span className="font-semibold text-orange-800">Inspect →</span>
          </button>
        ))
      )}
      {page.pager}
      {unit && (
        <Detail
          {...scope}
          refresh={() => {
            page.reload();
            scope.refresh();
          }}
          unit={unit}
          close={() => setUnit(undefined)}
        />
      )}
    </>
  );
}
export default function Licenses(scope: Scope) {
  const [q, setQ] = useState('');
  return (
    <>
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQ(String(new FormData(e.currentTarget).get('q')).trim());
        }}
      >
        <label className={`${label} grow`}>
          Customer, order number or license ID
          <input className={field} name="q" maxLength={100} type="search" />
        </label>
        <button className={secondary}>Search</button>
      </form>
      <p className={muted}>Inspect a license to check current eligibility and installation history.</p>
      <Results key={q} scope={scope} q={q} />
    </>
  );
}
