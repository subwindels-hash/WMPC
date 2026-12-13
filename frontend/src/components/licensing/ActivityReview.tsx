'use client';
import { useState } from 'react';
import { type CaseHeaders, field, label, muted, Notice, primary, secondary, useAction, write } from './shared';
const signals = {
  RESETS: 'Repeated staff resets',
  VELOCITY: 'Rapid changes across production sites',
  CONCURRENT_CHANGE: 'Multiple current sites after changes in deployment',
};
const actions = {
  DISMISS: 'Dismiss',
  ESCALATE: 'Request owner review',
  APPEAL: 'Submit appeal',
  OVERTURN: 'Overturn concern',
  UPHOLD: 'Uphold concern',
  RESOLVE: 'Close without further action',
};
const status = {
  DISMISS: 'Dismissed',
  ESCALATE: 'Owner review requested',
  APPEAL: 'Appeal pending',
  OVERTURN: 'Concern overturned',
  UPHOLD: 'Concern upheld',
  RESOLVE: 'Closed',
};
const reasons = {
  MIGRATION: 'Site migration',
  REINSTALL: 'Software reinstallation',
  TRANSFER_SUPPORT: 'Assisted setup or transfer',
  OTHER: 'Other legitimate use',
  EXPECTED_USE: 'Expected use',
  INSUFFICIENT_EVIDENCE: 'Insufficient evidence',
  UNEXPLAINED: 'Activity needs clarification',
  REVIEWED: 'Concern remains after review',
};
type Action = keyof typeof actions;
type Reason = keyof typeof reasons;
const choices: Record<Action, Reason[]> = {
  DISMISS: ['MIGRATION', 'REINSTALL', 'EXPECTED_USE', 'INSUFFICIENT_EVIDENCE'],
  ESCALATE: ['UNEXPLAINED'],
  APPEAL: ['MIGRATION', 'REINSTALL', 'TRANSFER_SUPPORT', 'OTHER'],
  OVERTURN: ['EXPECTED_USE', 'INSUFFICIENT_EVIDENCE'],
  UPHOLD: ['REVIEWED'],
  RESOLVE: ['EXPECTED_USE', 'INSUFFICIENT_EVIDENCE'],
};
type Snapshot = {
  signals: (keyof typeof signals)[];
  capacity: number;
  active: number;
  distinct: number;
  opens: number;
  resets: number;
  since: string;
  version: number;
};
export type ActivityCase = {
  version: number;
  actions: Action[];
  preview: { snapshot: Snapshot; digest: string } | null;
  items: { action: Action; reason: Reason; actorId?: number; at: string; observedAt: string; snapshot: Snapshot }[];
};
const time = (date: string) => new Date(date).toLocaleString();
function Evidence({ facts, end }: { facts: Snapshot; end?: string }) {
  return (
    <div className="space-y-3 rounded-xl bg-slate-50 p-4">
      <p className="font-semibold">{facts.signals.map((s) => signals[s]).join(' · ') || 'No new activity to review'}</p>
      <p className={muted}>
        Production only · From {time(facts.since)} {end ? `to ${time(end)}` : 'to the latest refresh'} · Rules v
        {facts.version}
      </p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Object.entries({
          Activations: facts.opens,
          'Distinct sites': facts.distinct,
          'Active sites at review': facts.active,
          'Staff resets': facts.resets,
          'Licensed slots': facts.capacity,
        }).map(([name, count]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd className="text-xl font-bold tabular-nums">{count}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
export default function ActivityReview({
  data,
  path,
  headers,
  refresh,
}: {
  data: ActivityCase;
  path: string;
  headers?: CaseHeaders;
  refresh: () => void;
}) {
  const change = useAction();
  const [chosen, choose] = useState<Action>();
  const latest = data.items[0];
  const action = chosen && data.actions.includes(chosen) ? chosen : undefined;
  const permitted = data.actions.filter((k) => (headers ? k !== 'APPEAL' : k === 'APPEAL'));
  return (
    <section aria-label="Activity review" className="space-y-4 text-sm [overflow-wrap:anywhere]">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h3 className="font-bold">Activity review{latest && ` · ${status[latest.action]}`}</h3>
        <button type="button" className={secondary} onClick={refresh}>
          Refresh activity
        </button>
      </div>
      <p>
        Unusual activity is not proof of misuse. This review does not change your license rights, access or billing.
      </p>
      {headers && (
        <p className={muted}>
          Check for migrations, reinstalls and support work before contacting the owner. A rapid migration can trigger a
          prompt. No IP addresses or network data are used.
        </p>
      )}
      {latest && (
        <div className="space-y-2">
          <p>
            Last decision: {reasons[latest.reason]} · {time(latest.at)}
          </p>
          <Evidence facts={latest.snapshot} end={latest.observedAt} />
        </div>
      )}
      {headers && data.preview && (
        <>
          <h4 className="font-semibold">New activity</h4>
          <Evidence facts={data.preview.snapshot} />
        </>
      )}
      {!headers && latest?.action === 'ESCALATE' && (
        <p>If there is a legitimate explanation, appeal below. A different staff member will review it.</p>
      )}
      {headers && latest?.action === 'APPEAL' && !permitted.length && (
        <p>A different authorized reviewer must decide this appeal.</p>
      )}
      <Notice error={change.error} />
      {!!permitted.length && (
        <form
          className="space-y-3 rounded-xl border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!action || !permitted.includes(action)) return;
            const reason = new FormData(e.currentTarget).get('reason');
            const body = {
              action,
              reason,
              ...(action === 'DISMISS' || action === 'ESCALATE' ? { digest: data.preview?.digest } : {}),
            };
            void change.run(
              async () => {
                await write(path + '/activity-review', body, data.version, 'post', undefined, headers);
                refresh();
              },
              headers ? 'Activity decision saved' : 'Appeal submitted',
            );
          }}
        >
          <label className={label}>
            {headers ? 'Activity decision' : 'Owner response'}
            <select className={field} required value={action ?? ''} onChange={(e) => choose(e.target.value as Action)}>
              <option value="">Choose action</option>
              {permitted.map((k) => (
                <option key={k} value={k}>
                  {actions[k]}
                </option>
              ))}
            </select>
          </label>
          {action && (
            <>
              <label className={label}>
                Reason
                <select key={action} name="reason" className={field} required>
                  <option value="">Choose reason</option>
                  {choices[action].map((k) => (
                    <option key={k} value={k}>
                      {reasons[k]}
                    </option>
                  ))}
                </select>
              </label>
              {action === 'ESCALATE' && <p>The owner will receive the activity summary and an option to appeal.</p>}
              <button className={primary} disabled={change.busy}>
                {actions[action]}
              </button>
            </>
          )}
        </form>
      )}
      {headers && data.items.length > 1 && (
        <details>
          <summary className="cursor-pointer font-semibold">Review history · latest 10</summary>
          {data.items.slice(1).map((item) => (
            <article key={item.at + item.action} className="space-y-2 py-3">
              <strong>
                {status[item.action]} · {reasons[item.reason]}
              </strong>
              <p>
                Actor #{item.actorId} · {time(item.at)}
              </p>
              <Evidence facts={item.snapshot} end={item.observedAt} />
            </article>
          ))}
        </details>
      )}
    </section>
  );
}
