'use client';
import Link from 'next/link';
import Image from 'next/image';

export type Brand = {
  name: string;
  color: string;
  logo?: string;
  docsUrl: string;
  helpUrl: string;
  labels: { locale: string; docs: string; help: string }[];
};
export type Revision = {
  id: number;
  productId: number;
  sellerId: number;
  version: number;
  revision: number;
  state: 'PENDING' | 'APPROVED' | 'REJECTED' | 'LIVE' | 'ARCHIVED';
  content: Brand | null;
};

export function BrandPanel({ brand, locale, preview = false }: { brand: Brand; locale?: string; preview?: boolean }) {
  const preferred = (locale ?? (typeof navigator === 'undefined' ? 'en' : navigator.language)).toLowerCase();
  const find = (tag: string) => brand.labels.find((r) => r.locale.toLowerCase() === tag);
  const labels = find(preferred) ?? find(preferred.split('-')[0]) ?? find('en');
  const url = /^https:\/\/[a-z0-9.-]+\/[a-zA-Z0-9_/-]*$/;
  if (!labels || !/^#[0-9a-f]{6}$/i.test(brand.color) || !url.test(brand.docsUrl) || !url.test(brand.helpUrl))
    return null;
  return (
    <aside
      aria-label="Seller resources"
      className="rounded-xl border bg-white text-sm text-slate-900 [overflow-wrap:anywhere]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <strong>License issued by Windels</strong>
        <Link className="font-semibold text-orange-800 underline" href="/help">
          Windels support
        </Link>
      </div>
      <div className="space-y-3 rounded-b-xl p-4 text-white" style={{ backgroundColor: brand.color }}>
        <div className="flex items-center gap-3">
          {brand.logo && /^iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(brand.logo) && (
            <Image
              unoptimized
              src={`data:image/png;base64,${brand.logo}`}
              width={48}
              height={48}
              className="rounded-lg bg-white object-contain"
              alt=""
            />
          )}
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide">Seller resources</div>
            <strong className="text-lg" dir="auto">
              {brand.name}
            </strong>
          </div>
        </div>
        <div lang={labels.locale} className="flex flex-wrap gap-x-6 gap-y-2 font-semibold">
          {(['docs', 'help'] as const).map((k) =>
            preview ? (
              <span key={k} className="underline">
                {labels[k]} ↗
              </span>
            ) : (
              <a
                key={k}
                href={brand[`${k}Url`]}
                target="_blank"
                rel="noopener noreferrer"
                referrerPolicy="no-referrer"
                className="underline underline-offset-4"
                dir="auto"
              >
                {labels[k]} ↗
              </a>
            ),
          )}
        </div>
        <p className="text-xs">External resources · {new URL(brand.docsUrl).hostname}</p>
      </div>
    </aside>
  );
}
export function Preview({ brand }: { brand: Brand }) {
  return (
    <div className="space-y-2 text-sm [overflow-wrap:anywhere]">
      <BrandPanel brand={brand} preview />
      <p>Documentation: {brand.docsUrl}</p>
      <p>Help: {brand.helpUrl}</p>
      {brand.labels.map((l) => (
        <p key={l.locale}>
          <strong>{l.locale}</strong> ·{' '}
          <span lang={l.locale}>
            {l.docs} / {l.help}
          </span>
        </p>
      ))}
    </div>
  );
}
