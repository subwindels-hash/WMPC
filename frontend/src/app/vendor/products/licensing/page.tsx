'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Reports from '@/components/licensing/Reports';
import Branding from './Branding';
import Webhooks from './Webhooks';
import Plans from './Plans';
import Licenses from './Licenses';
import Releases from './Releases';
import Documentation from './Documentation';
import Tickets from '@/components/licensing/Tickets';
import {
  card,
  Empty,
  field,
  Loading,
  muted,
  primary,
  secondary,
  useData,
  type Product,
} from '@/components/licensing/shared';

const sections = ['License plans', 'Issued licenses', 'Support tickets', 'Releases', 'Analytics', 'Documentation', 'Webhooks', 'Branding'];
const stats = ['Published plans', 'Licenses issued', 'Open installations', 'Open tickets'];
const paths = [
  'M4 4h16v16H4zM8 9h8M8 14h5',
  'M10 14a6 6 0 1 1 2 2l-3 3H6v3H2v-5zM16 8h.1',
  'M3 4h18v13H3zM8 21h8M12 17v4',
  'M3 12a9 9 0 0 1 18 0v6h-4v-7h4M3 11h4v7H3zM17 18q0 4-6 3',
];
type Workspace = {
  permissions: string[];
  selected: Product | null;
  items: Product[];
  nextBefore: number | null;
  counts: { plans: number; issued: number; installations: number; tickets: number } | null;
};
const route = '/vendor/products/licensing';
function Dashboard() {
  const params = useSearchParams();
  const [tab, setTab] = useState(0);
  const productId = params?.get('productId');
  const query = params?.get('q') || '';
  const before = params?.get('before');
  const filters = new URLSearchParams();
  if (productId) filters.set('productId', productId);
  if (query) filters.set('q', query);
  if (before) filters.set('before', before);
  const page = useData<Workspace>(`/products?${filters}`);
  const info = page.data,
    product = info?.selected;
  const can = (action: string) => !!info?.permissions.includes(action);
  const scope = product && { product, can, refresh: page.reload };
  const counters = info?.counts;
  return (
    <div className="bg-[#f6f7fa] text-slate-900 [overflow-wrap:anywhere]">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-8 sm:py-10">
        <nav className="flex items-center gap-3 text-sm font-semibold text-slate-500">
          <Link href="/vendor/products" className="hover:text-orange-700">
            Products
          </Link>
          <span aria-hidden>›</span>
          <Link href={route} className="text-[#b33b00]">
            Licensing
          </Link>
        </nav>
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="mb-2 text-3xl font-bold tracking-tight">Product licensing</h1>
            <p className={muted}>Manage terms, installations, technical support and software releases.</p>
          </div>
          {product && (
            <Link className={secondary} href={`/vendor/products/${product.productId}/edit`}>
              Edit product ↗
            </Link>
          )}
        </header>
        {!info ? (
          <>
            <Loading {...page} />
            {page.error && (
              <p className={muted}>
                Check that you have seller licensing access and the product has a saved digital file.{' '}
                <Link href={route} className="underline">
                  Show all products
                </Link>
              </p>
            )}
          </>
        ) : (
          <>
            <section className={`${card} flex flex-wrap items-center gap-4 p-4`}>
              {product && (
                <div className="min-w-0 flex-1 basis-52">
                  <div className="mb-1 text-xs font-semibold uppercase tracking-widest text-slate-500">
                    Digital product
                  </div>
                  <h2 className="text-lg font-bold">{product.name}</h2>
                  <p className={muted}>
                    {product.currency} {product.price} · Managed sales {product.managed ? 'enabled' : 'off'}
                  </p>
                </div>
              )}
              <details key={filters.toString()} open={!!query || !!before} className="min-w-0 max-w-full">
                <summary className={`${secondary} cursor-pointer`}>Find product ⌄</summary>
                <form action={route} className="my-3 flex items-end gap-2">
                  <input
                    className={field}
                    name="q"
                    defaultValue={query}
                    aria-label="Digital product name"
                    maxLength={100}
                  />
                  <button className={secondary}>Search</button>
                </form>
                {info.items.map((item) => (
                  <Link
                    key={item.productId}
                    href={`${route}?productId=${item.productId}`}
                    className="block max-w-sm border-t py-2 text-sm hover:text-orange-700"
                  >
                    {item.name}
                  </Link>
                ))}
                {info.nextBefore && (
                  <Link
                    className={secondary}
                    href={`${route}?q=${encodeURIComponent(query)}&before=${info.nextBefore}`}
                  >
                    Next products
                  </Link>
                )}
              </details>
              {(query || before) && (
                <Link className={secondary} href={route}>
                  Clear filter
                </Link>
              )}
            </section>
            {!scope || !counters ? (
              <section className={card}>
                <Empty
                  title={query || before ? 'No matching products' : 'No digital products yet'}
                  text="Licensing is available for saved digital products with a file. Add one from your product editor."
                >
                  <Link href="/vendor/products/new" className={primary}>
                    Add product
                  </Link>
                </Empty>
              </section>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {[counters.plans, counters.issued, counters.installations, counters.tickets].map((v, i) => (
                    <div key={i} className={`${card} flex items-center justify-between gap-1 p-4`}>
                      <div>
                        <p className="text-xs font-semibold text-slate-600 sm:text-sm">{stats[i]}</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums">
                          {i === 3 && !can('support') ? '—' : v.toLocaleString()}
                        </p>
                      </div>
                      <span
                        className={`hidden rounded-xl p-3 sm:block ${['bg-orange-50 text-orange-700', 'bg-indigo-50 text-indigo-700', 'bg-teal-50 text-teal-700', 'bg-sky-50 text-sky-700'][i]}`}
                      >
                        <svg
                          width="22"
                          height="22"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          viewBox="0 0 24 24"
                        >
                          <path d={paths[i]} />
                        </svg>
                      </span>
                    </div>
                  ))}
                </div>
                <section className={card} key={scope.product.productId}>
                  <nav aria-label="Licensing sections" className="flex gap-5 overflow-auto border-b px-5 sm:gap-8">
                    {sections.map((name, i) =>
                      (i === 4 && !can('report')) || (i === 7 && !(can('publish') && scope.product.branding)) || (i === 6 && !(can('publish') && scope.product.webhooks)) ? null : (
                        <button
                          key={name}
                          aria-pressed={tab === i}
                          onClick={() => setTab(i)}
                          className={`shrink-0 border-b-2 py-4 text-sm font-semibold ${i === tab ? 'border-[#c54300] text-[#b33b00]' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
                        >
                          {name}
                        </button>
                      ),
                    )}
                  </nav>
                  <div className="space-y-4 p-4 sm:p-6">
                    {tab === 0 ? (
                      <Plans {...scope} />
                    ) : tab === 1 ? (
                      <Licenses {...scope} />
                    ) : tab === 2 ? (
                      can('support') ? (
                        <Tickets {...scope} />
                      ) : (
                        <p>Technical support permission required.</p>
                      )
                    ) : tab === 7 && can('publish') && scope.product.branding ? (
                      <Branding key={scope.product.productId} productId={scope.product.productId} />
                    ) : tab === 6 && can('publish') && scope.product.webhooks ? (
                      <Webhooks productId={scope.product.productId} />
                    ) : tab === 5 ? (
                      <Documentation {...scope} />
                    ) : tab === 4 && can('report') ? (
                      <Reports productId={scope.product.productId} />
                    ) : (
                      <Releases {...scope} />
                    )}
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
export default function Licensing() {
  return (
    <Suspense fallback={<p>Loading licensing…</p>}>
      <Dashboard />
    </Suspense>
  );
}
