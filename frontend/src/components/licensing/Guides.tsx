'use client';
import { BrandPanel, type Brand } from './BrandPanel';
import { useState } from 'react';
import { date, Loading, muted, secondary, usePages } from './shared';

export const guideKinds = {
  INSTALLATION: 'Installation',
  CONFIGURATION: 'Configuration',
  VIDEO: 'Video tutorial',
  API: 'API reference',
  TROUBLESHOOTING: 'Troubleshooting',
};
export type Content = {
  kind: keyof typeof guideKinds;
  title: string;
  body: string;
  videoUrl?: string;
  captionsConfirmed?: boolean;
};
export type Guide = {
  canRevise?: boolean;
  id: number;
  revision: number;
  locale: string;
  audience: 'PUBLIC' | 'BUYER';
  state: 'PUBLISHED' | 'DRAFT' | 'RETIRED';
  publishedAt: string | null;
  fromVersion: string | null;
  beforeVersion: string | null;
  content: Content;
};
export function bounds(g: Pick<Guide, 'fromVersion' | 'beforeVersion'>) {
  return (
    [g.fromVersion && `From ${g.fromVersion}`, g.beforeVersion && `before ${g.beforeVersion}`]
      .filter(Boolean)
      .join(' · ') || 'All versions'
  );
}
export function Article({ content, locale }: { content: Content; locale: string }) {
  const video =
    content.kind === 'VIDEO' &&
    /^https:\/\/(?:(?:www\.)?youtube\.com\/watch\?v=[\w-]{11}|youtu\.be\/[\w-]{11}|vimeo\.com\/[1-9]\d{0,11})$/.test(
      content.videoUrl ?? '',
    );
  return (
    <div lang={locale} dir="auto" className="space-y-3 text-sm leading-6 text-slate-800 [overflow-wrap:anywhere]">
      {video && (
        <>
          <a
            href={content.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-orange-800 underline"
          >
            Watch video on {content.videoUrl?.includes('vimeo.com') ? 'Vimeo' : 'YouTube'} ↗
          </a>
          <h4 className="font-bold">Transcript</h4>
        </>
      )}
      {content.kind === 'API' ? (
        <pre className="whitespace-pre-wrap rounded-lg bg-slate-900 p-4 text-sm text-white">{content.body}</pre>
      ) : (
        <p className="whitespace-pre-wrap">{content.body}</p>
      )}
    </div>
  );
}
type Props = { productId: number; licenseId?: string; buyer?: boolean };
function List({
  productId,
  licenseId,
  buyer,
  edition,
  setEdition,
}: Props & { edition: string; setEdition: (value: string) => void }) {
  const path =
    `/licensing/${buyer ? 'me/' : ''}products/${productId}/guides` +
    (buyer ? `?edition=${edition}${licenseId ? '&licenseId=' + licenseId : ''}` : '');
  const page = usePages<Guide, { version: string | null; hasUpdate?: boolean; brand?: Brand | null }>(path);
  // Prefer exact locale, then language, without hiding other translations.
  const preferred = typeof navigator === 'undefined' ? '' : navigator.language.toLowerCase();
  const rank = ({ locale }: Guide) =>
    locale.toLowerCase() === preferred ? 0 : locale.split('-')[0] === preferred.split('-')[0] ? 1 : 2;
  return (
    <div className="space-y-3 [overflow-wrap:anywhere]">
      {buyer && licenseId && page.data?.brand && <BrandPanel brand={page.data.brand} />}
      {buyer && (
        <div className="flex flex-wrap gap-2">
          {Object.entries({
            purchase: licenseId ? 'Purchased version' : 'Current guides',
            ...(page.data?.hasUpdate || edition === 'latest' ? { latest: 'Latest stable' } : {}),
            original: 'At purchase',
          }).map(([id, title]) => (
            <button
              type="button"
              className={`${secondary} aria-pressed:border-orange-700 aria-pressed:text-orange-800`}
              key={id}
              aria-pressed={edition === id}
              onClick={() => setEdition(id)}
            >
              {title}
            </button>
          ))}
        </div>
      )}
      {!page.items ? (
        <Loading {...page} />
      ) : (
        <>
          <p className={muted}>
            {edition === 'original' ? 'Archived instructions at the time access was granted. ' : ''}
            {page.data?.version ? `For version ${page.data.version} and general use.` : 'General instructions.'}
          </p>
          {!page.items.length && <p className={muted}>No guides available for this edition.</p>}
          {[...page.items]
            .sort((a, b) => rank(a) - rank(b))
            .map((g) => (
              <details key={g.id} className="rounded-xl border bg-white p-4 text-left">
                <summary className="cursor-pointer text-sm font-semibold text-slate-900">
                  <span lang={g.locale}>{g.content.title}</span>
                  <span className="mt-1 block text-xs font-normal text-slate-600">
                    {guideKinds[g.content.kind]} · {g.locale} · {bounds(g)}
                  </span>
                </summary>
                <div className="mt-3 border-t pt-3">
                  <Article content={g.content} locale={g.locale} />
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  Revision {g.revision} · {date(g.publishedAt)}
                </p>
              </details>
            ))}
          {page.pager}
        </>
      )}
    </div>
  );
}
export default function Guides(props: Props) {
  const [edition, setEdition] = useState('purchase');
  const [open, setOpen] = useState(!!props.licenseId);
  return (
    <section className="my-3 space-y-3 text-left">
      {!props.licenseId && (
        <button type="button" className={secondary} aria-expanded={open} onClick={() => setOpen(!open)}>
          Product guides {open ? '−' : '+'}
        </button>
      )}
      {open && (
        <List
          {...props}
          key={`${props.productId}-${props.licenseId}-${edition}`}
          edition={edition}
          setEdition={setEdition}
        />
      )}
    </section>
  );
}
