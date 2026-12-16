import Compatibility, { type Matrix } from '@/components/licensing/Compatibility';
import { useState } from 'react';
import { isAxiosError } from 'axios';
import api from '@/lib/api';
import {
  Badge,
  date,
  field,
  human,
  label,
  Loading,
  muted,
  Notice,
  primary,
  useAction,
  usePages,
  write,
} from '@/components/licensing/shared';

type Release = {
  versionId: string;
  version: string;
  kind: string;
  changelog: string;
  compatibility: Matrix | null;
  minimumVersion?: string;
  releaseAt: string;
  withdrawn: boolean;
  purchased: boolean;
  updateEligible: boolean;
};
type RecordItem = {
  id: string;
  version: string;
  channel: string;
  source: string;
  grantedAt: string;
  consumedAt: string | null;
  status: string;
};
type Quota = {
  limit: number | null;
  remaining: number | null;
  consumed: number;
  endsAt: string | null;
  reason: string | null;
};
type Ticket = { grant: string; sha256: string; size: number };

async function savePackage(licenseId: string, release: Release) {
  const { grant, sha256, size } = await write<Ticket>('/licensing/downloads', {
    licenseId,
    versionId: release.versionId,
  });
  // No automatic network replay: a lost response may already have consumed the ticket.
  const file = await api
    .post<Blob>(
      '/licensing/downloads/consume',
      { grant },
      { responseType: 'blob', headers: { 'Idempotency-Key': crypto.randomUUID() } },
    )
    .catch(async (error) => {
      if (isAxiosError(error) && error.response?.data instanceof Blob) {
        const data = await error.response.data
          .text()
          .then((text) => JSON.parse(text))
          .catch(() => null);
        throw new Error(data?.error?.message || 'Download unavailable. Check your history.');
      }
      throw new Error('Transfer interrupted. Check download history before trying again.');
    });
  const hash = await crypto.subtle.digest('SHA-256', await file.data.arrayBuffer());
  const actual = Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('');
  if (file.data.size !== size || actual !== sha256)
    throw new Error('File verification failed. Contact Windels support.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file.data);
  link.download = `windels-${release.version}.bin`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function Versions({
  licenseId,
  channel,
  quota,
  refresh,
}: {
  licenseId: string;
  channel: string;
  quota: Quota;
  refresh: () => void;
}) {
  const page = usePages<Release, { latest: Release | null }>(
    `/licensing/me/licenses/${licenseId}/versions?channel=${channel}`,
  );
  const action = useAction();
  if (!page.items) return <Loading {...page} />;
  return (
    <>
      <p className={muted}>
        Latest release: {page.data?.latest?.version ?? 'None'}. Check installation compatibility before updating.
      </p>
      <Notice error={action.error} />
      {page.items.map((v) => (
        <article key={v.versionId} className="space-y-3 border-t pt-4">
          <div className="flex flex-wrap justify-between gap-2">
            <strong>
              {v.version} · {human(v.kind)}
            </strong>
            <Badge
              value={
                v.withdrawn ? 'WITHDRAWN' : v.purchased ? 'PURCHASED' : v.updateEligible ? 'ELIGIBLE' : 'NOT_COVERED'
              }
            />
          </div>
          <p className={muted}>
            {date(v.releaseAt)} · Minimum installed version: {v.minimumVersion || 'Any'}
          </p>
          <p className="whitespace-pre-wrap text-sm">{v.changelog}</p>
          <Compatibility version={v.version} matrix={v.compatibility} />
          {!v.withdrawn && (v.purchased || v.updateEligible) && !quota.reason && (
            <button
              disabled={action.busy}
              className={primary}
              onClick={() =>
                action.run(async () => {
                  try {
                    await savePackage(licenseId, v);
                  } finally {
                    refresh();
                    page.reload();
                  }
                }, 'Verified package sent to your browser')
              }
            >
              Download {v.version}
            </button>
          )}
        </article>
      ))}
      {page.pager}
    </>
  );
}
export default function Delivery({ licenseId }: { licenseId: string }) {
  const [channel, setChannel] = useState('stable');
  const history = usePages<RecordItem, { quota: Quota }>(`/licensing/me/licenses/${licenseId}/downloads`);
  const quota = history.data?.quota;
  if (!quota) return <Loading {...history} />;
  return (
    <>
      <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
        <strong>
          {quota.remaining === null
            ? 'Unlimited downloads'
            : `${quota.remaining} of ${quota.limit} downloads remaining`}
        </strong>
        <p>
          {quota.endsAt ? `Download window ends ${new Date(quota.endsAt).toLocaleString()}` : 'No download expiry'} ·{' '}
          {quota.consumed} started
        </p>
        <p className={muted}>
          The purchased release does not require update coverage. Other active releases, including older rollback versions,
          require update coverage. Each transfer counts when it starts, even if interrupted.
        </p>
        {quota.reason && (
          <p className="font-semibold text-orange-900">{human(quota.reason)}. Contact Windels if you need help.</p>
        )}
      </div>
      <label className={label}>
        Release channel
        <select className={`${field} max-w-xs`} value={channel} onChange={(e) => setChannel(e.target.value)}>
          <option value="stable">Stable</option>
          <option value="beta">Beta</option>
        </select>
      </label>
      <Versions key={channel} channel={channel} licenseId={licenseId} quota={quota} refresh={history.first} />
      <h3 className="border-t pt-5 font-bold">Download history</h3>
      {!history.items?.length && <p className={muted}>No downloads requested yet.</p>}
      {history.items?.map((item) => (
        <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b pb-3 text-sm">
          <div>
            <strong>{item.version}</strong> · {human(item.channel)} · {human(item.source)}
            <p className={muted}>{new Date(item.consumedAt ?? item.grantedAt).toLocaleString()}</p>
          </div>
          <Badge value={item.status} />
        </div>
      ))}
      {history.pager}
    </>
  );
}
