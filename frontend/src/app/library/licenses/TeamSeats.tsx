'use client';
import api from '@/lib/api';
import { useState } from 'react';
import {
  card,
  date,
  field,
  human,
  muted,
  primary,
  secondary,
  useAction,
  useData,
  write,
} from '@/components/licensing/shared';

const path = '/licensing/me/team-seats';
type Binding = { activationId: string; environment: 'LOCALHOST' | 'STAGING'; openedAt: string };
type Scope = 'SUCCESSOR' | 'SEAT_STEWARD' | 'TEST_ADMIN' | 'BILLING_REVIEW';
const roleName = (scope?: Scope | null) =>
  scope === 'SUCCESSOR'
    ? 'Operator handover'
    : scope === 'SEAT_STEWARD'
      ? 'Seat steward'
      : scope === 'BILLING_REVIEW'
        ? 'Billing reviewer'
        : scope === 'TEST_ADMIN'
          ? 'Technical administrator'
          : 'Status reader';
type Seat = {
  scope?: Scope | null;
  paused?: boolean;
  inviteId: string;
  memberId: number;
  name: string | null;
  accepted: boolean;
  until: string;
};
type Roster = {
  capacity: number;
  candidates: {
    id: number;
    name: string;
    canManageTests?: boolean;
    canReviewBilling?: boolean;
    canManageSeats?: boolean;
    canSucceed?: boolean;
  }[];
  seats: Seat[];
};
type Team = {
  licenseId?: string;
  contract: string;
  revision: number;
  organization: string;
  product: string;
  until: string;
} & (
  | (Roster & { role: 'SEAT_STEWARD'; reserved: number })
  | (Roster & {
      role: 'OWNER';
      eligible: boolean;
      orgLimit: number;
      orgUsed: number;
      unitOrdinal: number;
      installations: number;
      installationLimit: number | null;
    })
  | {
      role: 'BILLING_REVIEW';
      purchasedAt: string;
      price: { amount: string; currency: string };
      changes: { kind: string; count: number; currency: string; total: string }[];
    }
  | { role: 'INVITED'; inviteId: string; scope?: Scope }
  | (({ role: 'READER' } | { role: 'TEST_ADMIN'; inviteId: string; bindings: Binding[] }) & {
      status: string;
      installations: number;
      limit: number | null;
      support: boolean;
      updates: boolean;
    })
);
function Handover({ team, refresh }: { team: Team; refresh: () => void }) {
  const change = useAction();
  const licenseId = team.licenseId;
  const accepting = team.role === 'INVITED' && team.scope === 'SUCCESSOR';
  const candidates = team.role === 'OWNER' ? team.candidates.filter((c) => c.canSucceed) : [];
  if (!licenseId || (!accepting && !candidates.length)) return null;
  return (
    <details open={accepting} className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
      <summary className="cursor-pointer font-semibold">
        {accepting ? 'Take over license management' : 'Hand over license management'}
      </summary>
      <form
        className="mt-3 space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const fields = new FormData(form);
          form.reset();
          void change.run(
            async () => {
              const grant = await api.post('/account-security/step-up', {
                purpose: 'LICENSE_SUCCESSION',
                licenseId,
                password: fields.get('password'),
                totpCode: fields.get('totp') || undefined,
              });
              if (!form.isConnected || document.hidden) throw new Error('Return to My Licenses and confirm again.');
              try {
                await write(
                  path,
                  {
                    contract: team.contract,
                    revision: team.revision,
                    scope: 'SUCCESSOR',
                    confirm: true,
                    ...(accepting
                      ? { action: 'ACCEPT', inviteId: team.inviteId }
                      : { action: 'INVITE', memberId: Number(fields.get('successor')) }),
                  },
                  undefined,
                  'post',
                  undefined,
                  { 'X-Step-Up-Token': grant.data.data.token },
                );
              } finally {
                refresh();
              }
            },
            accepting ? 'License management transferred' : 'Handover invitation sent',
          );
        }}
      >
        <p>
          On acceptance, the new operator controls this license and its key. The old key stops working and the previous
          operator loses access. {team.organization} keeps ownership. The original payer keeps the order and invoice.
        </p>
        {accepting ? (
          <p>Respond by {date(team.until)}.</p>
        ) : (
          <>
            <p>The invitation lasts up to 24 hours. You can cancel before acceptance.</p>
            <label className="block">
              Verified co-owner
              <select className={field} name="successor" required defaultValue="">
                <option value="" disabled>
                  Choose a co-owner
                </option>
                {candidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · #{c.id}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label className="block">
          Current password
          <input required className={field} type="password" autoComplete="current-password" name="password" />
        </label>
        <label className="block">
          Authenticator code, if enabled
          <input className={field} name="totp" inputMode="numeric" autoComplete="one-time-code" />
        </label>
        <label className="flex gap-2">
          <input required type="checkbox" />I understand this handover cannot be reversed after acceptance.
        </label>
        {change.error && <p role="alert">{change.error}</p>}
        <button className={primary} disabled={change.busy}>
          {accepting ? 'Accept handover' : 'Nominate co-owner'}
        </button>
      </form>
    </details>
  );
}

export default function TeamSeats({ onHandover }: { onHandover?: () => void }) {
  const page = useData<{ team: Team | null; teams?: Team[] }>(path);
  if (page.error)
    return (
      <div className={card}>
        <p role="alert">Team seats unavailable.</p>
        <button className={secondary} onClick={page.reload}>
          Retry
        </button>
      </div>
    );
  if (!page.data?.team) return null;
  const units = page.data.teams ?? [page.data.team];
  const owners = units.filter((t): t is Extract<Team, { role: 'OWNER' }> => t.role === 'OWNER');
  const first = owners[0];
  return (
    <div className="space-y-4">
      {first && owners.length > 1 && (
        <section className={`${card} space-y-3`} aria-label="Organization inventory">
          <p className={muted}>{first.organization}</p>
          <h2 className="text-lg font-bold">Organization inventory</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {Object.entries({
              'Team licenses': owners.length,
              'Seats reserved': `${first.orgUsed} / ${first.orgLimit}`,
              'Pending invites': owners.flatMap((t) => t.seats).filter((s) => !s.accepted).length,
              'Open installations': owners.reduce((sum, t) => sum + t.installations, 0),
            }).map(([label, value]) => (
              <div key={label}>
                <dt className={muted}>{label}</dt>
                <dd className="text-lg font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className={muted}>
            Each member assignment or pending invitation reserves one seat per license. Installation limits are
            separate.
          </p>
        </section>
      )}
      {units.map((team) => (
        <div key={team.contract} className="space-y-2">
          <UnitSeats team={team} reload={page.reload} multiple={units.length > 1} />
          <Handover
            key={team.revision}
            team={team}
            refresh={() => {
              page.reload();
              onHandover?.();
            }}
          />
        </div>
      ))}
    </div>
  );
}
function UnitSeats({ team, reload, multiple }: { team: Team; reload: () => void; multiple: boolean }) {
  const change = useAction();
  const [selected, setSelected] = useState<number>();
  const [confirm, setConfirm] = useState('');
  const reserved = team.role === 'SEAT_STEWARD' ? team.reserved : team.role === 'OWNER' ? team.seats.length : 0;
  const candidate = team.role === 'OWNER' ? team.candidates.find((m) => m.id === selected) : undefined;
  const { revision, contract } = team;
  function save(
    action: string,
    params: ({ memberId: number } | { inviteId: string }) & {
      scope?: Scope;
      activationId?: string;
      confirm?: true;
    },
  ) {
    void change.run(
      async () => {
        try {
          await write(path, { action, revision, contract, ...params });
        } finally {
          setConfirm('');
          setSelected(undefined);
          reload();
        }
      },
      (
        {
          INVITE: 'Invitation reserved',
          REVOKE: 'Seat released',
          ACCEPT: 'Invitation accepted',
          DECLINE: 'Invitation declined',
          DISCONNECT: 'Installation disconnected',
        } as Record<string, string>
      )[action],
    );
  }
  return (
    <section aria-label="Team seats" className={`${card} space-y-3`}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className={muted}>{team.organization} · Team seats</p>
          <h2 className="text-lg font-bold">{team.product}</h2>
          {multiple && (
            <p className={muted}>
              Agreement {team.contract.slice(0, 8)}
              {team.role === 'OWNER' ? ` · Unit ${team.unitOrdinal}` : ''}
            </p>
          )}
        </div>
        <button className={secondary} disabled={change.busy} onClick={reload}>
          Refresh seats
        </button>
      </header>
      <p className="text-sm">
        {team.role === 'INVITED' && team.scope === 'SUCCESSOR'
          ? 'A co-owner has invited you to manage this organization license.'
          : team.role === 'SEAT_STEWARD' || (team.role === 'INVITED' && team.scope === 'SEAT_STEWARD')
            ? 'Seat stewards can invite and release status readers among ordinary members only. No ownership, key, installation or billing access. Reader seats remain after the steward leaves.'
            : team.role === 'BILLING_REVIEW' || (team.role === 'INVITED' && team.scope === 'BILLING_REVIEW')
              ? 'Billing reviewers see the original unit price and paid changes only. They cannot make payments or manage installations.'
              : 'Status readers see installation counts and coverage, not license keys, files, payments or other members.'}
        {team.role === 'TEST_ADMIN' || (team.role === 'INVITED' && team.scope === 'TEST_ADMIN')
          ? ' Technical administrators can also disconnect staging and localhost installations.'
          : ''}
      </p>
      {change.error && (
        <p role="alert" className="text-sm text-red-800">
          {change.error}
        </p>
      )}
      {team.role === 'BILLING_REVIEW' ? (
        <>
          <p className={muted}>Billing reviewer until {date(team.until)}</p>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className={muted}>Original unit price · Purchased {date(team.purchasedAt)}</p>
            <strong className="text-lg">
              {team.price.currency} {team.price.amount}
            </strong>
          </div>
          <h3 className="font-semibold">Paid changes</h3>
          {team.changes.length === 0 ? (
            <p className={muted}>No paid changes for this license.</p>
          ) : (
            <ul className="divide-y">
              {team.changes.map((c) => (
                <li key={c.kind + c.currency} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>
                    {human(c.kind)} × {c.count}
                  </span>
                  <strong>
                    {c.currency} {c.total}
                  </strong>
                </li>
              ))}
            </ul>
          )}
          <p className={muted}>
            The unit price is not an invoice or an order total. Paid changes include applicable tax.
          </p>
        </>
      ) : team.role === 'OWNER' || team.role === 'SEAT_STEWARD' ? (
        <>
          <p className="font-semibold">
            {reserved} of {team.capacity} seats reserved
          </p>
          {team.role === 'OWNER' && team.installations !== undefined && (
            <p className={muted}>
              {team.installations} / {team.installationLimit ?? '∞'} installations
            </p>
          )}
          <p className={muted}>
            Invitations appear in My Licenses and reserve a seat for up to seven days. Access ends {date(team.until)}.
          </p>
          {team.role === 'OWNER' && team.seats.some((s) => s.scope === 'SUCCESSOR') ? (
            <p>Handover pending. Release the reservation to cancel and resume invitations.</p>
          ) : team.role === 'OWNER' && !team.eligible ? (
            <p role="status">New invitations are paused while usage is unavailable.</p>
          ) : team.role === 'OWNER' && team.orgUsed >= team.orgLimit && multiple ? (
            <p role="status">
              Organization seat limit reached. Release a seat on any team license to invite another member.
            </p>
          ) : reserved >= team.capacity ? (
            <p role="status">
              {team.role === 'SEAT_STEWARD' && !team.seats.length
                ? 'All seats are reserved. Contact the owner.'
                : 'Release a seat before inviting another member.'}
            </p>
          ) : team.candidates.length > 0 ? (
            <form
              key={revision}
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                save('INVITE', {
                  memberId: Number(form.get('member')),
                  ...(form.get('scope')
                    ? { scope: form.get('scope') as Scope }
                    : form.has('admin')
                      ? { scope: 'TEST_ADMIN' as const }
                      : {}),
                });
              }}
            >
              <label className="grow text-sm">
                Organization member
                <select
                  required
                  name="member"
                  className={field}
                  value={selected ?? ''}
                  onChange={(e) => setSelected(Number(e.target.value))}
                >
                  <option value="" disabled>
                    Select a member
                  </option>
                  {team.candidates.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} · #{m.id}
                    </option>
                  ))}
                </select>
              </label>
              {candidate?.canReviewBilling || candidate?.canManageSeats ? (
                <label key={selected} className="grow text-sm">
                  Permission
                  <select name="scope" defaultValue="" className={field}>
                    <option value="">Status reader</option>
                    {candidate.canReviewBilling && (
                      <option value="BILLING_REVIEW">Billing reviewer · view unit price and paid changes</option>
                    )}
                    {candidate.canManageSeats && (
                      <option value="SEAT_STEWARD">Seat steward · invite and release status readers</option>
                    )}
                    {candidate.canManageTests && (
                      <option value="TEST_ADMIN">Technical administrator · disconnect test installations</option>
                    )}
                  </select>
                </label>
              ) : (
                candidate?.canManageTests && (
                  <label key={selected} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="admin" /> Allow this technical administrator to disconnect staging and
                    localhost installations
                  </label>
                )
              )}
              <button disabled={change.busy} className={primary}>
                Invite member
              </button>
            </form>
          ) : (
            <p className={muted}>No other verified members available.</p>
          )}
          {team.role === 'SEAT_STEWARD' && (
            <h3 className="font-semibold">Manageable status seats ({team.seats.length})</h3>
          )}
          {team.role === 'OWNER' && team.seats.some((s) => s.scope === 'SEAT_STEWARD') && (
            <p className={muted}>
              Releasing the steward ends their management access. Review and release their reader invitations
              separately.
            </p>
          )}
          <ul className="divide-y">
            {team.seats.map((s) => (
              <li className="flex flex-wrap items-center justify-between gap-3 py-3" key={s.inviteId}>
                <div>
                  <strong>
                    {s.name ?? 'Unavailable member'} · #{s.memberId}
                  </strong>
                  <p className={muted}>
                    {roleName(s.scope)} ·{' '}
                    {!s.name || s.paused ? 'Access unavailable' : s.accepted ? 'Accepted' : 'Pending'} · Until{' '}
                    {date(s.until)}
                  </p>
                </div>
                {confirm === s.inviteId ? (
                  <div className="flex flex-wrap gap-2">
                    <button className={secondary} disabled={change.busy} onClick={() => setConfirm('')}>
                      Cancel
                    </button>
                    <button
                      disabled={change.busy}
                      className={primary}
                      onClick={() => save('REVOKE', { inviteId: s.inviteId })}
                    >
                      Confirm release
                    </button>
                  </div>
                ) : (
                  <button className={secondary} disabled={change.busy} onClick={() => setConfirm(s.inviteId)}>
                    Release seat
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : team.role === 'INVITED' && team.scope === 'SUCCESSOR' ? (
        <button
          className={secondary}
          disabled={change.busy}
          onClick={() => save('DECLINE', { inviteId: team.inviteId })}
        >
          Decline handover
        </button>
      ) : team.role === 'INVITED' ? (
        <>
          <p>
            Respond by {date(team.until)} to join as a {roleName(team.scope).toLowerCase()}.
          </p>
          <div className="flex flex-wrap gap-2">
            {(['ACCEPT', 'DECLINE'] as const).map((action) => (
              <button
                key={action}
                className={action === 'ACCEPT' ? primary : secondary}
                disabled={change.busy}
                onClick={() =>
                  save(action, {
                    inviteId: team.inviteId,
                    ...(action === 'ACCEPT' && team.scope ? { scope: team.scope } : {}),
                  })
                }
              >
                {human(action)} invitation
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className={muted}>
            {team.role === 'TEST_ADMIN' ? 'Technical administrator' : 'Status reader'} until {date(team.until)}
          </p>
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {Object.entries({
              License: human(team.status),
              Installations: `${team.installations} / ${team.limit ?? '∞'}`,
              Support: team.support ? 'Available' : 'Unavailable',
              Updates: team.updates ? 'Available' : 'Unavailable',
            }).map(([name, value]) => (
              <div key={name}>
                <dt className={muted}>{name}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          {team.role === 'TEST_ADMIN' && (
            <div className="space-y-3">
              <h3 className="font-semibold">Test installations</h3>
              <p className={muted}>
                Match the activation reference with the owner before disconnecting. Production installations are not
                shown.
              </p>
              {!team.bindings.length && <p>No active test installations.</p>}
              {team.bindings.map((b) => (
                <div key={b.activationId} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                  <div>
                    <strong>
                      {human(b.environment)} · {b.activationId.slice(-8)}
                    </strong>
                    <p className={muted}>Registered {new Date(b.openedAt).toLocaleString()}</p>
                  </div>
                  {confirm === b.activationId ? (
                    <div className="space-y-2 text-sm">
                      <p>This frees one slot. The installation will need to pair again.</p>
                      <div className="flex flex-wrap gap-2">
                        <button disabled={change.busy} className={secondary} onClick={() => setConfirm('')}>
                          Cancel
                        </button>
                        <button
                          disabled={change.busy}
                          className={primary}
                          onClick={() =>
                            save('DISCONNECT', { inviteId: team.inviteId, activationId: b.activationId, confirm: true })
                          }
                        >
                          Confirm disconnect
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button disabled={change.busy} className={secondary} onClick={() => setConfirm(b.activationId)}>
                      Disconnect
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
