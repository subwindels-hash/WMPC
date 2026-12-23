'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import CountryFlag from '@/components/ui/CountryFlag';
import {
  fetchGovCategories,
  fetchGovServices,
  formatGovAmount,
  formatGovStateCode,
  govAvailabilityLabel,
  govProviderNotice,
  GOVERNMENT_LEVEL_LABELS,
  type GovCategories,
  type GovServiceListItem,
  type GovServiceListPage,
  type GovernmentLevel,
} from '@/lib/governmentServices';

const LEVELS: GovernmentLevel[] = ['FEDERAL', 'STATE', 'FCT', 'LOCAL'];
const PAGE_SIZE = 24;

function ServiceCard({ service }: { service: GovServiceListItem }) {
  const available = service.availability === 'AVAILABLE';
  return (
    <li className="flex">
      <Link
        href={`/services/government/${service.id}`}
        className="flex w-full flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-emerald-300 hover:shadow"
        aria-label={`${service.name} — ${govAvailabilityLabel(service.availability)}`}
      >
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold leading-snug text-slate-900">{service.name}</h3>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
              available ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {govAvailabilityLabel(service.availability)}
          </span>
        </div>
        {service.description ? (
          <p className="line-clamp-3 text-[13px] leading-relaxed text-slate-600">{service.description}</p>
        ) : null}
        <p className="text-[13px] text-slate-700">
          <span className="font-semibold text-slate-900">{formatGovAmount(service)}</span>
          {service.amount === null && !service.amountLabel ? (
            <span className="text-slate-500"> — confirmed by the agency before payment</span>
          ) : null}
        </p>
        <p className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          <span>{service.agency.name}</span>
          <span aria-hidden="true">·</span>
          <span>{GOVERNMENT_LEVEL_LABELS[service.agency.level]}</span>
          {service.agency.stateCode ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{formatGovStateCode(service.agency.stateCode)}</span>
            </>
          ) : null}
          {service.isDevFixture ? (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-900">
              Development preview
            </span>
          ) : null}
        </p>
      </Link>
    </li>
  );
}

export default function GovernmentDirectoryClient() {
  const [categories, setCategories] = useState<GovCategories | null>(null);
  const [result, setResult] = useState<GovServiceListPage | null>(null);
  const [level, setLevel] = useState<GovernmentLevel | null>(null);
  const [stateCode, setStateCode] = useState<string>('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(async (nextPage: number) => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const [cats, services] = await Promise.all([
        fetchGovCategories(),
        fetchGovServices({
          level: level ?? undefined,
          state: stateCode || undefined,
          q: query.trim() || undefined,
          page: nextPage,
          limit: PAGE_SIZE,
        }),
      ]);
      if (requestId.current !== id) return;
      setCategories(cats);
      setResult(services);
    } catch {
      if (requestId.current !== id) return;
      setError('We could not load government services right now. Please try again.');
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, [level, stateCode, query]);

  useEffect(() => {
    void load(page);
  }, [load, page]);

  const applyFilter = (mutate: () => void) => {
    mutate();
    setPage(1);
  };

  const total = result?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const levelSummary = new Map((categories?.levels ?? []).map((entry) => [entry.level, entry]));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-6">
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-800">
          <CountryFlag code="NG" className="h-3 w-5" />
          Other Services · Government Services &amp; Payments
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Government services &amp; payments
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
          Pay for federal, state, FCT and local government services from one place. WMPC shows only services
          confirmed with the collection provider — anything not yet connected is clearly marked unavailable,
          and no charge is ever shown as paid until the provider has confirmed it.
        </p>
        {categories ? (
          <p className="mt-3 inline-flex rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700" role="status">
            {govProviderNotice(categories.provider)}
          </p>
        ) : null}
        <p className="mt-3 text-sm">
          <Link href="/services/government/payments" className="font-semibold text-emerald-800 underline">
            My government payments &amp; receipts
          </Link>
        </p>
      </header>

      <div className="mb-6 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by level of government">
          <button
            type="button"
            onClick={() => applyFilter(() => setLevel(null))}
            aria-pressed={level === null}
            className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${
              level === null ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All levels
          </button>
          {LEVELS.map((entry) => {
            const summary = levelSummary.get(entry);
            return (
              <button
                key={entry}
                type="button"
                onClick={() => applyFilter(() => setLevel(entry))}
                aria-pressed={level === entry}
                className={`rounded-full px-3 py-1.5 text-[13px] font-semibold ${
                  level === entry ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {GOVERNMENT_LEVEL_LABELS[entry]}
                {summary ? ` · ${summary.availableServices}/${summary.services} available` : ''}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
            State
            <select
              value={stateCode}
              onChange={(event) => applyFilter(() => setStateCode(event.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"
            >
              <option value="">All states</option>
              {(categories?.states ?? []).map((state) => (
                <option key={state.code} value={state.code}>
                  {formatGovStateCode(state.code)} ({state.agencies} {state.agencies === 1 ? 'agency' : 'agencies'})
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-xs font-semibold text-slate-600">
            Search services or agencies
            <input
              type="search"
              value={query}
              onChange={(event) => applyFilter(() => setQuery(event.target.value))}
              placeholder="e.g. passport, tax, licence"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-800"
            />
          </label>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void load(page)}
            className="mt-2 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800"
          >
            Try again
          </button>
        </div>
      ) : loading && !result ? (
        <p className="py-10 text-center text-sm text-slate-500" role="status">
          Loading government services…
        </p>
      ) : total === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
          <h2 className="text-base font-semibold text-slate-800">No payable government services yet</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
            WMPC lists a government service only after its agency is confirmed with the collection provider.
            Nothing is available to pay right now — please check back later, or clear the filters above.
          </p>
        </div>
      ) : (
        <>
          <p className="mb-3 text-sm text-slate-600" role="status" aria-live="polite">
            {loading ? 'Updating…' : `${total} ${total === 1 ? 'service' : 'services'} found`}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy={loading}>
            {(result?.items ?? []).map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </ul>
          {pageCount > 1 ? (
            <nav className="mt-6 flex items-center justify-center gap-3" aria-label="Service list pages">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-sm text-slate-600">
                Page {page} of {pageCount}
              </span>
              <button
                type="button"
                disabled={page >= pageCount || loading}
                onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 disabled:opacity-40"
              >
                Next
              </button>
            </nav>
          ) : null}
        </>
      )}
    </div>
  );
}
