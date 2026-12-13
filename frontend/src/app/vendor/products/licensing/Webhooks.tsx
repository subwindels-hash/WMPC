'use client';
import Link from 'next/link';
import { useState } from 'react';
import {
  Badge,
  Loading,
  Notice,
  human,
  muted,
  primary,
  secondary,
  useAction,
  useData,
  write,
} from '@/components/licensing/shared';

type History = {
  approved: { url: string; topics: string[]; receiver: string } | null;
  subscription: {
    id: string;
    topics: string[];
    keyVersion: number;
    state: string;
    publicKey: string | null;
  } | null;
  items: {
    id: string;
    topic: string;
    state: string;
    attempts: number;
    replays: number;
    lastStatus: number | null;
    dueAt: string | null;
    createdAt: string;
  }[];
  nextBefore: string | null;
};
export default function Webhooks({ productId }: { productId: number }) {
  const [failed, setFailed] = useState(false);
  const [pages, setPages] = useState<string[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [confirm, setConfirm] = useState('');
  const path = `/products/${productId}/webhooks`;
  const query = new URLSearchParams();
  if (failed) query.set('failed', '1');
  if (pages.length) query.set('before', pages[pages.length - 1]);
  const page = useData<History>(path + (query.size ? '?' + query : ''));
  const action = useAction();
  const refresh = () => {
    setPages([]);
    setConfirm('');
    setTopics([]);
    page.reload();
  };
  if (!page.data) return <Loading error={page.error} reload={refresh} />;
  const { approved, subscription: s, items, nextBefore } = page.data;
  const change = (name: string, deliveryId?: string) =>
    action.run(
      async () => {
        await write(
          path,
          s
            ? {
                action: name,
                subscriptionId: s.id,
                keyVersion: s.keyVersion,
                ...(deliveryId ? { deliveryId } : {}),
              }
            : { action: name, receiver: approved?.receiver, topics },
        );
        refresh();
        setFailed(false);
      },
      {
        SUBSCRIBE: 'Verification queued',
        REDELIVER: 'Redelivery queued',
        ROTATE: 'Verification key changed',
        DISABLE: 'Webhook disabled',
      }[name] || 'Saved',
    );
  const blocked = s?.state === 'BLOCKED';
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Licensing webhooks</h2>
          <p className={muted}>
            Development pilot ·{' '}
            <Link className="underline" href="/developer/licensing/v1#webhooks">
              Receiver guide
            </Link>
          </p>
        </div>
        <button className={secondary} onClick={refresh}>
          Refresh
        </button>
      </div>
      <Notice error={action.error} />
      {blocked || !approved ? (
        <p role="alert">
          Receiver approval is missing or changed. Disable this subscription before starting again.
        </p>
      ) : (
        <div className="rounded-xl bg-slate-50 p-4">
          <p className={muted}>Approved HTTPS receiver</p>
          <code className="text-sm">{approved.url}</code>
        </div>
      )}
      {!s && approved && (
        <fieldset className="space-y-4">
          <legend className="font-semibold">Choose events</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {approved.topics.map((t) => (
              <label key={t} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={topics.includes(t)}
                  onChange={(e) =>
                    setTopics(e.target.checked ? [...topics, t] : topics.filter((v) => v !== t))
                  }
                />
                {human(t)}
              </label>
            ))}
          </div>
          <p className={muted}>
            Only future events are sent, after your receiver confirms ownership. Events include the public
            license ID, product, tenant and change sequence. They never contain license keys.
          </p>
          <button
            className={primary}
            disabled={action.busy || !topics.length}
            onClick={() => change('SUBSCRIBE')}
          >
            Subscribe and verify
          </button>
        </fieldset>
      )}
      {s && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Badge value={s.state} />
            <span className={muted}>{s.topics.map(human).join(' · ')}</span>
          </div>
          {s.state === 'PENDING' && (
            <p className={muted}>
              Waiting for a signed challenge to be acknowledged. Configure the receiver with the public key
              below, then refresh to check delivery.
            </p>
          )}
          <dl className="space-y-3 text-sm">
            <div>
              <dt className={muted}>Subscription ID</dt>
              <dd>
                <code>{s.id}</code>
              </dd>
            </div>
            {s.publicKey && (
              <div>
                <dt className={muted}>Ed25519 public key · version {s.keyVersion}</dt>
                <dd>
                  <code className="select-all">{s.publicKey}</code>
                </dd>
              </div>
            )}
          </dl>
          <div className="flex flex-wrap gap-2">
            {!blocked && (
              <button className={secondary} onClick={() => setConfirm('ROTATE')}>
                Rotate key
              </button>
            )}
            <button className={secondary} onClick={() => setConfirm('DISABLE')}>
              Disable webhook
            </button>
          </div>
          {confirm && (
            <div className="space-y-3 rounded-xl bg-orange-50 p-4 text-sm">
              <p>
                {confirm === 'ROTATE'
                  ? 'The signing key changes immediately. Update your receiver before the next delivery.'
                  : 'Queued deliveries will be cancelled. Already transmitted events cannot be recalled.'}
              </p>
              <button className={primary} disabled={action.busy} onClick={() => change(confirm)}>
                Confirm {confirm === 'ROTATE' ? 'rotation' : 'disable'}
              </button>{' '}
              <button className={secondary} onClick={() => setConfirm('')}>
                Cancel
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-5">
            <h3 className="font-semibold">Delivery history</h3>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={failed}
                onChange={(e) => {
                  setPages([]);
                  setFailed(e.target.checked);
                }}
              />
              Failure queue only
            </label>
          </div>
          {!items.length && (
            <p className={muted}>{failed ? 'No exhausted deliveries.' : 'No deliveries yet.'}</p>
          )}
          {items.map((d) => (
            <article className="flex flex-wrap items-center justify-between gap-2 border-t py-3" key={d.id}>
              <div className="space-y-1">
                <h4 className="font-semibold">
                  {human(d.topic)} <Badge value={d.state} />
                </h4>
                <code className="text-xs">{d.id}</code>
                <p className={muted}>
                  {new Date(d.createdAt).toLocaleString()} · {d.attempts}/5 attempts · {d.replays}/3 replays
                  {d.lastStatus ? ` · HTTP ${d.lastStatus}` : ''}
                </p>
                {d.dueAt && <p className={muted}>Next attempt from {new Date(d.dueAt).toLocaleString()}</p>}
              </div>
              {!blocked &&
                d.replays < 3 &&
                (d.state === 'DEAD' || (d.state === 'SENT' && d.topic !== 'VERIFY')) && (
                  <button
                    className={secondary}
                    disabled={action.busy}
                    onClick={() => change('REDELIVER', d.id)}
                  >
                    Redeliver
                  </button>
                )}
            </article>
          ))}
          {(pages.length > 0 || nextBefore) && (
            <div className="flex justify-between">
              <button
                className={secondary}
                disabled={!pages.length}
                onClick={() => setPages(pages.slice(0, -1))}
              >
                Previous
              </button>
              <button
                className={secondary}
                disabled={!nextBefore}
                onClick={() => nextBefore && setPages([...pages, nextBefore])}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}
