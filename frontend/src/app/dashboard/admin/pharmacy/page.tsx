'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import { medicineTypeLabel, prescriptionStatusLabel, providerTypeLabel } from '@/lib/pharmacy';
import toast from 'react-hot-toast';

interface Stats {
  providers?: { pending?: number; verified?: number; suspended?: number };
  listings?: { pending?: number; published?: number; suspended?: number };
  prescriptionsAwaitingReview?: number;
  pharmacyOrdersPending?: number;
  openIncidents?: number;
  regions?: { active?: number; configured?: number };
}

interface ProviderRow {
  id: number;
  provider_uid?: string;
  legal_name: string;
  trading_name?: string | null;
  primary_type: string;
  provider_types: string[];
  registration_country: string;
  operating_countries: string[];
  status: string;
  verification_level: string;
  is_published: boolean;
  required_credentials?: string[];
  credentials?: { credential_type: string; status: string; expires_at?: string | null }[];
}

interface CredentialRow {
  id: number;
  credential_type: string;
  credential_number?: string | null;
  status: string;
  expires_at?: string | null;
  provider_id?: number;
  provider?: { legal_name?: string } | null;
}

interface MedicineRow {
  id: number;
  product_id: number;
  medicine_type: string;
  listing_status: string;
  regulatory_status: string;
  product?: { name?: string } | null;
  provider?: { legal_name?: string } | null;
}

interface ServiceRow {
  id: number;
  service_uid: string;
  title: string;
  service_type: string;
  country_code: string;
  status: string;
  provider?: { legal_name?: string } | null;
}

interface RegionRow {
  country_code: string;
  status: string;
  pharmacy_enabled: boolean;
  prescription_enabled: boolean;
  controlled_medicines_enabled: boolean;
  telehealth_enabled: boolean;
  regulator_name?: string | null;
  law_reference?: string | null;
  reviewed_at?: string | null;
  activated_at?: string | null;
  suspension_reason?: string | null;
}

interface IncidentRow {
  incident_uid: string;
  type: string;
  severity: string;
  status: string;
  summary: string;
  created_at: string;
}

interface DecisionRow {
  decision_uid: string;
  resource_type: string;
  resource_id: number;
  action: string;
  previous_status?: string | null;
  new_status?: string | null;
  reason?: string | null;
  actor_role?: string | null;
  created_at: string;
  entry_hash: string;
}

type Tab = 'providers' | 'credentials' | 'listings' | 'services' | 'regions' | 'incidents' | 'audit';

const TABS: { id: Tab; label: string }[] = [
  { id: 'providers', label: 'Providers' },
  { id: 'credentials', label: 'Licences' },
  { id: 'listings', label: 'Medicine listings' },
  { id: 'services', label: 'Clinical services' },
  { id: 'regions', label: 'Countries' },
  { id: 'incidents', label: 'Safety reports' },
  { id: 'audit', label: 'Audit trail' },
];

function HealthcareAdmin() {
  const roleName = useSelector((state: RootState) => state.auth.user?.roleName);
  const canManage = roleName === 'ADMIN' || roleName === 'SUPER_ADMIN';
  const visibleTabs = canManage ? TABS : TABS.filter((item) => item.id !== 'incidents');
  const [tab, setTab] = useState<Tab>('providers');
  const [stats, setStats] = useState<Stats | null>(null);
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [credentials, setCredentials] = useState<CredentialRow[]>([]);
  const [medicines, setMedicines] = useState<MedicineRow[]>([]);
  const [services, setServices] = useState<ServiceRow[]>([]);
  const [regions, setRegions] = useState<RegionRow[]>([]);
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [decisions, setDecisions] = useState<DecisionRow[]>([]);
  const [chain, setChain] = useState<{ ok?: boolean; checked?: number; brokenAt?: number | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [regionForm, setRegionForm] = useState({ countryCode: 'NG', status: 'LEGAL_REVIEW', regulatorName: '', lawReference: '', pharmacyRule: '', prescriptionRule: '', registrationRule: '', dataProtectionRule: '' });

  const load = useCallback(async () => {
    if (!roleName) return;
    setLoading(true);
    setError(null);
    try {
      const [statsResult, providersResult, credentialsResult, medicinesResult, servicesResult, regionsResult, incidentsResult] = await Promise.allSettled([
        api.get('/pharmacy/admin/stats'),
        api.get('/pharmacy/admin/providers', { params: { limit: 50 } }),
        api.get('/pharmacy/admin/expiring-credentials', { params: { days: 60 } }),
        api.get('/pharmacy/admin/medicines', { params: { limit: 50 } }),
        api.get('/pharmacy/admin/services', { params: { limit: 50 } }),
        api.get('/pharmacy/admin/regions'),
        canManage ? api.get('/pharmacy/admin/incidents', { params: { limit: 50 } }) : Promise.resolve({ data: { data: [] } }),
      ]);
      if (statsResult.status === 'fulfilled') setStats(statsResult.value.data?.data ?? null);
      if (providersResult.status === 'fulfilled') setProviders(providersResult.value.data?.data ?? []);
      if (credentialsResult.status === 'fulfilled') setCredentials(credentialsResult.value.data?.data ?? []);
      if (medicinesResult.status === 'fulfilled') setMedicines(medicinesResult.value.data?.data ?? []);
      if (servicesResult.status === 'fulfilled') setServices(servicesResult.value.data?.data ?? []);
      if (regionsResult.status === 'fulfilled') setRegions(regionsResult.value.data?.data ?? []);
      if (incidentsResult.status === 'fulfilled') setIncidents(incidentsResult.value.data?.data ?? []);
      const failures = [statsResult, providersResult, credentialsResult, medicinesResult, servicesResult, regionsResult, incidentsResult]
        .filter((result) => result.status === 'rejected')
        .map((result) => (result as PromiseRejectedResult).reason?.response?.status);
      if (failures.length > 0 && failures.every((status) => status === 403)) {
        setError('Your role does not include the healthcare review capabilities. Ask a super administrator for healthcare.provider.view.');
      }
    } finally {
      setLoading(false);
    }
  }, [canManage, roleName]);

  const loadAudit = useCallback(async () => {
    const [decisionsResult, chainResult] = await Promise.allSettled([
      api.get('/pharmacy/admin/audit/decisions', { params: { limit: 100 } }),
      api.get('/pharmacy/admin/audit/verify', { params: { chain: 'access' } }),
    ]);
    if (decisionsResult.status === 'fulfilled') setDecisions(decisionsResult.value.data?.data ?? []);
    if (chainResult.status === 'fulfilled') setChain(chainResult.value.data?.data ?? null);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (tab === 'audit') void loadAudit(); }, [tab, loadAudit]);

  async function decideProvider(providerId: number, action: 'APPROVE' | 'REJECT' | 'SUSPEND' | 'REINSTATE' | 'REQUEST_INFO') {
    if ((action === 'REJECT' || action === 'SUSPEND') && reason.trim().length < 5) {
      toast.error('A documented reason is required for this decision.');
      return;
    }
    try {
      await api.post(`/pharmacy/admin/providers/${providerId}/review`, { action, reason: reason.trim() || undefined, suspendedScope: action === 'SUSPEND' ? ['LISTINGS', 'DISPENSING', 'SERVICES'] : undefined });
      toast.success(`Provider ${action.toLowerCase()} recorded.`);
      setReason('');
      await load();
    } catch (err) {
      const data = (err as { response?: { data?: { error?: { message?: string; details?: { missing?: string[]; invalid?: string[] } } } } })?.response?.data?.error;
      toast.error(`${data?.message ?? 'Decision failed.'}${data?.details?.missing?.length ? ` Missing: ${data.details.missing.join(', ')}` : ''}${data?.details?.invalid?.length ? ` Invalid: ${data.details.invalid.join(', ')}` : ''}`);
    }
  }

  async function decideCredential(credentialId: number, decision: 'VERIFIED' | 'REJECTED') {
    if (decision === 'REJECTED' && reason.trim().length < 5) {
      toast.error('A reason is required to reject a licence.');
      return;
    }
    try {
      await api.post(`/pharmacy/admin/credentials/${credentialId}/review`, { decision, reason: reason.trim() || undefined, verificationMethod: 'DOCUMENT_REVIEW' });
      toast.success('Licence decision recorded.');
      setReason('');
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Decision failed.');
    }
  }

  async function decideMedicine(medicineId: number, decision: 'APPROVE' | 'REJECT' | 'SUSPEND' | 'RECALL') {
    if (decision !== 'APPROVE' && reason.trim().length < 5) {
      toast.error('A reason is required for this decision.');
      return;
    }
    try {
      await api.post(`/pharmacy/admin/medicines/${medicineId}/review`, { decision, reason: reason.trim() || undefined });
      toast.success('Listing decision recorded.');
      setReason('');
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Decision failed.');
    }
  }

  async function decideService(serviceUid: string, decision: 'APPROVE' | 'REJECT' | 'SUSPEND') {
    if (decision !== 'APPROVE' && reason.trim().length < 5) {
      toast.error('A reason is required for this decision.');
      return;
    }
    try {
      await api.post(`/pharmacy/admin/services/${serviceUid}/review`, { decision, reason: reason.trim() || undefined });
      toast.success('Service decision recorded.');
      setReason('');
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Decision failed.');
    }
  }

  async function saveRegion() {
    try {
      await api.put('/pharmacy/admin/regions', {
        countryCode: regionForm.countryCode.toUpperCase(),
        status: regionForm.status,
        regulator_name: regionForm.regulatorName || undefined,
        law_reference: regionForm.lawReference || undefined,
        pharmacy_licensing_rule: regionForm.pharmacyRule || undefined,
        prescription_rule: regionForm.prescriptionRule || undefined,
        medicine_registration_rule: regionForm.registrationRule || undefined,
        data_protection_rule: regionForm.dataProtectionRule || undefined,
      });
      toast.success('Country policy saved. ACTIVE requires the full legal evidence set.');
      await load();
    } catch (err) {
      const data = (err as { response?: { data?: { error?: { message?: string; details?: unknown } } } })?.response?.data?.error;
      toast.error(data?.message ?? 'Country policy could not be saved.');
    }
  }

  async function suspendRegion(countryCode: string) {
    if (reason.trim().length < 5) {
      toast.error('A reason is required to suspend a country.');
      return;
    }
    try {
      await api.post(`/pharmacy/admin/regions/${countryCode}/suspend`, { reason: reason.trim() });
      toast.success(`${countryCode} suspended. All healthcare sales there stop immediately.`);
      setReason('');
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Country could not be suspended.');
    }
  }

  async function actOnIncident(ref: string, action: 'TRIAGE' | 'INVESTIGATE' | 'RESOLVE' | 'DISMISS' | 'RECALL_LISTING' | 'SUSPEND_PROVIDER') {
    if (reason.trim().length < 5) {
      toast.error('Record what was found before closing or escalating a report.');
      return;
    }
    try {
      await api.post(`/pharmacy/admin/incidents/${ref}/action`, { action, reason: reason.trim(), actionTaken: reason.trim() });
      toast.success('Incident updated.');
      setReason('');
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Incident action failed.');
    }
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-6xl space-y-5 p-4">
        <header>
          <h1 className="text-xl font-extrabold text-slate-900">Healthcare review centre</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Verification, licensing and safety decisions for the pharmacy &amp; healthcare vertical. Every decision is written to an append-only, hash-chained trail.
            Administrative roles cannot open a patient’s prescription content — clinical reads belong to the patient and the provider’s pharmacists.
          </p>
        </header>

        {error && <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">{error}</div>}

        {stats && (
          <section className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Verified providers', stats.providers?.verified ?? 0],
              ['Awaiting verification', stats.providers?.pending ?? 0],
              ['Prescriptions awaiting review', stats.prescriptionsAwaitingReview ?? 0],
              ['Listings in review', stats.listings?.pending ?? 0],
              ['Open incidents', stats.openIncidents ?? 0],
              ['Countries enabled', stats.regions?.active ?? 0],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
                <p className="text-lg font-extrabold text-slate-900">{value}</p>
              </div>
            ))}
          </section>
        )}

        <nav className="flex flex-wrap gap-1" aria-label="Healthcare review sections">
          {visibleTabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-bold ${tab === item.id ? 'bg-primary-700 text-white' : 'border border-slate-300 text-slate-700'}`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {canManage ? (
          <label className="block rounded-xl border border-slate-200 bg-white p-3 text-[11px] font-bold text-slate-700">
            Decision reason (required for reject / suspend / recall / incident closure)
            <textarea className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
            <span className="mt-1 block text-[10px] font-normal text-slate-500">The reason is stored with your user id, role and a hash of the full evidence payload. It cannot be edited afterwards.</span>
          </label>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            Read-only operational view — verification, licensing, region policy, and safety incident decisions require an Administrator or Super Administrator role.
          </div>
        )}

        {loading ? (
          <div className="h-32 animate-pulse rounded-2xl bg-slate-100" />
        ) : (
          <>
            {tab === 'providers' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-extrabold text-slate-900">Provider verification</h2>
                <p className="mt-1 text-xs text-slate-600">Approval is refused while any mandatory licence is missing, unverified or expired — the API returns exactly which ones.</p>
                <ul className="mt-3 space-y-2">
                  {providers.map((provider) => (
                    <li key={provider.id} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-slate-900">{provider.trading_name || provider.legal_name}</p>
                          <p className="text-[11px] text-slate-600">
                            {providerTypeLabel(provider.primary_type)} · {provider.registration_country} · serves {provider.operating_countries.join(', ')}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {provider.status.replace(/_/g, ' ')} · {provider.verification_level.replace(/_/g, ' ').toLowerCase()}
                            {provider.is_published ? ' · published' : ' · not public'}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          <button type="button" onClick={() => void decideProvider(provider.id, 'APPROVE')} className="rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white">Approve</button>
                          <button type="button" onClick={() => void decideProvider(provider.id, 'REJECT')} className="rounded bg-red-700 px-2 py-1 text-[10px] font-bold text-white">Reject</button>
                          <button type="button" onClick={() => void decideProvider(provider.id, 'SUSPEND')} className="rounded bg-amber-600 px-2 py-1 text-[10px] font-bold text-white">Suspend</button>
                          <button type="button" onClick={() => void decideProvider(provider.id, 'REINSTATE')} className="rounded border border-slate-300 px-2 py-1 text-[10px] font-bold text-slate-700">Reinstate</button>
                          <button type="button" onClick={() => void decideProvider(provider.id, 'REQUEST_INFO')} className="rounded border border-slate-300 px-2 py-1 text-[10px] font-bold text-slate-700">Ask for info</button>
                        </div>
                      </div>
                      {provider.required_credentials && provider.required_credentials.length > 0 && (
                        <p className="mt-1 text-[10px] text-slate-500">Required: {provider.required_credentials.join(', ').replace(/_/g, ' ').toLowerCase()}</p>
                      )}
                    </li>
                  ))}
                  {providers.length === 0 && <li className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">No healthcare provider applications.</li>}
                </ul>
              </section>
            )}

            {tab === 'credentials' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-extrabold text-slate-900">Licences expiring in 60 days</h2>
                <p className="mt-1 text-xs text-slate-600">Lapsed licences are downgraded automatically by the hourly sweep; verifying a renewal restores eligibility.</p>
                <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
                  {credentials.map((credential) => (
                    <li key={credential.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                      <span>
                        {credential.credential_type.replace(/_/g, ' ').toLowerCase()}
                        {credential.credential_number ? ` · ${credential.credential_number}` : ''}
                        {credential.expires_at ? ` · expires ${new Date(credential.expires_at).toLocaleDateString()}` : ''}
                      </span>
                      <span className="flex gap-1">
                        <button type="button" onClick={() => void decideCredential(credential.id, 'VERIFIED')} className="rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white">Verify</button>
                        <button type="button" onClick={() => void decideCredential(credential.id, 'REJECTED')} className="rounded bg-red-700 px-2 py-1 text-[10px] font-bold text-white">Reject</button>
                      </span>
                    </li>
                  ))}
                  {credentials.length === 0 && <li className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">No licences expiring soon.</li>}
                </ul>
              </section>
            )}

            {tab === 'listings' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-extrabold text-slate-900">Medicine listings</h2>
                <p className="mt-1 text-xs text-slate-600">Approval publishes the listing. Recall and suspension take it out of the catalogue and block checkout immediately.</p>
                <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
                  {medicines.map((medicine) => (
                    <li key={medicine.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                      <span>
                        {medicine.product?.name ?? `Product ${medicine.product_id}`} · {medicineTypeLabel(medicine.medicine_type)}
                        {medicine.provider?.legal_name ? ` · ${medicine.provider.legal_name}` : ''} · {medicine.listing_status.replace(/_/g, ' ').toLowerCase()}
                      </span>
                      <span className="flex gap-1">
                        <button type="button" onClick={() => void decideMedicine(medicine.id, 'APPROVE')} className="rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white">Approve</button>
                        <button type="button" onClick={() => void decideMedicine(medicine.id, 'REJECT')} className="rounded bg-red-700 px-2 py-1 text-[10px] font-bold text-white">Reject</button>
                        <button type="button" onClick={() => void decideMedicine(medicine.id, 'SUSPEND')} className="rounded bg-amber-600 px-2 py-1 text-[10px] font-bold text-white">Suspend</button>
                        <button type="button" onClick={() => void decideMedicine(medicine.id, 'RECALL')} className="rounded bg-rose-800 px-2 py-1 text-[10px] font-bold text-white">Recall</button>
                      </span>
                    </li>
                  ))}
                  {medicines.length === 0 && <li className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">No medicine listings awaiting review.</li>}
                </ul>
              </section>
            )}

            {tab === 'services' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-extrabold text-slate-900">Clinical services</h2>
                <p className="mt-1 text-xs text-slate-600">A service is published only for a verified provider in a country where the capability is active.</p>
                <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
                  {services.map((service) => (
                    <li key={service.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                      <span>{service.title} · {service.service_type.replace(/_/g, ' ').toLowerCase()} · {service.country_code} · {service.status.replace(/_/g, ' ').toLowerCase()}</span>
                      <span className="flex gap-1">
                        <button type="button" onClick={() => void decideService(service.service_uid, 'APPROVE')} className="rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white">Approve</button>
                        <button type="button" onClick={() => void decideService(service.service_uid, 'REJECT')} className="rounded bg-red-700 px-2 py-1 text-[10px] font-bold text-white">Reject</button>
                        <button type="button" onClick={() => void decideService(service.service_uid, 'SUSPEND')} className="rounded bg-amber-600 px-2 py-1 text-[10px] font-bold text-white">Suspend</button>
                      </span>
                    </li>
                  ))}
                  {services.length === 0 && <li className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">No clinical services awaiting review.</li>}
                </ul>
              </section>
            )}

            {tab === 'regions' && (
              <section className="space-y-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-extrabold text-slate-900">Country activation</h2>
                  <p className="mt-1 text-xs text-slate-600">
                    A country starts as <span className="font-mono">NOT_CONFIGURED</span> and is unavailable. Activating it requires the regulator, the law reference and the licensing,
                    prescription, medicine-registration and data-protection rules to be recorded first — the API refuses otherwise, and no feature flag can substitute for it.
                  </p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <label className="text-[11px] font-bold text-slate-700">Country
                      <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs uppercase" maxLength={2} value={regionForm.countryCode} onChange={(event) => setRegionForm({ ...regionForm, countryCode: event.target.value.toUpperCase() })} />
                    </label>
                    <label className="text-[11px] font-bold text-slate-700">Status
                      <select className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={regionForm.status} onChange={(event) => setRegionForm({ ...regionForm, status: event.target.value })}>
                        {['NOT_CONFIGURED', 'LEGAL_REVIEW', 'ACTIVE', 'SUSPENDED', 'PROHIBITED'].map((status) => <option key={status} value={status}>{status.replace(/_/g, ' ').toLowerCase()}</option>)}
                      </select>
                    </label>
                    <label className="text-[11px] font-bold text-slate-700">Regulator
                      <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={regionForm.regulatorName} onChange={(event) => setRegionForm({ ...regionForm, regulatorName: event.target.value })} />
                    </label>
                    <label className="text-[11px] font-bold text-slate-700 sm:col-span-3">Law reference
                      <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={regionForm.lawReference} onChange={(event) => setRegionForm({ ...regionForm, lawReference: event.target.value })} />
                    </label>
                    <label className="text-[11px] font-bold text-slate-700 sm:col-span-3">Pharmacy licensing rule
                      <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={regionForm.pharmacyRule} onChange={(event) => setRegionForm({ ...regionForm, pharmacyRule: event.target.value })} />
                    </label>
                    <label className="text-[11px] font-bold text-slate-700 sm:col-span-3">Prescription rule
                      <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={regionForm.prescriptionRule} onChange={(event) => setRegionForm({ ...regionForm, prescriptionRule: event.target.value })} />
                    </label>
                    <label className="text-[11px] font-bold text-slate-700 sm:col-span-3">Medicine registration rule
                      <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={regionForm.registrationRule} onChange={(event) => setRegionForm({ ...regionForm, registrationRule: event.target.value })} />
                    </label>
                    <label className="text-[11px] font-bold text-slate-700 sm:col-span-3">Data protection rule
                      <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={regionForm.dataProtectionRule} onChange={(event) => setRegionForm({ ...regionForm, dataProtectionRule: event.target.value })} />
                    </label>
                  </div>
                  <button type="button" onClick={saveRegion} className="mt-3 rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white">Save country policy</button>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-extrabold text-slate-900">Countries</h2>
                  <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
                    {regions.map((region) => (
                      <li key={region.country_code} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                        <span>
                          <span className="font-mono font-bold">{region.country_code}</span> · {region.status.replace(/_/g, ' ').toLowerCase()}
                          {region.regulator_name ? ` · ${region.regulator_name}` : ''}
                          {region.activated_at ? ` · activated ${new Date(region.activated_at).toLocaleDateString()}` : ''}
                          {region.suspension_reason ? ` · suspended: ${region.suspension_reason}` : ''}
                        </span>
                        <span className="flex items-center gap-1">
                          {region.prescription_enabled && <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">Rx</span>}
                          {region.controlled_medicines_enabled && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-900">Controlled</span>}
                          {region.telehealth_enabled && <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold text-sky-800">Telehealth</span>}
                          {region.status === 'ACTIVE' && (
                            <button type="button" onClick={() => void suspendRegion(region.country_code)} className="rounded bg-red-700 px-2 py-1 text-[10px] font-bold text-white">Suspend</button>
                          )}
                        </span>
                      </li>
                    ))}
                    {regions.length === 0 && <li className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">No country has been configured. Pharmacy is unavailable everywhere — which is the honest default.</li>}
                  </ul>
                </div>
              </section>
            )}

            {tab === 'incidents' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-base font-extrabold text-slate-900">Safety reports</h2>
                <p className="mt-1 text-xs text-slate-600">Counterfeits, unsafe products, adverse events and licence concerns. Clinical detail is encrypted; the summary is all that is shown here.</p>
                <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
                  {incidents.map((incident) => (
                    <li key={incident.incident_uid} className="rounded-lg bg-slate-50 px-3 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <span className="font-mono">{incident.incident_uid}</span> · {incident.type.replace(/_/g, ' ').toLowerCase()} · {incident.severity} · {incident.status.replace(/_/g, ' ').toLowerCase()}
                        </span>
                        <span className="flex flex-wrap gap-1">
                          <button type="button" onClick={() => void actOnIncident(incident.incident_uid, 'TRIAGE')} className="rounded border border-slate-300 px-2 py-1 text-[10px] font-bold">Triage</button>
                          <button type="button" onClick={() => void actOnIncident(incident.incident_uid, 'INVESTIGATE')} className="rounded border border-slate-300 px-2 py-1 text-[10px] font-bold">Investigate</button>
                          <button type="button" onClick={() => void actOnIncident(incident.incident_uid, 'RECALL_LISTING')} className="rounded bg-rose-800 px-2 py-1 text-[10px] font-bold text-white">Recall listing</button>
                          <button type="button" onClick={() => void actOnIncident(incident.incident_uid, 'SUSPEND_PROVIDER')} className="rounded bg-amber-600 px-2 py-1 text-[10px] font-bold text-white">Suspend provider</button>
                          <button type="button" onClick={() => void actOnIncident(incident.incident_uid, 'RESOLVE')} className="rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white">Resolve</button>
                          <button type="button" onClick={() => void actOnIncident(incident.incident_uid, 'DISMISS')} className="rounded border border-slate-300 px-2 py-1 text-[10px] font-bold">Dismiss</button>
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-slate-600">{incident.summary}</p>
                    </li>
                  ))}
                  {incidents.length === 0 && <li className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">No safety reports.</li>}
                </ul>
              </section>
            )}

            {tab === 'audit' && (
              <section className="space-y-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-extrabold text-slate-900">Access-log chain integrity</h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Every PHI read appends a hash-chained entry. Verification recomputes the chain — a modified or deleted row breaks it and is reported with its position.
                  </p>
                  {chain ? (
                    <p className={`mt-2 rounded-xl p-3 text-xs font-bold ${chain.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>
                      {chain.ok ? `Verified ${chain.checked ?? 0} entries — chain intact.` : `Chain broken at entry ${chain.brokenAt ?? '?'}. Escalate immediately.`}
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">Run a verification to see the chain state.</p>
                  )}
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-extrabold text-slate-900">Review decisions</h2>
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-700">
                    {decisions.map((decision) => (
                      <li key={decision.decision_uid} className="rounded-lg bg-slate-50 px-3 py-2">
                        <span className="font-bold">{decision.action}</span> · {decision.resource_type} #{decision.resource_id}
                        {decision.previous_status ? ` · ${decision.previous_status} → ${decision.new_status}` : ''}
                        {decision.actor_role ? ` · ${decision.actor_role}` : ''} · {new Date(decision.created_at).toLocaleString()}
                        {decision.reason ? <span className="block text-[10px] text-slate-600">{decision.reason}</span> : null}
                      </li>
                    ))}
                    {decisions.length === 0 && <li className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">No decisions recorded.</li>}
                  </ul>
                </div>
              </section>
            )}
          </>
        )}

        <p className="text-[10px] leading-5 text-slate-500">
          Clinical prescription content is deliberately not reachable from this console. Use the patient’s access log and the review trail to investigate conduct;
          obtaining PHI requires the patient’s consent or a documented legal basis, and every read is logged.
        </p>
      </div>
    </DashboardLayout>
  );
}

export default function PharmacyAdminPage() {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'CONTROL_ADMIN']}>
      <HealthcareAdmin />
    </ProtectedRoute>
  );
}
