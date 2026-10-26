'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { SECURITY_DOCUMENT_TYPES, SECURITY_SERVICE_TYPES, securityServiceTypeName } from '@/lib/securityHire';

/**
 * Admin → Private Security Hire governance.
 *
 * Country launch policies (nothing trades anywhere until a policy is
 * enabled), provider verification + document review, expiry sweep, safety
 * reports and assignment/dispute oversight. Every action is audited
 * server-side.
 */

interface Policy {
  id: number; country_code: string; is_enabled: boolean; regulator_name: string | null; regulatory_note: string | null;
  enabled_service_types: string[]; prohibited_service_types: string[]; allow_individual_providers: boolean;
  armed_services_enabled: boolean; require_business_registration: boolean; require_operating_licence: boolean;
  require_insurance: boolean; require_guard_licences: boolean; required_document_types: string[];
  reverification_interval_days: number; cancellation_free_hours: number; max_personnel_per_request: number;
  verification_limitations: string | null;
}
interface VerificationRow {
  id: number; vendor_id: number; status: string; provider_kind: string; legal_name: string | null;
  country_code: string | null; operating_licence_number: string | null; licence_issuer: string | null;
  licence_expires_at: string | null; insurance_provider: string | null; insurance_expires_at: string | null;
  requested_service_types: string[]; approved_service_types: string[]; submitted_at: string | null;
  documents: Array<{ id: number; document_type: string; title: string; document_url: string; document_number: string | null; subject_name: string | null; status: string; expires_at: string | null }>;
}
interface ReportRow { id: number; vendor_id: number; category: string; description: string; status: string; created_at: string; assignment_id: number | null }
interface AssignmentRow { id: number; orderId: number; orderNumber: string | null; orderStatus: string | null; status: string; serviceType: string; agreedPrice: number; currency: string; dispute: { id: number; status: string } | null }

const inputCls = 'mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm';
const labelCls = 'text-xs font-semibold text-slate-700';
const errMsg = (e: unknown, f: string) => (e as { response?: { data?: { error?: { message?: string }; message?: string } } })?.response?.data?.error?.message ?? (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? f;

export default function AdminPrivateSecurityPage() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [verifications, setVerifications] = useState<VerificationRow[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [analytics, setAnalytics] = useState<Record<string, Record<string, number>> | null>(null);
  const [editingPolicy, setEditingPolicy] = useState<Policy | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, v, r, a, an] = await Promise.all([
        api.get('/private-security/admin/policies').catch(() => null),
        api.get('/private-security/admin/verifications').catch(() => null),
        api.get('/private-security/admin/reports').catch(() => null),
        api.get('/private-security/admin/assignments').catch(() => null),
        api.get('/private-security/admin/analytics').catch(() => null),
      ]);
      setPolicies(p?.data?.data ?? []);
      setVerifications(v?.data?.data ?? []);
      setReports(r?.data?.data ?? []);
      setAssignments(a?.data?.data ?? []);
      setAnalytics(an?.data?.data ?? null);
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

  function savePolicy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void act('policy', () => api.put('/private-security/admin/policies', {
      countryCode: String(values.get('countryCode') || '').trim().toUpperCase(),
      isEnabled: values.get('isEnabled') === 'on',
      regulatorName: String(values.get('regulatorName') || '').trim() || null,
      regulatoryNote: String(values.get('regulatoryNote') || '').trim() || null,
      enabledServiceTypes: values.getAll('enabledServiceTypes').map(String),
      allowIndividualProviders: values.get('allowIndividualProviders') === 'on',
      armedServicesEnabled: values.get('armedServicesEnabled') === 'on',
      requireBusinessRegistration: values.get('requireBusinessRegistration') === 'on',
      requireOperatingLicence: values.get('requireOperatingLicence') === 'on',
      requireInsurance: values.get('requireInsurance') === 'on',
      requireGuardLicences: values.get('requireGuardLicences') === 'on',
      requiredDocumentTypes: values.getAll('requiredDocumentTypes').map(String),
      reverificationIntervalDays: Number(values.get('reverificationIntervalDays') || 365),
      cancellationFreeHours: Number(values.get('cancellationFreeHours') || 48),
      maxPersonnelPerRequest: Number(values.get('maxPersonnelPerRequest') || 200),
      verificationLimitations: String(values.get('verificationLimitations') || '').trim() || null,
    }), 'Country policy saved');
  }

  function reviewVerification(vendorId: number, decision: string) {
    const note = window.prompt(`Note for ${decision} (recorded in the audit log):`) ?? undefined;
    if (note === undefined) return;
    const body: Record<string, unknown> = { decision, note };
    if (decision === 'APPROVE' || decision === 'REINSTATE') {
      const method = window.prompt('Verification method: MANUAL_DOCUMENT_REVIEW or OFFICIAL_REGISTRY', 'MANUAL_DOCUMENT_REVIEW');
      if (!method) return;
      body.verificationMethod = method;
      const limitations = window.prompt('Verification limitations to record (shown publicly, optional):') ?? undefined;
      if (limitations) body.verificationLimitations = limitations;
    }
    void act(`review-${vendorId}`, () => api.post(`/private-security/admin/verifications/${vendorId}/review`, body), `Verification ${decision.toLowerCase()}d`);
  }

  const p = editingPolicy;
  const fmtCounts = (group?: Record<string, number>) => (group ? Object.entries(group).map(([k, v]) => `${k}: ${v}`).join(' · ') : '—');

  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="mx-auto max-w-6xl space-y-6 p-4">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">🛡️ Private Security Hire — governance</h1>
              <p className="mt-1 text-sm text-neutral-600">Launch countries, verify providers, and oversee assignments. All actions are permission-controlled and audited.</p>
            </div>
            <button type="button" disabled={busy === 'sweep'} onClick={() => act('sweep', () => api.post('/private-security/admin/expire-sweep', {}), 'Expiry sweep complete')} className="rounded-md border border-neutral-300 px-3 py-2 text-xs font-bold disabled:opacity-50">Run licence expiry sweep</button>
          </header>

          {loading ? <p role="status" className="text-sm text-neutral-600">Loading…</p> : (
            <>
              <section className="grid gap-3 rounded-xl border border-neutral-200 bg-white p-4 text-xs text-slate-600 sm:grid-cols-2">
                <p><strong className="text-slate-800">Verifications:</strong> {fmtCounts(analytics?.verificationsByStatus)}</p>
                <p><strong className="text-slate-800">Requests:</strong> {fmtCounts(analytics?.requestsByStatus)}</p>
                <p><strong className="text-slate-800">Assignments:</strong> {fmtCounts(analytics?.assignmentsByStatus)}</p>
                <p><strong className="text-slate-800">Reports:</strong> {fmtCounts(analytics?.reportsByStatus)}</p>
              </section>

              <section className="rounded-xl border border-neutral-200 bg-white p-4">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Country policies ({policies.length})</h2>
                <p className="mt-1 text-xs text-neutral-600">No enabled policy = no trading in that country. Record the licensing authority and legal basis before enabling.</p>
                <ul className="mt-3 divide-y divide-neutral-100 text-sm">
                  {policies.map((policy) => (
                    <li key={policy.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div>
                        <strong className="text-slate-900">{policy.country_code}</strong>{' '}
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${policy.is_enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{policy.is_enabled ? 'LAUNCHED' : 'DISABLED'}</span>
                        <span className="ml-2 text-xs text-slate-500">{policy.regulator_name ?? ''} · {policy.enabled_service_types.length} service types · armed {policy.armed_services_enabled ? 'on' : 'off'}</span>
                      </div>
                      <button type="button" onClick={() => setEditingPolicy(policy)} className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-semibold">Edit</button>
                    </li>
                  ))}
                </ul>
                <form key={p?.country_code ?? 'new'} onSubmit={savePolicy} className="mt-4 grid gap-3 border-t border-neutral-100 pt-4 sm:grid-cols-2">
                  <label className={labelCls}>Country code (ISO, e.g. NG)
                    <input name="countryCode" required maxLength={2} defaultValue={p?.country_code ?? ''} className={inputCls} />
                  </label>
                  <label className={labelCls}>Licensing authority / regulator
                    <input name="regulatorName" defaultValue={p?.regulator_name ?? ''} className={inputCls} />
                  </label>
                  <label className={`${labelCls} sm:col-span-2`}>Regulatory basis (required to launch — law, licence types, who may operate)
                    <textarea name="regulatoryNote" rows={3} defaultValue={p?.regulatory_note ?? ''} className={inputCls} />
                  </label>
                  <label className={`${labelCls} sm:col-span-2`}>Verification limitations (honest limits of manual review here)
                    <textarea name="verificationLimitations" rows={2} defaultValue={p?.verification_limitations ?? ''} className={inputCls} />
                  </label>
                  <fieldset className="sm:col-span-2">
                    <legend className={labelCls}>Enabled service types</legend>
                    <div className="mt-2 grid gap-1 sm:grid-cols-2">
                      {SECURITY_SERVICE_TYPES.map((t) => (
                        <label key={t.slug} className="flex items-center gap-2 text-xs text-slate-700">
                          <input type="checkbox" name="enabledServiceTypes" value={t.slug} defaultChecked={(p?.enabled_service_types ?? []).includes(t.slug)} /> {t.name}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset className="sm:col-span-2">
                    <legend className={labelCls}>Extra required document types</legend>
                    <div className="mt-2 grid gap-1 sm:grid-cols-3">
                      {SECURITY_DOCUMENT_TYPES.map((d) => (
                        <label key={d.value} className="flex items-center gap-2 text-xs text-slate-700">
                          <input type="checkbox" name="requiredDocumentTypes" value={d.value} defaultChecked={(p?.required_document_types ?? []).includes(d.value)} /> {d.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label className={labelCls}>Re-verification interval (days)
                    <input name="reverificationIntervalDays" type="number" min={30} max={1825} defaultValue={p?.reverification_interval_days ?? 365} className={inputCls} />
                  </label>
                  <label className={labelCls}>Free cancellation window (hours before start)
                    <input name="cancellationFreeHours" type="number" min={0} max={720} defaultValue={p?.cancellation_free_hours ?? 48} className={inputCls} />
                  </label>
                  <label className={labelCls}>Max personnel per request
                    <input name="maxPersonnelPerRequest" type="number" min={1} max={5000} defaultValue={p?.max_personnel_per_request ?? 200} className={inputCls} />
                  </label>
                  <div className="grid gap-2 text-xs text-slate-700">
                    <label className="flex items-center gap-2"><input type="checkbox" name="isEnabled" defaultChecked={p?.is_enabled ?? false} /> <strong>Launch this country</strong></label>
                    <label className="flex items-center gap-2"><input type="checkbox" name="allowIndividualProviders" defaultChecked={p?.allow_individual_providers ?? false} /> Allow individual (non-company) providers</label>
                    <label className="flex items-center gap-2"><input type="checkbox" name="armedServicesEnabled" defaultChecked={p?.armed_services_enabled ?? false} /> Armed services enabled (lawful + firearms documents verifiable)</label>
                    <label className="flex items-center gap-2"><input type="checkbox" name="requireBusinessRegistration" defaultChecked={p?.require_business_registration ?? true} /> Require business registration</label>
                    <label className="flex items-center gap-2"><input type="checkbox" name="requireOperatingLicence" defaultChecked={p?.require_operating_licence ?? true} /> Require operating licence</label>
                    <label className="flex items-center gap-2"><input type="checkbox" name="requireInsurance" defaultChecked={p?.require_insurance ?? true} /> Require insurance</label>
                    <label className="flex items-center gap-2"><input type="checkbox" name="requireGuardLicences" defaultChecked={p?.require_guard_licences ?? true} /> Require guard licences + personnel IDs</label>
                  </div>
                  <div className="sm:col-span-2 flex gap-2">
                    <button type="submit" disabled={busy === 'policy'} className="rounded-md bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Save policy</button>
                    {p && <button type="button" onClick={() => setEditingPolicy(null)} className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-semibold">New country</button>}
                  </div>
                </form>
              </section>

              <section className="rounded-xl border border-neutral-200 bg-white p-4">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Provider verifications ({verifications.length})</h2>
                {verifications.map((v) => (
                  <article key={v.id} className="mt-3 rounded-lg border border-neutral-100 p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">{v.legal_name ?? `Vendor #${v.vendor_id}`} <span className="text-xs font-medium text-slate-500">({v.provider_kind} · {v.country_code ?? '—'})</span></h3>
                        <p className="text-xs text-slate-500">
                          Status <strong className="text-slate-800">{v.status}</strong>
                          {v.operating_licence_number ? ` · licence ${v.operating_licence_number}` : ''}
                          {v.licence_issuer ? ` (${v.licence_issuer})` : ''}
                          {v.licence_expires_at ? ` · expires ${new Date(v.licence_expires_at).toLocaleDateString()}` : ''}
                        </p>
                        <p className="text-xs text-slate-500">Requested: {v.requested_service_types.map(securityServiceTypeName).join(' · ') || '—'}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        {['APPROVE', 'REQUEST_CHANGES', 'REJECT', 'SUSPEND', 'REINSTATE', 'REVOKE'].map((d) => (
                          <button key={d} type="button" disabled={busy === `review-${v.vendor_id}`} onClick={() => reviewVerification(v.vendor_id, d)} className={`rounded-md px-2.5 py-1 font-bold ${d === 'APPROVE' || d === 'REINSTATE' ? 'bg-emerald-600 text-white' : d === 'REJECT' || d === 'REVOKE' ? 'bg-red-600 text-white' : 'border border-neutral-300'}`}>{d.replace(/_/g, ' ')}</button>
                        ))}
                      </div>
                    </div>
                    <ul className="mt-2 divide-y divide-neutral-50 text-xs text-slate-600">
                      {v.documents.map((doc) => (
                        <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                          <span>
                            <a href={doc.document_url} target="_blank" rel="noreferrer noopener" className="font-semibold text-primary-700 underline">{doc.title}</a>{' '}
                            ({doc.document_type.replace(/_/g, ' ')}{doc.document_number ? ` · ${doc.document_number}` : ''}{doc.subject_name ? ` · ${doc.subject_name}` : ''}) — {doc.status}
                          </span>
                          {doc.status === 'PENDING' && (
                            <span className="flex gap-1">
                              <button type="button" onClick={() => act(`doc-${doc.id}`, () => api.post(`/private-security/admin/documents/${doc.id}/review`, { decision: 'APPROVE' }), 'Document approved')} className="rounded bg-emerald-600 px-2 py-0.5 font-bold text-white">Approve</button>
                              <button type="button" onClick={() => act(`doc-${doc.id}`, () => api.post(`/private-security/admin/documents/${doc.id}/review`, { decision: 'REJECT' }), 'Document rejected')} className="rounded bg-red-600 px-2 py-0.5 font-bold text-white">Reject</button>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
                {!verifications.length && <p className="mt-2 text-sm text-neutral-600">No verification applications yet.</p>}
              </section>

              <section className="rounded-xl border border-neutral-200 bg-white p-4">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Safety reports ({reports.length})</h2>
                {reports.map((r) => (
                  <article key={r.id} className="mt-3 rounded-lg border border-neutral-100 p-3 text-sm">
                    <p className="font-semibold text-slate-800">#{r.id} · {r.category} · vendor #{r.vendor_id} · {r.status}</p>
                    <p className="mt-1 text-xs leading-5 text-slate-600">{r.description}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                      {(['UNDER_REVIEW', 'RESOLVED', 'DISMISSED'] as const).map((s) => (
                        <button key={s} type="button" onClick={() => act(`report-${r.id}`, () => api.post(`/private-security/admin/reports/${r.id}/resolve`, { status: s }), `Report ${s.toLowerCase()}`)} className="rounded-md border border-neutral-300 px-2.5 py-1 font-bold">{s.replace(/_/g, ' ')}</button>
                      ))}
                      <button type="button" onClick={() => act(`report-${r.id}`, () => api.post(`/private-security/admin/reports/${r.id}/resolve`, { status: 'RESOLVED', suspendVendor: true }), 'Report resolved and provider suspended')} className="rounded-md bg-red-600 px-2.5 py-1 font-bold text-white">Resolve + suspend provider</button>
                    </div>
                  </article>
                ))}
                {!reports.length && <p className="mt-2 text-sm text-neutral-600">No reports.</p>}
              </section>

              <section className="rounded-xl border border-neutral-200 bg-white p-4">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Assignments & disputes ({assignments.length})</h2>
                <ul className="mt-3 divide-y divide-neutral-100 text-sm">
                  {assignments.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <span>#{a.id} · {securityServiceTypeName(a.serviceType)} · {a.status} · order {a.orderNumber ?? a.orderId} ({a.orderStatus ?? '—'}){a.dispute ? ` · dispute ${a.dispute.status}` : ''}</span>
                      <span className="text-xs font-semibold text-slate-700">{a.currency} {a.agreedPrice.toLocaleString()}</span>
                    </li>
                  ))}
                </ul>
                {!assignments.length && <p className="mt-2 text-sm text-neutral-600">No assignments yet. Disputed escrow is resolved through the standard dispute/escrow consoles; disputed payouts stay held automatically.</p>}
              </section>
            </>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
