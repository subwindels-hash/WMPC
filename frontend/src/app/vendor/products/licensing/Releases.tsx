import { useState } from 'react';
import {
  Badge,
  card,
  date,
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
} from '@/components/licensing/shared';
import Compatibility, { type Matrix } from '@/components/licensing/Compatibility';
import Requirements from './Requirements';
type Stable = { version: string; compatibility: Matrix | null };
type Release = {
  compatibility: Matrix | null;
  id: string;
  version: string;
  channel: string;
  kind: string;
  changelog: string;
  size: number;
  minimum_version: string | null;
  published_at: string | null;
  withdrawn_at: string | null;
  scan_state: string;
  sha256: string;
};
const mime = 'application/octet-stream';
function Editor({
  product,
  version,
  done,
  close,
  stable,
}: Scope & { stable?: Stable | null; version?: Release; done: () => void; close: () => void }) {
  const action = useAction();
  const [matrix, setMatrix] = useState<Matrix>(stable?.compatibility ?? { rules: [] });
  const [draft, setDraft] = useState(version?.id);
  const uploading = !version || version.scan_state === 'PENDING';
  const withdraw = !!version?.published_at;
  const title = uploading ? 'Upload package' : withdraw ? 'Withdraw release' : 'Publish release';
  return (
    <Modal title={title} close={close} busy={action.busy}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          action.run(async () => {
            if (uploading) {
              const file = f.get('package');
              if (!(file instanceof File) || !file.size || file.size > 16 * 1024 * 1024)
                throw new Error('Select a non-empty package up to 16 MiB.');
              const sha256 = Array.from(
                new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())),
                (v) => v.toString(16).padStart(2, '0'),
              ).join('');
              let id = draft;
              if (!id) {
                const result = await write<{ versionId: string }>(`/products/${product.productId}/versions`, {
                  compatibility:
                    matrix.rules.length ||
                    matrix.memoryMiB ||
                    matrix.storageMiB ||
                    matrix.cores ||
                    matrix.notes ||
                    matrix.testedOn
                      ? matrix
                      : undefined,
                  version: f.get('version'),
                  channel: f.get('channel'),
                  kind: f.get('kind'),
                  changelog: f.get('changelog'),
                  minimumVersion: f.get('minimum') || undefined,
                  size: file.size,
                  sha256,
                  contentType: mime,
                });
                id = result.versionId;
                setDraft(id);
              }
              await write(`/versions/${id}/package`, file, undefined, 'put', mime);
            } else if (withdraw) {
              await write(`/versions/${version.id}/withdraw`, { reason: f.get('reason') });
            } else {
              const release = f.get('release');
              await write(`/versions/${version.id}/publish`, {
                releaseAt: release ? new Date(String(release)).toISOString() : undefined,
              });
            }
            done();
          }, 'Release saved');
        }}
      >
        {version && (
          <p>
            {version.version} · {version.channel}
          </p>
        )}
        {version && <Compatibility preview matrix={version.compatibility} version={version.version} />}
        {!draft && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={label}>
                Version
                <input className={field} name="version" required placeholder="1.0.0" />
              </label>
              <label className={label}>
                Minimum installed version
                <input className={field} name="minimum" placeholder="Optional" />
              </label>
              <label className={label}>
                Channel
                <select name="channel" className={field}>
                  <option>stable</option>
                  <option>beta</option>
                </select>
              </label>
              <label className={label}>
                Type
                <select className={field} name="kind">
                  {['FEATURE', 'BUGFIX', 'SECURITY'].map((v) => (
                    <option key={v} value={v}>
                      {human(v)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className={label}>
              Changelog
              <textarea name="changelog" required maxLength={10000} className={field} />
            </label>
            <Requirements value={matrix} set={setMatrix} source={stable?.compatibility ? stable.version : undefined} />
          </>
        )}
        {uploading ? (
          <>
            {draft && <p className={muted}>Draft saved. Retry with the original file.</p>}
            <label className={label}>
              Private package · up to 16 MiB
              <input name="package" type="file" className={field} required />
            </label>
          </>
        ) : withdraw ? (
          <label className={label}>
            Withdrawal reason
            <textarea name="reason" required minLength={3} maxLength={500} className={field} />
          </label>
        ) : (
          <label className={label}>
            Release time (local) · leave blank to publish now
            <input name="release" type="datetime-local" className={field} />
          </label>
        )}
        <Notice error={action.error} />
        <button className={primary} disabled={action.busy}>
          {title}
        </button>
      </form>
    </Modal>
  );
}
export default function Releases(scope: Scope) {
  const page = usePages<Release, { stable: Stable | null }>(`/products/${scope.product.productId}/versions`);
  const restoreAction = useAction();
  const [current, setCurrent] = useState<Release | 'new'>();
  function done() {
    page.first();
    setCurrent(undefined);
  }
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Release history</h2>
        {scope.can('release') && (
          <button className={primary} disabled={!page.data} onClick={() => setCurrent('new')}>
            ＋ New release
          </button>
        )}
      </div>
      <Notice error={restoreAction.error} />
      {!page.items ? (
        <Loading {...page} />
      ) : !page.items.length ? (
        <Empty
          title="No releases yet"
          text="Upload a private package and changelog for the stable or beta channel. Publication requires a scanned package."
        />
      ) : (
        page.items.map((v) => (
          <article className={`${card} space-y-3 p-4`} key={v.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>
                {v.version} · {human(v.channel)} · {human(v.kind)}
              </strong>
              <Badge
                value={
                  v.withdrawn_at
                    ? 'WITHDRAWN'
                    : !v.published_at
                      ? 'DRAFT'
                      : Date.parse(v.published_at) > Date.now()
                        ? 'SCHEDULED'
                        : 'PUBLISHED'
                }
              />
            </div>
            <p className={muted}>
              Release: {date(v.published_at)} · Minimum: {v.minimum_version || 'Any'} · Scan: {human(v.scan_state)}
            </p>
            <p className="whitespace-pre-wrap text-sm">{v.changelog}</p>
            <Compatibility preview matrix={v.compatibility} version={v.version} />
            <p className="font-mono text-xs text-slate-500">SHA-256 {v.sha256}</p>
            {scope.can('release') && !v.withdrawn_at && (
              <button className={secondary} onClick={() => setCurrent(v)}>
                {v.published_at ? 'Withdraw' : v.scan_state === 'PENDING' ? 'Upload package' : 'Publish'}
              </button>
            )}
            {scope.can('release') && !!v.withdrawn_at && v.scan_state === 'CLEAN' && (
              <button
                className={secondary}
                disabled={restoreAction.busy}
                onClick={() => {
                  const reason = window.prompt('Explain why this unchanged release is safe to restore (recorded in the audit log):');
                  if (!reason || reason.trim().length < 3) return;
                  restoreAction.run(async () => {
                    await write(`/versions/${v.id}/restore`, { reason: reason.trim() });
                    page.first();
                  }, 'Release restored');
                }}
              >
                Restore unchanged release
              </button>
            )}
          </article>
        ))
      )}
      {page.pager}
      {current && (
        <Editor
          {...scope}
          stable={page.data?.stable}
          version={current === 'new' ? undefined : current}
          done={done}
          close={done}
        />
      )}
    </>
  );
}
