'use client';
import { useState } from 'react';
import {
  field,
  label,
  Loading,
  muted,
  Notice,
  primary,
  secondary,
  useData,
  usePages,
  write,
  useAction,
  type CaseHeaders,
} from './shared';

const labels = {
  response: 'Response time',
  resolution: 'Problem resolution',
  knowledge: 'Technical knowledge',
  experience: 'Customer experience',
};
const dimensions = Object.keys(labels) as (keyof typeof labels)[];
type Scores = Record<keyof typeof labels, number>;
const states = {
  NONE: '',
  PENDING: 'Awaiting review',
  ACCEPTED: 'Accepted',
  DECLINED: 'Declined',
  APPEALED: 'Second review requested',
  FINAL: 'Declined after appeal',
};
export type Feedback = {
  editable: boolean;
  responseSeconds: number | null;
  rating: null | (Scores & { revision: number; editUntil: string; note: string | null; review: keyof typeof states });
};
function duration(seconds: number) {
  if (seconds < 60) return 'Under a minute';
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`;
}
function Breakdown({ scores }: { scores: Scores }) {
  return (
    <dl className="space-y-2 text-sm">
      {dimensions.map((k) => (
        <div className="flex flex-wrap items-center justify-between gap-2" key={k}>
          <dt>{labels[k]}</dt>
          <dd className="flex items-center gap-2 font-semibold tabular-nums">
            <span aria-hidden className="h-1.5 w-16 overflow-hidden rounded bg-slate-200">
              <span className="block h-full rounded bg-orange-600" style={{ width: `${scores[k] * 20}%` }} />
            </span>
            {scores[k].toFixed(1)} / 5
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function RatingSummary({ productId }: { productId: number }) {
  const page = useData<{ summary: null | (Scores & { count: number; meanSeconds: number | null }) }>(
    `/licensing/products/${productId}/support-ratings`,
  );
  const data = page.data?.summary;
  return (
    <section className="my-3 space-y-3 rounded-xl border bg-white p-4 text-left text-slate-900">
      <h3 className="font-bold">Technical support ratings</h3>
      {!page.data ? (
        <Loading {...page} />
      ) : !data ? (
        <p className={muted}>Scores appear after at least five verified buyers rate support.</p>
      ) : (
        <>
          <p className={muted}>{data.count} rated cases · Separate from product reviews</p>
          <Breakdown scores={data} />
          {data.meanSeconds !== null && (
            <p className="border-t pt-3 text-xs">
              Average time to first seller reply: {duration(data.meanSeconds)} · Measured on answered, rated cases
            </p>
          )}
        </>
      )}
    </section>
  );
}
export function RatingForm({ feedback, path, reload }: { feedback: Feedback; path: string; reload: () => void }) {
  const { rating: r, editable, responseSeconds } = feedback;
  const [editing, edit] = useState(false);
  const action = useAction();
  return (
    <section className="space-y-3 rounded-xl border border-orange-200 bg-orange-50/40 p-4 text-slate-900">
      <h3 className="font-bold">{r ? 'Your support rating' : 'Rate technical support'}</h3>
      <p className={muted}>
        Measured first seller reply: {responseSeconds === null ? 'No reply recorded' : duration(responseSeconds)}
      </p>
      {r && !editing ? (
        <>
          <Breakdown scores={r} />
          {r.note && (
            <div className="space-y-2 border-t pt-2 text-sm">
              <p className={muted}>Private note · {states[r.review]}</p>
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{r.note}</p>
              {r.review === 'DECLINED' && (
                <button
                  className={secondary}
                  disabled={action.busy}
                  onClick={() =>
                    action.run(async () => {
                      await write(path, { action: 'APPEAL' }, r.revision);
                      reload();
                    }, 'Second review requested')
                  }
                >
                  Appeal note decision
                </button>
              )}
            </div>
          )}
          {editable && (
            <div className="flex flex-wrap items-center gap-2">
              <button className={secondary} onClick={() => edit(true)}>
                Edit rating
              </button>
              <span className={muted}>Until {new Date(r.editUntil).toLocaleString()}</span>
            </div>
          )}
        </>
      ) : (
        editable && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const scores = Object.fromEntries(dimensions.map((k) => [k, Number(data.get(k))]));
              const note = String(data.get('note') ?? '').trim();
              action.run(async () => {
                await write(path, { action: 'RATE', ...scores, note: note || undefined }, r?.revision);
                edit(false);
                reload();
              }, 'Support rating saved');
            }}
          >
            <p className={muted}>
              1 = Poor · 5 = Excellent. Only combined scores are shared. You can edit for 48 hours.
            </p>
            {dimensions.map((k) => (
              <fieldset key={k} className="min-w-0">
                <legend className={label}>{labels[k]}</legend>
                <div className="mt-1 grid grid-cols-5 gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <label className="cursor-pointer" key={n}>
                      <input
                        type="radio"
                        className="peer sr-only"
                        name={k}
                        required
                        value={n}
                        defaultChecked={r?.[k] === n}
                      />
                      <span className="block rounded-lg border bg-white py-2 text-center text-sm font-semibold peer-checked:border-orange-800 peer-checked:bg-orange-700 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-slate-900">
                        {n}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <label className={label}>
              Private note to Windels (optional)
              <textarea
                name="note"
                className={field}
                maxLength={500}
                defaultValue={r?.note ?? ''}
                readOnly={r?.review === 'APPEALED' || r?.review === 'FINAL'}
                placeholder="No credentials or personal details. Notes are reviewed, not published."
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button className={primary} disabled={action.busy}>
                {r ? 'Save changes' : 'Submit rating'}
              </button>
              {r && (
                <button type="button" className={secondary} disabled={action.busy} onClick={() => edit(false)}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        )
      )}
      <Notice error={action.error} />
    </section>
  );
}
export function NoteQueue({ headers }: { headers: CaseHeaders }) {
  const path = '/licensing/admin/support-ratings';
  const page = usePages<{ ticketId: string; note: string; review: string; revision: number }>(path, headers);
  const action = useAction();
  if (!page.items) return <Loading {...page} />;
  return (
    <section className="my-4 space-y-3">
      <p className={muted}>
        Private notes across this tenant. Decisions never change scores. Appeals require a different reviewer.
      </p>
      {!page.items.length && <p>No notes awaiting your review.</p>}
      {page.items.map((r) => (
        <form
          key={r.ticketId}
          className="space-y-2 rounded-lg border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            action.run(async () => {
              await write(
                path + '/' + r.ticketId,
                { accept: data.get('decision') === 'accept', reason: data.get('reason') },
                r.revision,
                'post',
                undefined,
                headers,
              );
              page.first();
            }, 'Decision recorded');
          }}
        >
          <h3 className="font-bold">{r.review === 'APPEALED' ? 'Appeal' : 'New note'}</h3>
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{r.note}</p>
          <label className={label}>
            Decision
            <select name="decision" className={field} required>
              <option value="">Select decision</option>
              <option value="accept">Accept</option>
              <option value="decline">Decline</option>
            </select>
          </label>
          <label className={label}>
            Review reason
            <input
              className={field}
              name="reason"
              required
              minLength={3}
              maxLength={500}
              placeholder="Reference the policy, not the note text"
            />
          </label>
          <button disabled={action.busy} className={primary}>
            Record decision
          </button>
        </form>
      ))}
      <Notice error={action.error} />
      {page.pager}
    </section>
  );
}
