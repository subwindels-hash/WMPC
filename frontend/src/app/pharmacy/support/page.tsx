'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import toast from 'react-hot-toast';

const INCIDENT_TYPES = [
  { value: 'COUNTERFEIT_SUSPECTED', label: 'I suspect a counterfeit medicine or product' },
  { value: 'UNSAFE_PRODUCT', label: 'A medicine or device looks unsafe or damaged' },
  { value: 'ADVERSE_EVENT', label: 'I had an adverse reaction' },
  { value: 'LICENCE_CONCERN', label: 'A provider’s licence or registration looks wrong' },
  { value: 'PRESCRIPTION_MISUSE', label: 'Someone asked me to bypass a prescription' },
  { value: 'DELIVERY_INTEGRITY', label: 'The delivery or packaging was tampered with' },
  { value: 'OTHER', label: 'Something else' },
];

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export default function PharmacySupportPage() {
  const isAuthenticated = useIsAuthenticated();
  const [type, setType] = useState('COUNTERFEIT_SUSPECTED');
  const [severity, setSeverity] = useState('MEDIUM');
  const [description, setDescription] = useState('');
  const [orderId, setOrderId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reference, setReference] = useState<string | null>(null);
  const [mine, setMine] = useState<{ incidentUid?: string; incident_uid?: string; type: string; status: string; created_at?: string; createdAt?: string }[]>([]);

  useEffect(() => {
    if (!isAuthenticated) return;
    api.get('/pharmacy/incidents/mine')
      .then((response) => setMine(response.data?.data ?? []))
      .catch(() => setMine([]));
  }, [isAuthenticated]);

  async function submit() {
    if (description.trim().length < 10) {
      toast.error('Please describe what happened (at least 10 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const response = await api.post('/pharmacy/incidents', {
        type,
        severity,
        description: description.trim(),
        orderId: orderId.trim() ? Number(orderId.trim()) : undefined,
      });
      const data = response.data?.data;
      setReference(data?.incidentUid ?? data?.incident_uid ?? null);
      setDescription('');
      setOrderId('');
      toast.success('Report received. Our healthcare compliance team will review it.');
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'The report could not be submitted.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicFeaturePage
      path="/pharmacy/support"
      eyebrow="Pharmacy & Healthcare · Safety"
      title="Report a medicine, device or provider concern"
      description="Suspected counterfeits, unsafe products, adverse events and licence concerns are reviewed by WMPC’s healthcare compliance team. You do not need an account to report a safety concern."
      actions={<Link href="/pharmacy" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 ring-1 ring-slate-300 hover:bg-[#E5E7EB]">Pharmacy home</Link>}
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-[11px] font-bold text-slate-700">
            What happened?
            <select className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={type} onChange={(event) => setType(event.target.value)}>
              {INCIDENT_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Severity
            <select className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={severity} onChange={(event) => setSeverity(event.target.value)}>
              {SEVERITIES.map((level) => <option key={level} value={level}>{level.toLowerCase()}</option>)}
            </select>
          </label>
          <label className="text-[11px] font-bold text-slate-700 sm:col-span-2">
            Order number (optional — speeds up the investigation)
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={orderId} onChange={(event) => setOrderId(event.target.value)} inputMode="numeric" />
          </label>
        </div>
        <label className="mt-3 block text-[11px] font-bold text-slate-700">
          Describe the problem
          <textarea className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" rows={5} value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <p className="mt-2 text-[10px] leading-4 text-slate-500">
          Do not include your prescription, medical history or identity numbers here. If a clinician needs your records, they will ask you inside your prescription thread,
          where the content is encrypted and access-logged.
        </p>
        <button type="button" onClick={submit} disabled={submitting} className="mt-3 rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white disabled:bg-slate-300">
          {submitting ? 'Sending…' : 'Submit report'}
        </button>
        {reference && (
          <p className="mt-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-[11px] text-emerald-900">
            Report reference <span className="font-mono font-bold">{reference}</span>. Keep it for follow-up. We will record every action taken against it.
          </p>
        )}
      </section>

      {isAuthenticated && mine.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-extrabold text-slate-900">Your reports</h2>
          <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
            {mine.map((incident, index) => (
              <li key={(incident.incident_uid ?? incident.incidentUid ?? '') + index} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                <span>{incident.type.replace(/_/g, ' ').toLowerCase()}</span>
                <span className="font-bold">{incident.status.replace(/_/g, ' ').toLowerCase()}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-[#E5E7EB] p-5 text-xs leading-5 text-slate-700">
        <h2 className="text-sm font-extrabold text-slate-900">What happens after you report</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>The report is triaged against the severity you selected; critical reports are escalated first.</li>
          <li>Where a listing or provider is implicated, WMPC can suspend the listing or the provider while the investigation runs.</li>
          <li>Recalls are recorded against the exact medicine and batch, so affected customers can be identified.</li>
          <li>Every decision is written to an append-only, hash-chained review trail that cannot be edited.</li>
        </ol>
        <p className="mt-2 text-[10px] text-slate-600">
          For a medical emergency, contact your local emergency service. WMPC is a marketplace and does not provide emergency care.
        </p>
      </section>
    </PublicFeaturePage>
  );
}
