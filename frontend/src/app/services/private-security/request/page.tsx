'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import api, { getAccessToken } from '@/lib/api';
import Loading from '@/components/ui/Loading';
import toast from 'react-hot-toast';
import {
  SECURITY_ARRANGEMENTS,
  SECURITY_SERVICE_TYPES,
  type SecurityCatalogCountry,
} from '@/lib/securityHire';

/**
 * Post a security hire request. The exact address is optional here and, when
 * provided, is only ever shown to the provider whose quote is accepted.
 */

function toIsoLocal(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

function RequestForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [countries, setCountries] = useState<SecurityCatalogCountry[]>([]);
  const [country, setCountry] = useState(searchParams.get('country') ?? '');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const signedIn = Boolean(getAccessToken());
  const idempotencyKey = useRef('');

  useEffect(() => {
    api.get('/private-security/catalog')
      .then((res) => {
        const launched = (res.data?.data?.launchedCountries ?? []) as SecurityCatalogCountry[];
        setCountries(launched);
        if (!country && launched[0]) setCountry(launched[0].countryCode);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = useMemo(() => countries.find((c) => c.countryCode === country) ?? null, [countries, country]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const values = new FormData(event.currentTarget);
    const startsAt = toIsoLocal(String(values.get('startsAt') || ''));
    const endsAt = toIsoLocal(String(values.get('endsAt') || ''));
    if (!startsAt || !endsAt) { toast.error('Choose valid start and end times'); return; }
    if (!idempotencyKey.current) idempotencyKey.current = globalThis.crypto.randomUUID();
    setSubmitting(true);
    try {
      const vendorId = searchParams.get('vendorId');
      const productId = searchParams.get('productId');
      await api.post('/private-security/requests', {
        serviceType: String(values.get('serviceType') || ''),
        title: String(values.get('title') || '').trim(),
        description: String(values.get('description') || '').trim() || undefined,
        personnelCount: Number(values.get('personnelCount') || 1),
        arrangement: String(values.get('arrangement') || 'ONE_TIME'),
        startsAt,
        endsAt,
        countryCode: country,
        stateName: String(values.get('stateName') || '').trim() || undefined,
        cityName: String(values.get('cityName') || '').trim() || undefined,
        areaName: String(values.get('areaName') || '').trim() || undefined,
        serviceAddress: String(values.get('serviceAddress') || '').trim() || undefined,
        budgetAmount: values.get('budgetAmount') ? Number(values.get('budgetAmount')) : undefined,
        budgetCurrency: String(values.get('budgetCurrency') || 'NGN'),
        requiredQualifications: String(values.get('requiredQualifications') || '').split(',').map((s) => s.trim()).filter(Boolean),
        armedRequested: values.get('armedRequested') === 'on',
        ...(vendorId ? { targetVendorId: Number(vendorId) } : {}),
        ...(productId ? { targetProductId: Number(productId) } : {}),
      }, { headers: { 'Idempotency-Key': idempotencyKey.current } });
      toast.success('Request posted. Verified providers can now send quotations.');
      router.push('/services/private-security/my');
    } catch (error: unknown) {
      const message = (error as { response?: { data?: { error?: { message?: string }; message?: string } } })?.response?.data?.error?.message
        ?? (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(message || 'The request could not be posted');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="flex justify-center py-12"><Loading text="Loading…" /></div>;

  if (!signedIn) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        <h1 className="text-xl font-extrabold text-slate-900">Request security personnel</h1>
        <p className="mt-2">Sign in to post a request and receive quotations from verified providers.</p>
        <Link href={`/login?next=${encodeURIComponent('/services/private-security/request')}`} className="mt-4 inline-flex rounded-lg bg-primary-700 px-4 py-2 font-bold text-white">Sign in</Link>
      </div>
    );
  }

  if (!countries.length) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        <h1 className="text-xl font-extrabold text-slate-900">Request security personnel</h1>
        <p className="mt-2">Private Security Hire has not been launched in any country yet, so requests cannot be opened. This regulated category is enabled country-by-country once provider licensing checks are in place.</p>
        <Link href="/services/private-security" className="mt-4 inline-flex font-bold text-primary-700 underline">Back to Private Security Hire</Link>
      </div>
    );
  }

  const inputCls = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
  const labelCls = 'block text-sm font-semibold text-slate-700';

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div>
        <h1 className="text-2xl font-black text-slate-900">Request security personnel</h1>
        <p className="mt-1 text-sm text-slate-600">Only WMPC-verified, licensed providers can quote. Your exact address is shared only with the provider you book.</p>
        {searchParams.get('vendorId') && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">This request will be sent to the provider you selected.</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelCls}>Country
          <select value={country} onChange={(e) => setCountry(e.target.value)} required className={`${inputCls} mt-1`}>
            {countries.map((c) => <option key={c.countryCode} value={c.countryCode}>{c.countryCode}</option>)}
          </select>
        </label>
        <label className={labelCls}>Service type
          <select name="serviceType" required defaultValue={searchParams.get('serviceType') ?? 'event-security'} className={`${inputCls} mt-1`}>
            {SECURITY_SERVICE_TYPES
              .filter((t) => !selected || selected.enabledServiceTypes.includes(t.slug))
              .map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
          </select>
        </label>
        <label className={`${labelCls} sm:col-span-2`}>Assignment title
          <input name="title" required minLength={3} maxLength={200} placeholder="e.g. Wedding reception security — 4 guards" className={`${inputCls} mt-1`} />
        </label>
        <label className={`${labelCls} sm:col-span-2`}>Describe the assignment
          <textarea name="description" rows={4} maxLength={8000} className={`${inputCls} mt-1`} placeholder="Venue type, expected guests, duties, dress code, reporting time…" />        </label>
        <label className={labelCls}>Personnel required
          <input name="personnelCount" type="number" min={1} defaultValue={1} required className={`${inputCls} mt-1`} />
        </label>
        <label className={labelCls}>Arrangement
          <select name="arrangement" defaultValue="ONE_TIME" className={`${inputCls} mt-1`}>
            {SECURITY_ARRANGEMENTS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </label>
        <label className={labelCls}>Starts
          <input name="startsAt" type="datetime-local" required className={`${inputCls} mt-1`} />
        </label>
        <label className={labelCls}>Ends
          <input name="endsAt" type="datetime-local" required className={`${inputCls} mt-1`} />
        </label>
        <label className={labelCls}>State / region
          <input name="stateName" maxLength={100} className={`${inputCls} mt-1`} />
        </label>
        <label className={labelCls}>City
          <input name="cityName" maxLength={100} className={`${inputCls} mt-1`} />
        </label>
        <label className={labelCls}>Area (shown to quoting providers)
          <input name="areaName" maxLength={150} placeholder="e.g. Lekki Phase 1" className={`${inputCls} mt-1`} />
        </label>
        <label className={labelCls}>Exact address (only your booked provider sees this)
          <input name="serviceAddress" maxLength={500} className={`${inputCls} mt-1`} />
        </label>
        <label className={labelCls}>Budget (optional)
          <input name="budgetAmount" type="number" min={1} step="0.01" className={`${inputCls} mt-1`} />
        </label>
        <label className={labelCls}>Budget currency
          <input name="budgetCurrency" defaultValue="NGN" maxLength={3} className={`${inputCls} mt-1`} />
        </label>
        <label className={`${labelCls} sm:col-span-2`}>Required qualifications (comma-separated)
          <input name="requiredQualifications" placeholder="e.g. First-aid certified, crowd control training" className={`${inputCls} mt-1`} />
        </label>
      </div>

      {selected?.armedServicesEnabled ? (
        <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <input type="checkbox" name="armedRequested" className="mt-1" />
          <span>Armed personnel requested. Only providers with an approved firearms authorisation in this country can quote, and WMPC may ask for the lawful basis of the request.</span>
        </label>
      ) : (
        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">Armed security services are not offered through WMPC in this country. All assignments are unarmed unless the country policy explicitly enables otherwise.</p>
      )}

      <button type="submit" disabled={submitting} className="inline-flex min-h-11 items-center rounded-lg bg-primary-700 px-5 py-2 text-sm font-bold text-white disabled:opacity-50">
        {submitting ? 'Posting…' : 'Post request for quotations'}
      </button>
    </form>
  );
}

export default function PrivateSecurityRequestPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Suspense fallback={<div className="flex justify-center py-12"><Loading text="Loading…" /></div>}>
        <RequestForm />
      </Suspense>
    </main>
  );
}
