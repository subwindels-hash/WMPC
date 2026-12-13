'use client';
import { useState } from 'react';
import { Preview, type Revision } from '@/components/licensing/BrandPanel';
import {
  field,
  label,
  Loading,
  muted,
  Notice,
  primary,
  secondary,
  useAction,
  usePages,
  write,
} from '@/components/licensing/shared';

async function logo(file: File) {
  if (!file.size) return undefined;
  if (file.size > 65536 || file.type !== 'image/png') throw new Error('Choose a PNG up to 64 KiB.');
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Cannot read this file.'));
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(file);
  });
}
export default function Branding({ productId }: { productId: number }) {
  const path = `/products/${productId}/branding`;
  const page = usePages<Revision, { host: string; live: Revision | null }>(path);
  const action = useAction();
  const [count, setCount] = useState(1);
  if (!page.data) return <Loading {...page} />;
  const { host, live, items } = page.data;
  const change = (row: Revision, operation: 'PUBLISH' | 'ROLLBACK' | 'RESET') =>
    action.run(
      async () => {
        await write(path, {
          action: operation,
          id: row.id,
          version: row.version,
          liveId: live?.id ?? null,
          liveVersion: live?.version ?? null,
        });
        page.first();
      },
      operation === 'RESET' ? 'Windels defaults restored' : 'Branding updated',
    );
  return (
    <section className="space-y-5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">Documentation branding</h3>
        <button className={secondary} onClick={page.first}>
          Refresh status
        </button>
      </div>
      <p className={muted}>
        Only the seller resources panel in My Licenses changes. Windels remains the issuer and handles payments,
        security and disputes.
      </p>
      {live ? (
        <div className="space-y-3">
          <strong>Live · Revision {live.revision}</strong>
          {live.content ? <Preview brand={live.content} /> : <p>Unavailable under the current host approval.</p>}
          <button className={secondary} disabled={action.busy} onClick={() => change(live, 'RESET')}>
            Restore Windels defaults
          </button>
        </div>
      ) : (
        <p>Windels defaults are active.</p>
      )}
      <form
        className="space-y-4 rounded-xl border p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const values = new FormData(form);
          void action.run(async () => {
            const image = await logo(values.get('logo') as File);
            if (!form.isConnected) return;
            const labels = Array.from({ length: count }, (_, i) => ({
              locale: values.get('locale' + i),
              docs: values.get('docs' + i),
              help: values.get('help' + i),
            }));
            await write(path, {
              action: 'SUBMIT',
              content: {
                name: values.get('name'),
                color: values.get('color'),
                logo: image,
                docsUrl: values.get('docsUrl'),
                helpUrl: values.get('helpUrl'),
                labels,
              },
            });
            form.reset();
            setCount(1);
            page.first();
          }, 'Revision submitted for independent review');
        }}
      >
        <h4 className="font-bold">New revision</h4>
        <p className={muted}>
          Submit to preview the processed logo and translations below. Nothing changes for buyers until staff approval
          and your publication.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            Seller display name
            <input className={field} required minLength={2} maxLength={48} name="name" />
          </label>
          <label className={label}>
            Panel color · minimum 4.5:1 with white
            <input className={field} name="color" defaultValue="#164E63" required pattern="#[A-Fa-f0-9]{6}" />
          </label>
          <label className={`${label} sm:col-span-2`}>
            Optional PNG logo · up to 512 × 512 px and 64 KiB
            <input className={field} name="logo" type="file" accept="image/png" />
          </label>
          {(['docs', 'help'] as const).map((k) => (
            <label key={k} className={label}>
              {k === 'docs' ? 'Documentation' : 'Help'} URL
              <input
                className={field}
                required
                name={`${k}Url`}
                type="url"
                placeholder={`https://${host}/${k}`}
                maxLength={256}
              />
            </label>
          ))}
        </div>
        <p className={muted}>Use direct HTTPS paths on {host}, without query strings or fragments.</p>
        {Array.from({ length: count }, (_, i) => (
          <fieldset key={i} className="grid gap-2 sm:grid-cols-3">
            <legend className="mb-2 font-semibold">{i ? `Translation ${i}` : 'Default labels'}</legend>
            <label className={label}>
              Language tag
              <input
                className={field}
                name={'locale' + i}
                defaultValue={i ? '' : 'en'}
                readOnly={!i}
                placeholder="yo-NG"
                required
              />
            </label>
            <label className={label}>
              Documentation label
              <input
                className={field}
                name={'docs' + i}
                defaultValue={i ? '' : 'Documentation'}
                required
                maxLength={48}
              />
            </label>
            <label className={label}>
              Help label
              <input
                className={field}
                name={'help' + i}
                defaultValue={i ? '' : 'Seller help'}
                required
                maxLength={48}
              />
            </label>
          </fieldset>
        ))}
        <div className="flex flex-wrap gap-2">
          {count < 6 && (
            <button className={secondary} type="button" onClick={() => setCount(count + 1)}>
              Add translation
            </button>
          )}
          {count > 1 && (
            <button type="button" className={secondary} onClick={() => setCount(count - 1)}>
              Remove last translation
            </button>
          )}
          <button disabled={action.busy} className={primary}>
            Submit for review
          </button>
        </div>
      </form>
      <Notice error={action.error} />
      <h4 className="font-bold">Revision history</h4>
      {items.map((r) => (
        <article key={r.id} className="rounded-xl border p-4 space-y-3">
          <h5 className="font-semibold">
            Revision {r.revision} · {r.state}
          </h5>
          {r.content ? <Preview brand={r.content} /> : <p>Not available under the current approval.</p>}
          {r.content && r.state === 'APPROVED' && (
            <button className={primary} disabled={action.busy} onClick={() => change(r, 'PUBLISH')}>
              Publish revision {r.revision}
            </button>
          )}
          {r.content && r.state === 'ARCHIVED' && (
            <button className={secondary} disabled={action.busy} onClick={() => change(r, 'ROLLBACK')}>
              Roll back to revision {r.revision}
            </button>
          )}
        </article>
      ))}
      {page.pager}
    </section>
  );
}
