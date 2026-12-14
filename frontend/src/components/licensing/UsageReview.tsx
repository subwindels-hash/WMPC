'use client';
import { AgreementText, type Agreement } from './AgreementText';
import { PolicySummary } from './LegalPolicy';
import type { LegalPolicy } from './terms';
import { useState } from 'react';
import { type CaseHeaders, field, human, label, muted, Notice, primary, secondary, useAction, write } from './shared';

const names = {
  NONE: 'No declaration',
  DECLARE: 'Awaiting review',
  CLEAR: 'Within declared limits',
  FINDING: 'Correction requested',
  APPEAL: 'Appeal pending',
  UPHOLD: 'Finding upheld',
  OVERTURN: 'Finding overturned',
  EXCEPTION: 'Temporary exception',
  EXPIRED: 'Exception expired',
};
const decisions = {
  FINDING: 'Request correction',
  EXCEPTION: 'Grant temporary exception',
  CLEAR: 'Confirm within limits',
  UPHOLD: 'Uphold finding',
  OVERTURN: 'Overturn finding',
};
const grounds = {
  SCOPE_INTERPRETATION: 'Interpretation of the terms',
  PURCHASE_RECORD: 'Purchase record',
  PRIOR_EXCEPTION: 'Earlier exception',
};
const environments = ['PRODUCTION', 'STAGING', 'DEVELOPMENT', 'LOCALHOST'];
type Action = keyof typeof decisions | 'APPEAL' | 'DECLARE';
type Event = {
  action: Action;
  sequence: number;
  createdAt: string;
  expiresAt: string | null;
  reason?: string;
  grounds?: keyof typeof grounds;
  actorId?: number;
  agreementSha256?: string;
  snapshot: {
    usage: { installations: number; environments: string[] };
    issues: string[];
    limit: number;
    allowed: string[];
    licenseRevision: number;
  };
};
export type UsageCase = {
  agreement?: Agreement;
  evidenceUnavailable?: boolean;
  version: number;
  status: keyof typeof names;
  actions: Action[];
  licenseRevision: number;
  limit: number;
  policy: { legalPolicy?: LegalPolicy; terms: string; originalLimit: number; planRevision: number; allowed: string[]; acceptedDigest: string };
  items: Event[];
};
const list = (values: string[]) => values.map(human).join(', ') || 'None';
function Evidence({ event }: { event: Event }) {
  const { usage, limit, issues, allowed } = event.snapshot;
  return (
    <div className="space-y-1">
      <p>
        Declared: {usage.installations} installations · {list(usage.environments)}
      </p>
      {issues.includes('LIMIT') && <p>Declared installations exceed the {limit} slots available at declaration.</p>}
      {issues.includes('ENVIRONMENT') && (
        <p>Outside the purchased environments: {list(usage.environments.filter((e) => !allowed.includes(e)))}.</p>
      )}
      {event.expiresAt && <p>Exception ends {new Date(event.expiresAt).toLocaleString()}.</p>}
      {event.grounds && <p>Appeal: {grounds[event.grounds]}</p>}
      {event.agreementSha256 && <p>Reviewed document SHA-256: <code>{event.agreementSha256}</code></p>}
      {event.actorId && (
        <p className={muted}>
          Actor #{event.actorId}
          {event.reason && ` · ${event.reason}`}
        </p>
      )}
    </div>
  );
}
export default function UsageReview({
  data,
  path,
  headers,
  refresh,
}: {
  data: UsageCase;
  path: string;
  headers?: CaseHeaders;
  refresh: () => void;
}) {
  const action = useAction();
  const [decision, setDecision] = useState('');
  const { policy, items, actions, status } = data;
  const latest = items[0];
  const submit = (body: object) =>
    action.run(async () => {
      await write(path + '/compliance', body, data.version, 'post', undefined, headers);
      refresh();
    }, 'Usage review updated');
  return (
    <section aria-label="Usage review" className="space-y-4 text-sm [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold">Usage review · {names[status]}</h3>
        <button className={secondary} type="button" onClick={refresh}>
          Refresh review
        </button>
      </div>
      <p>
        This review records declared use only. Findings and exceptions do not change license rights, activation limits
        or billing.
      </p>
      <div className="space-y-2 rounded-xl bg-slate-50 p-4">
        <h4 className="font-semibold">Purchased terms · revision {policy.planRevision}</h4>
        <PolicySummary policy={policy.legalPolicy} />
        <p className="whitespace-pre-wrap">{policy.terms}</p>
        <p>
          Original slots: {policy.originalLimit} · Current slots: {data.limit}
        </p>
        <p>Allowed environments: {list(policy.allowed)}</p>
      </div>
      {latest && <Evidence event={latest} />}
      {['FINDING', 'UPHOLD', 'EXPIRED'].includes(status) && !headers && (
        <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
          Check your installations against the purchased terms. Remove excess installations or move them to an allowed
          environment, then submit a corrected declaration.
          {actions.includes('APPEAL') && ' If the finding is incorrect, appeal before submitting a replacement.'}
        </p>
      )}
      <Notice error={action.error} />
      {!headers && actions.includes('APPEAL') && (
        <form
          className="space-y-3 rounded-xl border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit({ action: 'APPEAL', grounds: new FormData(e.currentTarget).get('grounds') });
          }}
        >
          <label className={label}>
            Reason for appeal
            <select required className={field} name="grounds">
              <option value="">Choose a reason</option>
              {Object.entries(grounds).map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <p>A different reviewer will decide the appeal. You cannot replace the declaration while it is pending.</p>
          <button className={secondary} disabled={action.busy}>
            Submit appeal
          </button>
        </form>
      )}
      {!headers && actions.includes('DECLARE') && (
        <form
          className="space-y-3 rounded-xl border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void submit({
              action: 'DECLARE',
              acceptedDigest: policy.acceptedDigest,
              licenseRevision: data.licenseRevision,
              confirm: true,
              usage: { installations: Number(form.get('installations')), environments: form.getAll('env') },
            });
          }}
        >
          <h4 className="font-semibold">{latest ? 'Replace declaration' : 'Declare current use'}</h4>
          {latest && (
            <p>
              A new declaration replaces the current review, including any exception. Previous records are retained.
            </p>
          )}
          <label className={label}>
            Number of installations
            <input type="number" required min="0" max="1000000" name="installations" className={field} />
          </label>
          <fieldset>
            <legend className={label}>Environments in use</legend>
            <p className={muted}>Select each environment once. Leave all unchecked for zero installations.</p>
            <div className="mt-2 flex flex-wrap gap-3">
              {environments.map((v) => (
                <label key={v} className="flex items-center gap-2">
                  <input type="checkbox" name="env" value={v} />
                  {human(v)}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-start gap-2">
            <input type="checkbox" required />I have reviewed the purchased terms and confirm this declaration is
            accurate.
          </label>
          <button className={primary} disabled={action.busy}>
            Submit declaration
          </button>
        </form>
      )}
      {headers && data.evidenceUnavailable && (
        <p role="alert">The purchase receipt could not be verified. Escalate the evidence mismatch before deciding.</p>
      )}
      {headers && status === 'APPEAL' && !actions.length && !data.evidenceUnavailable && (
        <p>A different authorized reviewer must decide this appeal.</p>
      )}
      {headers && actions.length > 0 && (
        <form
          className="space-y-3 rounded-xl border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void submit({
              action: decision,
              ...(data.agreement ? { agreementSha256: data.agreement.sha256 } : {}),
              reason: form.get('reason'),
              ...(decision === 'EXCEPTION' ? { days: Number(form.get('days')) } : {}),
            });
          }}
        >
          {data.agreement && (
            <div key={data.agreement.sha256} className="space-y-3">
              <AgreementText agreement={data.agreement} archived />
              <label className="flex items-start gap-2">
                <input type="checkbox" required /> I reviewed the archived agreement for this appeal.
              </label>
            </div>
          )}
          <label className={label}>
            Review decision
            <select required className={field} value={decision} onChange={(e) => setDecision(e.target.value)}>
              <option value="">Choose decision</option>
              {Object.entries(decisions)
                .filter(([key]) => actions.includes(key as Action))
                .map(([key, name]) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                ))}
            </select>
          </label>
          {decision === 'EXCEPTION' && (
            <label className={label}>
              Exception duration in days (1–30)
              <input required type="number" name="days" min="1" max="30" className={field} />
            </label>
          )}
          <label className={label}>
            Internal reason · no credentials or personal data
            <input required minLength={3} maxLength={160} className={field} name="reason" />
          </label>
          <button className={primary} disabled={action.busy}>
            Record decision
          </button>
        </form>
      )}
      {latest && (
        <details>
          <summary className="cursor-pointer font-semibold">Recent review history (up to 10 events)</summary>
          {items.map((item) => (
            <article key={item.sequence} className="space-y-1 border-b py-3">
              <strong>
                #{item.sequence} · {names[item.action]}
              </strong>
              <p className={muted}>
                {new Date(item.createdAt).toLocaleString()} · License revision {item.snapshot.licenseRevision}
              </p>
              <Evidence event={item} />
            </article>
          ))}
        </details>
      )}
    </section>
  );
}
