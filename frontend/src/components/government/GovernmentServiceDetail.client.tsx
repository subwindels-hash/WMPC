'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import CountryFlag from '@/components/ui/CountryFlag';
import {
  fetchGovService,
  formatGovAmount,
  formatGovStateCode,
  govAvailabilityLabel,
  GOVERNMENT_LEVEL_LABELS,
  type GovServiceDetail,
} from '@/lib/governmentServices';

const FIELD_TYPE_LABELS: Record<string, string> = {
  TEXT: 'Text',
  NUMBER: 'Number',
  EMAIL: 'Email',
  PHONE: 'Phone number',
  DATE: 'Date',
  SELECT: 'Choice',
  TEXTAREA: 'Long text',
};

function optionLabels(options: unknown): string[] {
  if (Array.isArray(options)) {
    return options
      .map((entry) => {
        if (typeof entry === 'string') return entry;
        if (entry && typeof entry === 'object' && 'label' in entry) return String((entry as { label: unknown }).label);
        if (entry && typeof entry === 'object' && 'value' in entry) return String((entry as { value: unknown }).value);
        return null;
      })
      .filter((entry): entry is string => entry !== null);
  }
  if (options && typeof options === 'object') {
    return Object.values(options as Record<string, unknown>).map((value) => String(value));
  }
  return [];
}

export default function GovernmentServiceDetailClient() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [service, setService] = useState<GovServiceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!Number.isInteger(id) || id < 1) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    fetchGovService(id)
      .then((detail) => {
        if (cancelled) return;
        setService(detail);
      })
      .catch(() => {
        if (cancelled) return;
        setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <p className="text-sm text-slate-500" role="status">
          Loading service details…
        </p>
      </div>
    );
  }

  if (notFound || !service) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center" role="alert">
          <h1 className="text-lg font-semibold text-slate-800">Service not found</h1>
          <p className="mt-2 text-sm text-slate-600">
            This government service could not be found. It may have been retired.
          </p>
          <Link href="/services/government" className="mt-4 inline-block text-sm font-bold text-emerald-800 underline">
            Browse government services
          </Link>
        </div>
      </div>
    );
  }

  const available = service.availability === 'AVAILABLE';

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Link href="/services/government" className="text-sm font-semibold text-emerald-800 underline">
        ← All government services
      </Link>

      <header className="mt-4">
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-800">
          <CountryFlag code="NG" className="h-3 w-5" />
          {GOVERNMENT_LEVEL_LABELS[service.agency.level]}
          {service.agency.stateCode ? ` · ${formatGovStateCode(service.agency.stateCode)}` : ''}
          {service.agency.lgaCode ? ` · ${formatGovStateCode(service.agency.lgaCode)}` : ''}
        </p>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{service.name}</h1>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              available ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
            }`}
          >
            {govAvailabilityLabel(service.availability)}
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-600">{service.agency.name}</p>
        {service.description ? (
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600">{service.description}</p>
        ) : null}
        {service.instructions ? (
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-700">{service.instructions}</p>
        ) : null}
      </header>

      {service.isDevFixture ? (
        <p className="mt-5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="note">
          <strong>Development preview.</strong> This record is a labelled development fixture used to build the
          directory — it is not a live government service and cannot be paid.
        </p>
      ) : null}

      {!available ? (
        <p className="mt-5 rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-700" role="note">
          This service is not currently available for payment. WMPC only enables payment once the agency and
          charge are confirmed with the collection provider — please check back later.
        </p>
      ) : null}

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Charge">
        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">Charge</h2>
        <p className="mt-1 text-lg font-bold text-slate-900">{formatGovAmount(service)}</p>
        {service.amount === null && !service.amountLabel ? (
          <p className="text-xs text-slate-500">
            The exact amount is assessed by {service.agency.name} and confirmed before any payment is taken.
          </p>
        ) : null}
      </section>

      <section className="mt-6" aria-label="Information required">
        <h2 className="text-base font-bold text-slate-900">Information required</h2>
        <p className="mt-1 text-sm text-slate-600">
          Details the agency asks for. Exact requirements are confirmed when payment opens.
        </p>
        {service.fields.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No additional information is required for this service.</p>
        ) : (
          <dl className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
            {service.fields.map((field) => {
              const options = optionLabels(field.options);
              return (
                <div key={field.id} className="px-4 py-3">
                  <dt className="text-sm font-semibold text-slate-800">
                    {field.label}{' '}
                    <span className="font-normal text-slate-400">
                      ({FIELD_TYPE_LABELS[field.type] ?? field.type}
                      {field.required ? ', required' : ', optional'})
                    </span>
                  </dt>
                  <dd className="mt-0.5 text-[13px] leading-relaxed text-slate-600">
                    {field.helpText ? <span className="block">{field.helpText}</span> : null}
                    {options.length > 0 ? <span className="block">Options: {options.join(', ')}</span> : null}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      </section>

    </div>
  );
}
