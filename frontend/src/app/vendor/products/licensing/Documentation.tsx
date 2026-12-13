import { useState } from 'react';
import { Article, bounds, guideKinds, type Content, type Guide } from '@/components/licensing/Guides';
import {
  Badge,
  card,
  Empty,
  field,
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

function Editor({
  previous,
  close,
  path,
  done,
}: {
  previous?: Guide;
  close: () => void;
  path: string;
  done: () => void;
}) {
  const [kind, setKind] = useState<Content['kind']>(previous?.content.kind ?? 'INSTALLATION');
  const [preview, setPreview] = useState(false);
  const [title, setTitle] = useState(previous?.content.title ?? '');
  const [body, setBody] = useState(previous?.content.body ?? '');
  const [videoUrl, setVideo] = useState(previous?.content.videoUrl ?? '');
  const [locale, setLocale] = useState(previous?.locale ?? 'en');
  const action = useAction();
  const content: Content = { kind, title, body, ...(kind === 'VIDEO' ? { videoUrl, captionsConfirmed: true } : {}) };
  return (
    <Modal title={previous ? 'Revise guide' : 'New guide'} close={close} busy={action.busy}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          action.run(async () => {
            await write(path, {
              action: 'DRAFT',
              previousId: previous?.id,
              content,
              locale,
              audience: data.get('audience'),
              fromVersion: data.get('from') || undefined,
              beforeVersion: data.get('before') || undefined,
            });
            done();
          }, 'Draft saved');
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            Guide type
            <select className={field} value={kind} onChange={(e) => setKind(e.target.value as Content['kind'])}>
              {Object.entries(guideKinds).map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Visibility
            <select name="audience" className={field} defaultValue={previous?.audience ?? 'BUYER'}>
              <option value="BUYER">Buyers only</option>
              <option value="PUBLIC">Public product page</option>
            </select>
          </label>
          <label className={label}>
            Language tag
            <input
              required
              maxLength={35}
              className={field}
              value={locale}
              onChange={(e) => setLocale(e.target.value)}
              placeholder="en-NG"
            />
          </label>
          <span className={muted}>
            Create a separate guide for each translation. Leave both version bounds blank for all versions.
          </span>
          <label className={label}>
            From version (inclusive)
            <input name="from" className={field} placeholder="1.0.0" defaultValue={previous?.fromVersion ?? ''} />
          </label>
          <label className={label}>
            Before version (exclusive)
            <input name="before" className={field} placeholder="2.0.0" defaultValue={previous?.beforeVersion ?? ''} />
          </label>
        </div>
        <label className={label}>
          Guide title
          <input className={field} required value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />
        </label>
        {kind === 'VIDEO' && (
          <>
            <label className={label}>
              YouTube or Vimeo link
              <input
                className={field}
                type="url"
                required
                value={videoUrl}
                onChange={(e) => setVideo(e.target.value)}
                placeholder="https://vimeo.com/123456789"
              />
            </label>
            <p className={muted}>
              The video is hosted externally. Restrict access there if needed. Do not include private download links or
              credentials.
            </p>
            <label className={label}>
              <input type="checkbox" required /> I have checked that this video has captions.
            </label>
          </>
        )}
        <label className={label}>
          {kind === 'VIDEO' ? 'Video transcript' : 'Instructions'}
          <textarea
            required
            className={field}
            rows={8}
            maxLength={16000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Plain text only. Never include private keys, passwords or customer data."
          />
        </label>
        <button type="button" aria-expanded={preview} className={secondary} onClick={() => setPreview(!preview)}>
          {preview ? 'Hide preview' : 'Preview guide'}
        </button>
        {preview && (
          <div className="space-y-2 rounded-lg bg-slate-50 p-4">
            <h3 className="font-bold">{title}</h3>
            <Article content={content} locale={locale} />
          </div>
        )}
        <Notice error={action.error} />
        <div>
          <button className={primary} disabled={action.busy}>
            Save draft
          </button>
        </div>
      </form>
    </Modal>
  );
}
export default function Documentation({ product, can }: Scope) {
  const path = `/products/${product.productId}/guides`;
  const page = usePages<Guide>(path);
  const [editing, setEditing] = useState<Guide | 'new'>();
  const [change, setChange] = useState<{ guide: Guide; action: 'PUBLISH' | 'RETIRE' }>();
  const action = useAction();
  function done() {
    page.first();
    setEditing(undefined);
    setChange(undefined);
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Product guides</h2>
        {can('manage') && (
          <button className={primary} onClick={() => setEditing('new')}>
            New guide
          </button>
        )}
      </div>
      <p className={muted}>
        Drafts are private. Publishing a revision replaces the previous edition. Buyers retain access to the
        instructions available at purchase.
      </p>
      {!page.items ? (
        <Loading {...page} />
      ) : !page.items.length ? (
        <Empty
          title="No guides yet"
          text="Add installation steps, configuration, videos, API references or troubleshooting advice."
        />
      ) : (
        page.items.map((g) => (
          <article key={g.id} className={`${card} space-y-3 p-4`}>
            <div className="flex flex-wrap justify-between gap-2">
              <strong>{g.content.title}</strong>
              <Badge value={g.state} />
            </div>
            <p className={muted}>
              {guideKinds[g.content.kind]} · {g.locale} · {g.audience === 'PUBLIC' ? 'Public' : 'Buyers only'} ·
              Revision {g.revision} · {bounds(g)}
            </p>
            <details>
              <summary className="mb-2 cursor-pointer text-sm font-semibold text-orange-800">Preview</summary>
              <Article content={g.content} locale={g.locale} />
            </details>
            <div className="flex flex-wrap gap-2">
              {can('manage') && g.canRevise && (
                <button className={secondary} onClick={() => setEditing(g)}>
                  Revise
                </button>
              )}
              {can('publish') && g.state === 'DRAFT' && (
                <button className={primary} onClick={() => setChange({ guide: g, action: 'PUBLISH' })}>
                  Publish
                </button>
              )}
              {can('publish') && g.state !== 'RETIRED' && (
                <button className={secondary} onClick={() => setChange({ guide: g, action: 'RETIRE' })}>
                  Retire
                </button>
              )}
            </div>
          </article>
        ))
      )}
      {page.pager}
      {editing && (
        <Editor
          path={path}
          previous={editing === 'new' ? undefined : editing}
          close={() => setEditing(undefined)}
          done={done}
        />
      )}
      {change && (
        <Modal
          busy={action.busy}
          title={change.action === 'PUBLISH' ? 'Publish guide' : 'Retire guide'}
          close={() => setChange(undefined)}
        >
          <strong>{change.guide.content.title}</strong>
          <p>
            {change.action === 'RETIRE'
              ? 'Remove this edition from current guides. Historical purchase access is preserved.'
              : change.guide.audience === 'PUBLIC'
                ? 'Anyone visiting this product can read these instructions.'
                : 'Only eligible buyers can read this guide.'}
          </p>
          <Notice error={action.error} />
          <button
            className={primary}
            disabled={action.busy}
            onClick={() =>
              action.run(async () => {
                await write(path, { action: change.action, id: change.guide.id });
                done();
              }, 'Guide updated')
            }
          >
            Confirm {change.action === 'PUBLISH' ? 'publication' : 'retirement'}
          </button>
        </Modal>
      )}
    </div>
  );
}
