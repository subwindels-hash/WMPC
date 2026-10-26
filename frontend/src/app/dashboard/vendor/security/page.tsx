'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { SECURITY_DOCUMENT_TYPES, SECURITY_SERVICE_TYPES, securityServiceTypeName } from '@/lib/securityHire';

/**
 * Vendor → Private Security Hire.
 *
 * Verification first: a security company (or eligible individual, where the
 * country allows) submits licence/insurance details and evidence documents;
 * an administrator reviews them. Only APPROVED providers can attach security
 * details to listings, browse hire requests, quote and run assignments.
 */

interface Verification {
  id: number;
  status: string;
  provider_kind: string;
  legal_name: string | null;
  business_registration_number: string | null;
  country_code: string | null;
  operating_licence_number: string | null;
  licence_issuer: string | null;
  licence_expires_at: string | null;
  insurance_provider: string | null;
  insurance_policy_number: string | null;
  insurance_expires_at: string | null;
  requested_service_types: string[];
  approved_service_types: string[];
  coverage_states: string[];
  coverage_cities: string[];
  review_note: string | null;
  next_reverification_at: string | null;
  documents?: Array<{
    id: number; document_type: string; title: string; status: string;
    document_number: string | null; expires_at: string | null; review_note: string | null;
  }>;
}
interface MyListing { id: number; name: string; serviceCategory: string | null; status: string; url: string }
interface OpenRequest {
  id: number; title: string; serviceType: string; personnelCount: number; startsAt: string; endsAt: string;
  description: string | null; budgetAmount: number | null; budgetCurrency: string;
  location: { city: string | null; area: string | null; state: string | null };
  requiredQualifications: string[]; arrangement: string;
}
interface Assignment {
  id: number; title: string; status: string; agreedPrice: number; currency: string; orderStatus: string | null;
  orderUrl: string; startsAt: string; endsAt: string; personnelCount: number; serviceType: string;
  location: { city: string | null; exactAddress: string | null; exactAddressRestricted: boolean };
}

const inputCls = 'mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm';
const labelCls = 'text-xs font-semibold text-slate-700';
const splitList = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);
const errMsg = (e: unknown, f: string) => (e as { response?: { data?: { error?: { message?: string }; message?: string } } })?.response?.data?.error?.message ?? (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? f;

export default function VendorSecurityPage() {
  const [verification, setVerification] = useState<Verification | null>(null);
  const [listings, setListings] = useState<MyListing[]>([]);
  const [openRequests, setOpenRequests] = useState<OpenRequest[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [vRes, lRes, aRes] = await Promise.all([
        api.get('/private-security/verification/me').catch(() => null),
        api.get('/professional-services/my-listings').catch(() => null),
        api.get('/private-security/assignments/mine').catch(() => null),
      ]);
      const v = vRes?.data?.data ?? null;
      setVerification(v);
      setListings((lRes?.data?.data ?? []).filter((l: MyListing) => l.serviceCategory === 'private-security-hire'));
      setAssignments(aRes?.data?.data ?? []);
      if (v?.status === 'APPROVED') {
        const oRes = await api.get('/private-security/vendor/open-requests').catch(() => null);
        setOpenRequests(oRes?.data?.data ?? []);
      } else {
        setOpenRequests([]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load, revision]);

  async function act(key: string, fn: () => Promise<unknown>, success: string) {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
      toast.success(success);
      setRevision((v) => v + 1);
    } catch (error) {
      toast.error(errMsg(error, 'Action failed'));
    } finally {
      setBusy(null);
    }
  }

  function apply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const iso = (name: string) => {
      const raw = String(values.get(name) || '');
      return raw ? new Date(raw).toISOString() : null;
    };
    void act('apply', () => api.post('/private-security/verification/apply', {
      providerKind: String(values.get('providerKind') || 'COMPANY'),
      legalName: String(values.get('legalName') || '').trim(),
      businessRegistrationNumber: String(values.get('businessRegistrationNumber') || '').trim() || null,
      countryCode: String(values.get('countryCode') || '').trim().toUpperCase(),
      operatingLicenceNumber: String(values.get('operatingLicenceNumber') || '').trim() || null,
      licenceIssuer: String(values.get('licenceIssuer') || '').trim() || null,
      licenceExpiresAt: iso('licenceExpiresAt'),
      insuranceProvider: String(values.get('insuranceProvider') || '').trim() || null,
      insurancePolicyNumber: String(values.get('insurancePolicyNumber') || '').trim() || null,
      insuranceExpiresAt: iso('insuranceExpiresAt'),
      requestedServiceTypes: values.getAll('requestedServiceTypes').map(String),
      coverageStates: splitList(String(values.get('coverageStates') || '')),
      coverageCities: splitList(String(values.get('coverageCities') || '')),
    }), 'Application submitted — add your evidence documents below');
  }

  function addDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const iso = (name: string) => {
      const raw = String(values.get(name) || '');
      return raw ? new Date(raw).toISOString() : null;
    };
    void act('doc', async () => {
      await api.post('/private-security/verification/documents', {
        documentType: String(values.get('documentType') || ''),
        title: String(values.get('title') || '').trim(),
        documentUrl: String(values.get('documentUrl') || '').trim(),
        documentNumber: String(values.get('documentNumber') || '').trim() || null,
        issuer: String(values.get('issuer') || '').trim() || null,
        subjectName: String(values.get('subjectName') || '').trim() || null,
        expiresAt: iso('expiresAt'),
      });
      form.reset();
    }, 'Document added for review');
  }

  function attachDetail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const productId = Number(values.get('productId'));
    if (!productId) { toast.error('Choose one of your security listings'); return; }
    void act('detail', () => api.put(`/private-security/listings/${productId}/detail`, {
      serviceType: String(values.get('serviceType') || ''),
      countryCode: String(values.get('countryCode') || '').trim().toUpperCase(),
      armed: values.get('armed') === 'on',
      minPersonnel: Number(values.get('minPersonnel') || 1),
      maxPersonnel: values.get('maxPersonnel') ? Number(values.get('maxPersonnel')) : null,
      coverageStates: splitList(String(values.get('coverageStates') || '')),
      coverageCities: splitList(String(values.get('coverageCities') || '')),
      depositPercent: Number(values.get('depositPercent') || 0),
      cancellationPolicy: String(values.get('cancellationPolicy') || '').trim() || null,
      qualifications: splitList(String(values.get('qualifications') || '')),
    }), 'Security details saved — the listing can now be quoted through and booked');
  }

  function quote(event: React.FormEvent<HTMLFormElement>, requestId: number) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void act(`quote-${requestId}`, () => api.post(`/private-security/requests/${requestId}/quotes`, {
      productId: Number(values.get('productId')),
      totalPrice: Number(values.get('totalPrice')),
      depositAmount: values.get('depositAmount') ? Number(values.get('depositAmount')) : 0,
      personnelCount: Number(values.get('personnelCount') || 1),
      terms: String(values.get('terms') || '').trim() || undefined,
      cancellationPolicy: String(values.get('cancellationPolicy') || '').trim() || undefined,
      notes: String(values.get('notes') || '').trim() || undefined,
    }), 'Quote sent to the customer');
  }

  const approved = verification?.status === 'APPROVED';
  const v = verification;

  return (
    <ProtectedRoute allowedRoles={['VENDOR']}>
      <DashboardLayout>
        <div className="mx-auto max-w-5xl space-y-6 p-4">
          <header>
            <h1 className="text-xl font-extrabold text-slate-900">🛡️ Private Security Hire</h1>
            <p className="mt-1 text-sm text-neutral-600">
              Offer regulated security services on WMPC. Verification of your operating licence, insurance and
              personnel credentials is required before you can publish, quote or accept assignments — and it is
              re-checked whenever a licence or policy expires.
            </p>
          </header>

          {loading ? <p role="status" className="text-sm text-neutral-600">Loading…</p> : (
            <>
              <section className="rounded-xl border border-neutral-200 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Verification</h2>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${approved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{v?.status ?? 'NOT_APPLIED'}</span>
                </div>
                {v?.review_note && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">Reviewer note: {v.review_note}</p>}
                {approved && (
                  <p className="mt-2 text-xs text-slate-600">
                    Approved for: {v!.approved_service_types.map(securityServiceTypeName).join(' · ')}
                    {v!.next_reverification_at ? ` · re-verification due ${new Date(v!.next_reverification_at).toLocaleDateString()}` : ''}
                  </p>
                )}
                <form onSubmit={apply} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className={labelCls}>Provider kind
                    <select name="providerKind" defaultValue={v?.provider_kind ?? 'COMPANY'} className={inputCls}>
                      <option value="COMPANY">Security company</option>
                      <option value="INDIVIDUAL">Individual professional (where allowed)</option>
                    </select>
                  </label>
                  <label className={labelCls}>Legal name
                    <input name="legalName" required defaultValue={v?.legal_name ?? ''} className={inputCls} />
                  </label>
                  <label className={labelCls}>Business registration number
                    <input name="businessRegistrationNumber" defaultValue={v?.business_registration_number ?? ''} className={inputCls} />
                  </label>
                  <label className={labelCls}>Operating country (ISO code, e.g. NG)
                    <input name="countryCode" required maxLength={2} defaultValue={v?.country_code ?? ''} className={inputCls} />
                  </label>
                  <label className={labelCls}>Private security operating licence number
                    <input name="operatingLicenceNumber" defaultValue={v?.operating_licence_number ?? ''} className={inputCls} />
                  </label>
                  <label className={labelCls}>Licence issuer (regulator)
                    <input name="licenceIssuer" defaultValue={v?.licence_issuer ?? ''} className={inputCls} />
                  </label>
                  <label className={labelCls}>Licence expires
                    <input name="licenceExpiresAt" type="date" defaultValue={v?.licence_expires_at?.slice(0, 10) ?? ''} className={inputCls} />
                  </label>
                  <label className={labelCls}>Insurance provider
                    <input name="insuranceProvider" defaultValue={v?.insurance_provider ?? ''} className={inputCls} />
                  </label>
                  <label className={labelCls}>Insurance policy number
                    <input name="insurancePolicyNumber" defaultValue={v?.insurance_policy_number ?? ''} className={inputCls} />
                  </label>
                  <label className={labelCls}>Insurance expires
                    <input name="insuranceExpiresAt" type="date" defaultValue={v?.insurance_expires_at?.slice(0, 10) ?? ''} className={inputCls} />
                  </label>
                  <label className={labelCls}>Coverage states (comma-separated)
                    <input name="coverageStates" defaultValue={v?.coverage_states?.join(', ') ?? ''} className={inputCls} />
                  </label>
                  <label className={labelCls}>Coverage cities (comma-separated)
                    <input name="coverageCities" defaultValue={v?.coverage_cities?.join(', ') ?? ''} className={inputCls} />
                  </label>
                  <fieldset className="sm:col-span-2">
                    <legend className={labelCls}>Service types you are licensed to offer</legend>
                    <div className="mt-2 grid gap-1 sm:grid-cols-2">
                      {SECURITY_SERVICE_TYPES.map((t) => (
                        <label key={t.slug} className="flex items-center gap-2 text-xs text-slate-700">
                          <input type="checkbox" name="requestedServiceTypes" value={t.slug} defaultChecked={(v?.requested_service_types ?? []).includes(t.slug)} /> {t.name}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="sm:col-span-2">
                    <button type="submit" disabled={busy === 'apply'} className="rounded-md bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                      {busy === 'apply' ? 'Submitting…' : approved ? 'Resubmit application (pauses trading until re-approved)' : 'Submit application'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="rounded-xl border border-neutral-200 bg-white p-4">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Evidence documents ({v?.documents?.length ?? 0})</h2>
                <p className="mt-1 text-xs text-neutral-600">Upload each file through your store media/tools and paste its URL here. Documents are visible only to you and WMPC reviewers — never publicly.</p>
                <ul className="mt-3 divide-y divide-neutral-100 text-sm">
                  {(v?.documents ?? []).map((doc) => (
                    <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div>
                        <p className="font-semibold text-slate-800">{doc.title} <span className="text-xs font-medium text-slate-500">({doc.document_type.replace(/_/g, ' ')})</span></p>
                        <p className="text-xs text-slate-500">
                          {doc.document_number ? `No. ${doc.document_number} · ` : ''}{doc.expires_at ? `expires ${new Date(doc.expires_at).toLocaleDateString()} · ` : ''}{doc.status}
                          {doc.review_note ? ` · ${doc.review_note}` : ''}
                        </p>
                      </div>
                      <button type="button" onClick={() => act(`rmdoc-${doc.id}`, () => api.delete(`/private-security/verification/documents/${doc.id}`), 'Document removed')} className="rounded-md border border-neutral-300 px-2.5 py-1 text-xs font-semibold">Remove</button>
                    </li>
                  ))}
                </ul>
                <form onSubmit={addDocument} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className={labelCls}>Document type
                    <select name="documentType" required className={inputCls}>
                      {SECURITY_DOCUMENT_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                    </select>
                  </label>
                  <label className={labelCls}>Title
                    <input name="title" required className={inputCls} />
                  </label>
                  <label className={`${labelCls} sm:col-span-2`}>Document file URL
                    <input name="documentUrl" required placeholder="https://…" className={inputCls} />
                  </label>
                  <label className={labelCls}>Document / licence number
                    <input name="documentNumber" className={inputCls} />
                  </label>
                  <label className={labelCls}>Issuer
                    <input name="issuer" className={inputCls} />
                  </label>
                  <label className={labelCls}>Personnel name (for guard licences / IDs)
                    <input name="subjectName" className={inputCls} />
                  </label>
                  <label className={labelCls}>Expires
                    <input name="expiresAt" type="date" className={inputCls} />
                  </label>
                  <div className="sm:col-span-2">
                    <button type="submit" disabled={busy === 'doc'} className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-bold disabled:opacity-50">Add document</button>
                  </div>
                </form>
              </section>

              <section className="rounded-xl border border-neutral-200 bg-white p-4">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Security listings</h2>
                <p className="mt-1 text-xs text-neutral-600">
                  Create the listing itself under <Link href="/dashboard/vendor/services" className="font-bold text-primary-700 underline">Professional services</Link> with
                  category “Private Security Hire”, then attach its regulated details here. Listings without details cannot be booked or quoted through.
                </p>
                {listings.length ? (
                  <ul className="mt-3 divide-y divide-neutral-100 text-sm">
                    {listings.map((l) => (
                      <li key={l.id} className="flex items-center justify-between gap-2 py-2">
                        <Link href={l.url} className="font-semibold text-slate-800 hover:underline">{l.name}</Link>
                        <span className="text-xs text-slate-500">#{l.id} · {l.status}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-2 text-sm text-neutral-600">No Private Security Hire listings yet.</p>}
                <form onSubmit={attachDetail} className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className={labelCls}>Listing
                    <select name="productId" required className={inputCls}>
                      <option value="">Choose…</option>
                      {listings.map((l) => <option key={l.id} value={l.id}>{l.name} (#{l.id})</option>)}
                    </select>
                  </label>
                  <label className={labelCls}>Service type
                    <select name="serviceType" required className={inputCls}>
                      {SECURITY_SERVICE_TYPES.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
                    </select>
                  </label>
                  <label className={labelCls}>Country (ISO code)
                    <input name="countryCode" required maxLength={2} defaultValue={v?.country_code ?? ''} className={inputCls} />
                  </label>
                  <label className={labelCls}>Deposit terms (% of price, shown to customers)
                    <input name="depositPercent" type="number" min={0} max={100} defaultValue={0} className={inputCls} />
                  </label>
                  <label className={labelCls}>Min personnel
                    <input name="minPersonnel" type="number" min={1} defaultValue={1} className={inputCls} />
                  </label>
                  <label className={labelCls}>Max personnel (optional)
                    <input name="maxPersonnel" type="number" min={1} className={inputCls} />
                  </label>
                  <label className={labelCls}>Coverage states
                    <input name="coverageStates" className={inputCls} />
                  </label>
                  <label className={labelCls}>Coverage cities
                    <input name="coverageCities" className={inputCls} />
                  </label>
                  <label className={labelCls}>Qualifications (comma-separated)
                    <input name="qualifications" className={inputCls} />
                  </label>
                  <label className={`${labelCls} sm:col-span-2`}>Cancellation policy
                    <textarea name="cancellationPolicy" rows={2} className={inputCls} />
                  </label>
                  <label className="flex items-start gap-2 text-xs text-slate-700 sm:col-span-2">
                    <input type="checkbox" name="armed" className="mt-0.5" />
                    Armed service (only where the country policy allows it and your firearms authorisation has been approved)
                  </label>
                  <div className="sm:col-span-2">
                    <button type="submit" disabled={!approved || busy === 'detail'} className="rounded-md bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                      {approved ? 'Save security details' : 'Available after verification approval'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="rounded-xl border border-neutral-200 bg-white p-4">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Open hire requests ({openRequests.length})</h2>
                {!approved ? <p className="mt-2 text-sm text-neutral-600">Approved providers can browse and quote on customer requests here.</p>
                  : openRequests.length ? openRequests.map((r) => (
                    <article key={r.id} className="mt-3 rounded-lg border border-neutral-100 bg-slate-50 p-3">
                      <h3 className="text-sm font-bold text-slate-900">{r.title}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {securityServiceTypeName(r.serviceType)} · {r.personnelCount} personnel · {r.arrangement.replace(/_/g, ' ').toLowerCase()} · {new Date(r.startsAt).toLocaleString()} → {new Date(r.endsAt).toLocaleString()}
                      </p>
                      <p className="text-xs text-slate-500">📍 {r.location.city ?? ''}{r.location.area ? `, ${r.location.area}` : ''}{r.location.state ? `, ${r.location.state}` : ''} (exact address shared after booking)</p>
                      {r.description && <p className="mt-1 text-xs text-slate-600">{r.description}</p>}
                      {r.budgetAmount != null && <p className="mt-1 text-xs text-slate-600">Customer budget: {r.budgetCurrency} {r.budgetAmount.toLocaleString()}</p>}
                      <form onSubmit={(e) => quote(e, r.id)} className="mt-2 grid gap-2 sm:grid-cols-3">
                        <select name="productId" required className="rounded-md border border-neutral-300 p-2 text-sm" aria-label="Your security listing">
                          <option value="">Your listing…</option>
                          {listings.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                        </select>
                        <input name="totalPrice" type="number" min={1} step="0.01" required placeholder="Total price" className="rounded-md border border-neutral-300 p-2 text-sm" />
                        <input name="personnelCount" type="number" min={1} defaultValue={r.personnelCount} required aria-label="Personnel" className="rounded-md border border-neutral-300 p-2 text-sm" />
                        <input name="depositAmount" type="number" min={0} step="0.01" placeholder="Deposit terms (optional)" className="rounded-md border border-neutral-300 p-2 text-sm" />
                        <input name="terms" placeholder="Terms" className="rounded-md border border-neutral-300 p-2 text-sm" />
                        <input name="cancellationPolicy" placeholder="Cancellation policy" className="rounded-md border border-neutral-300 p-2 text-sm" />
                        <input name="notes" placeholder="Note to customer" className="rounded-md border border-neutral-300 p-2 text-sm sm:col-span-2" />
                        <button type="submit" disabled={busy === `quote-${r.id}`} className="rounded-md bg-primary-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">Send quote</button>
                      </form>
                    </article>
                  )) : <p className="mt-2 text-sm text-neutral-600">No open requests matching your approved services right now.</p>}
              </section>

              <section className="rounded-xl border border-neutral-200 bg-white p-4">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Assignments ({assignments.length})</h2>
                {assignments.length ? assignments.map((a) => (
                  <article key={a.id} className="mt-3 rounded-lg border border-neutral-100 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{a.title}</h3>
                        <p className="text-xs text-slate-500">{securityServiceTypeName(a.serviceType)} · {a.personnelCount} personnel · {new Date(a.startsAt).toLocaleString()} · {a.status} · order {a.orderStatus ?? '—'}</p>
                        {a.location.exactAddress
                          ? <p className="text-xs text-slate-600">📍 {a.location.exactAddress}</p>
                          : <p className="text-xs text-slate-500">📍 {a.location.city ?? ''} (exact address restricted)</p>}
                      </div>
                      <Link href={a.orderUrl} className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-semibold">Order</Link>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      {a.status === 'CONFIRMED' && (
                        <button type="button" disabled={busy === `start-${a.id}`} onClick={() => {
                          const raw = window.prompt('Assigned personnel (comma-separated: Name | licence number)') ?? '';
                          const personnel = raw.split(',').map((part) => {
                            const [name, licenceNumber] = part.split('|').map((s) => s.trim());
                            return { name, licenceNumber: licenceNumber || undefined };
                          }).filter((p) => p.name);
                          void act(`start-${a.id}`, () => api.post(`/private-security/assignments/${a.id}/start`, { assignedPersonnel: personnel }), 'Assignment started');
                        }} className="rounded-md bg-primary-700 px-3 py-1.5 font-bold text-white disabled:opacity-50">Start assignment</button>
                      )}
                      {a.status === 'IN_PROGRESS' && (
                        <button type="button" disabled={busy === `claim-${a.id}`} onClick={() => {
                          const note = window.prompt('Completion note for the customer (optional)') ?? undefined;
                          if (note !== undefined) void act(`claim-${a.id}`, () => api.post(`/private-security/assignments/${a.id}/claim-completion`, { note }), 'Completion claimed — the customer must confirm before payout');
                        }} className="rounded-md bg-emerald-600 px-3 py-1.5 font-bold text-white disabled:opacity-50">Claim completion</button>
                      )}
                      {a.status === 'COMPLETION_CLAIMED' && <span className="rounded-md bg-amber-50 px-2 py-1 font-semibold text-amber-800">Waiting for the customer to confirm completion — escrow stays held until then.</span>}
                      {['PENDING_PAYMENT', 'CONFIRMED'].includes(a.status) && (
                        <button type="button" disabled={busy === `vcancel-${a.id}`} onClick={() => {
                          const reason = window.prompt('Cancellation reason') ?? undefined;
                          if (reason !== undefined) void act(`vcancel-${a.id}`, () => api.post(`/private-security/assignments/${a.id}/cancel`, { reason }), 'Assignment cancelled (customer refunded from escrow where paid)');
                        }} className="rounded-md border border-red-300 px-3 py-1.5 font-semibold text-red-700">Cancel (cannot fulfil)</button>
                      )}
                    </div>
                  </article>
                )) : <p className="mt-2 text-sm text-neutral-600">No assignments yet.</p>}
              </section>
            </>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
