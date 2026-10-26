'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { CONSENT_PURPOSE_LABELS, prescriptionStatusLabel, saveCheckoutPrescription, selectablePrescriptions } from '@/lib/pharmacy';
import toast from 'react-hot-toast';

interface PrescriptionSummary {
  prescriptionRef: string;
  status: string;
  channel: string;
  itemCount: number;
  validUntil?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  rejectionCode?: string | null;
  createdAt: string;
}

interface PrescriptionDetail extends PrescriptionSummary {
  items?: { name: string; strength?: string | null; quantity: number; status: string; approvedQuantity?: number | null }[];
  prescriber?: { name: string; clinicName?: string | null; countryCode: string } | null;
  documentRef?: string | null;
}

interface ConsentState {
  purpose: string;
  granted: boolean;
}

interface DraftItem {
  name: string;
  strength: string;
  dosageForm: string;
  quantity: number;
  directions: string;
  substitutionAllowed: boolean;
}

const EMPTY_ITEM: DraftItem = { name: '', strength: '', dosageForm: '', quantity: 1, directions: '', substitutionAllowed: true };

const REQUIRED_PURPOSES = ['PRESCRIPTION_PROCESSING', 'PHI_SHARING_WITH_PROVIDER'];
const OPTIONAL_PURPOSES = ['HEALTHCARE_MARKETING', 'RESEARCH'];

export default function PrescriptionsPage() {
  const isAuthenticated = useIsAuthenticated();
  const [consents, setConsents] = useState<ConsentState[]>([]);
  const [requiredPurposes, setRequiredPurposes] = useState<string[]>(REQUIRED_PURPOSES);
  const [prescriptions, setPrescriptions] = useState<PrescriptionSummary[]>([]);
  const [selected, setSelected] = useState<PrescriptionDetail | null>(null);
  const [accessLog, setAccessLog] = useState<{ action: string; actorType: string; occurredAt: string; purpose?: string | null }[]>([]);
  const [loading, setLoading] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [documentRef, setDocumentRef] = useState<string | null>(null);
  const [documentSha256, setDocumentSha256] = useState<string | null>(null);
  const [documentMime, setDocumentMime] = useState<string | null>(null);

  const [prescriberName, setPrescriberName] = useState('');
  const [prescriberLicence, setPrescriberLicence] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [prescriberCountry, setPrescriberCountry] = useState('NG');
  const [patientName, setPatientName] = useState('');
  const [issuedAt, setIssuedAt] = useState(new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState<DraftItem[]>([{ ...EMPTY_ITEM }]);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const [prescriptionResponse, consentResponse] = await Promise.allSettled([
        api.get('/pharmacy/prescriptions'),
        api.get('/pharmacy/consents'),
      ]);
      if (prescriptionResponse.status === 'fulfilled') setPrescriptions(prescriptionResponse.value.data?.data ?? []);
      if (consentResponse.status === 'fulfilled') {
        setConsents(consentResponse.value.data?.data?.consents ?? []);
        const required = consentResponse.value.data?.data?.requiredForPrescriptions;
        if (Array.isArray(required) && required.length) setRequiredPurposes(required);
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => { void load(); }, [load]);

  function consentGranted(purpose: string): boolean {
    return consents.some((consent) => consent.purpose === purpose && consent.granted);
  }

  async function toggleConsent(purpose: string, granted: boolean) {
    try {
      await api.post('/pharmacy/consents', { purpose, granted });
      setConsents((current) => {
        const next = current.filter((consent) => consent.purpose !== purpose);
        next.push({ purpose, granted });
        return next;
      });
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Consent could not be saved.');
    }
  }

  async function upload(file: File) {
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await api.post('/pharmacy/documents', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      const data = response.data?.data;
      setDocumentRef(data?.documentRef ?? null);
      setDocumentSha256(data?.sha256 ?? null);
      setDocumentMime(data?.mime ?? null);
      toast.success('Prescription document encrypted and uploaded.');
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    const cleaned = items
      .map((item) => ({ ...item, name: item.name.trim(), strength: item.strength.trim(), dosageForm: item.dosageForm.trim(), directions: item.directions.trim() }))
      .filter((item) => item.name.length > 0);
    if (!prescriberName.trim() || !prescriberLicence.trim() || !patientName.trim() || cleaned.length === 0) {
      toast.error('Prescriber name, licence number, patient name and at least one medicine are required.');
      return;
    }
    if (requiredPurposes.some((purpose) => !consentGranted(purpose))) {
      toast.error('Grant the required consents before submitting a prescription.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/pharmacy/prescriptions', {
        payload: {
          prescriber: {
            name: prescriberName.trim(),
            licenceNumber: prescriberLicence.trim(),
            clinicName: clinicName.trim() || undefined,
            countryCode: prescriberCountry.toUpperCase(),
          },
          patient: { fullName: patientName.trim() },
          issuedAt: new Date(`${issuedAt}T00:00:00Z`).toISOString(),
          items: cleaned.map((item) => ({
            name: item.name,
            strength: item.strength || undefined,
            dosageForm: item.dosageForm || undefined,
            quantity: Math.max(1, Math.min(1000, item.quantity)),
            directions: item.directions || undefined,
            substitutionAllowed: item.substitutionAllowed,
          })),
        },
        channel: 'UPLOAD',
        documentRef: documentRef ?? undefined,
        documentSha256: documentSha256 ?? undefined,
        documentMime: documentMime ?? undefined,
      });
      toast.success('Prescription submitted for pharmacist review.');
      setItems([{ ...EMPTY_ITEM }]);
      setDocumentRef(null);
      setDocumentSha256(null);
      setDocumentMime(null);
      await load();
    } catch (err) {
      const data = (err as { response?: { data?: { error?: { message?: string; details?: unknown } } } })?.response?.data?.error;
      toast.error(data?.message ?? 'Prescription could not be submitted.');
    } finally {
      setSubmitting(false);
    }
  }

  async function openPrescription(ref: string) {
    try {
      const [detail, log] = await Promise.allSettled([
        api.get(`/pharmacy/prescriptions/${ref}`),
        api.get(`/pharmacy/prescriptions/${ref}/access-log`),
      ]);
      if (detail.status === 'fulfilled') setSelected(detail.value.data?.data ?? null);
      if (log.status === 'fulfilled') setAccessLog(log.value.data?.data ?? []);
    } catch {
      toast.error('Prescription could not be opened.');
    }
  }

  async function cancelPrescription(ref: string) {
    try {
      await api.post(`/pharmacy/prescriptions/${ref}/cancel`);
      toast.success('Prescription cancelled.');
      setSelected(null);
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Could not cancel.');
    }
  }

  async function deletePrescription(ref: string) {
    try {
      await api.delete(`/pharmacy/prescriptions/${ref}`);
      toast.success('Prescription deleted. Its clinical content has been destroyed.');
      setSelected(null);
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Could not delete.');
    }
  }

  function selectForCheckout(ref: string) {
    saveCheckoutPrescription(ref);
    toast.success('Prescription selected for checkout.');
  }

  if (!isAuthenticated) {
    return (
      <PublicFeaturePage path="/pharmacy/prescriptions" eyebrow="Pharmacy & Healthcare" title="Your prescriptions">
        <div className="rounded-2xl border border-slate-300 bg-white p-6 text-sm text-slate-700">
          <p className="font-extrabold">Sign in to manage prescriptions</p>
          <p className="mt-1 text-xs">Prescriptions and health documents are tied to your verified account and are never shown publicly.</p>
          <Link href="/login?redirect=/pharmacy/prescriptions" className="mt-3 inline-block rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white">Sign in</Link>
        </div>
      </PublicFeaturePage>
    );
  }

  const selectable = selectablePrescriptions(prescriptions);

  return (
    <PublicFeaturePage
      path="/pharmacy/prescriptions"
      eyebrow="Pharmacy & Healthcare · Prescriptions"
      title="Prescriptions and pharmacist review"
      description="Submit a prescription, track its review, and control who can see it. Prescription-only medicines are released only after a licensed pharmacist approves them."
      actions={<Link href="/pharmacy" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 ring-1 ring-slate-300 hover:bg-[#E5E7EB]">Pharmacy home</Link>}
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Consent</h2>
        <p className="mt-1 text-xs text-slate-600">
          Processing a prescription is a health-data activity. Required consents are separate from marketing and are never bundled with care.
        </p>
        <div className="mt-3 space-y-2">
          {requiredPurposes.map((purpose) => (
            <div key={purpose} className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-xs">
              <input
                id={`consent-required-${purpose}`}
                type="checkbox"
                className="mt-0.5"
                checked={consentGranted(purpose)}
                onChange={(event) => void toggleConsent(purpose, event.target.checked)}
              />
              <label htmlFor={`consent-required-${purpose}`} className="cursor-pointer">
                <span className="font-bold text-slate-900">{CONSENT_PURPOSE_LABELS[purpose] ?? purpose}</span>
                <span className="ml-2 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">Required</span>
              </label>
            </div>
          ))}
          {OPTIONAL_PURPOSES.map((purpose) => (
            <div key={purpose} className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-xs">
              <input
                id={`consent-optional-${purpose}`}
                type="checkbox"
                className="mt-0.5"
                checked={consentGranted(purpose)}
                onChange={(event) => void toggleConsent(purpose, event.target.checked)}
              />
              <label htmlFor={`consent-optional-${purpose}`} className="cursor-pointer">
                <span className="font-bold text-slate-900">{CONSENT_PURPOSE_LABELS[purpose] ?? purpose}</span>
                <span className="ml-2 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">Optional</span>
              </label>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Submit a prescription</h2>
        <p className="mt-1 text-[11px] text-slate-600">
          Upload the prescriber’s document and enter the items exactly as prescribed. The document is encrypted at rest and is not published anywhere.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-[11px] font-bold text-slate-700">
            Prescriber name
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={prescriberName} onChange={(event) => setPrescriberName(event.target.value)} />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Prescriber licence number
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={prescriberLicence} onChange={(event) => setPrescriberLicence(event.target.value)} />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Clinic / hospital (optional)
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={clinicName} onChange={(event) => setClinicName(event.target.value)} />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Prescriber country
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase" maxLength={2} value={prescriberCountry} onChange={(event) => setPrescriberCountry(event.target.value.toUpperCase())} />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Patient full name
            <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={patientName} onChange={(event) => setPatientName(event.target.value)} />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Date issued
            <input type="date" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={issuedAt} onChange={(event) => setIssuedAt(event.target.value)} />
          </label>
        </div>

        <label className="mt-3 block text-[11px] font-bold text-slate-700">
          Prescription document (photo or PDF)
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            className="mt-1 block w-full text-xs"
            disabled={uploading}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
            }}
          />
        </label>
        {documentRef && <p className="mt-1 text-[10px] text-emerald-700">Encrypted document ready · reference {documentRef}</p>}
        {uploading && <p className="mt-1 text-[10px] text-slate-500">Encrypting and scanning…</p>}

        <div className="mt-4 space-y-3">
          {items.map((item, index) => (
            <div key={index} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-5">
              <label className="text-[10px] font-bold text-slate-600 sm:col-span-2">
                Medicine name
                <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={item.name} onChange={(event) => setItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, name: event.target.value } : row))} />
              </label>
              <label className="text-[10px] font-bold text-slate-600">
                Strength
                <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={item.strength} onChange={(event) => setItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, strength: event.target.value } : row))} />
              </label>
              <label className="text-[10px] font-bold text-slate-600">
                Form
                <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={item.dosageForm} onChange={(event) => setItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, dosageForm: event.target.value } : row))} />
              </label>
              <label className="text-[10px] font-bold text-slate-600">
                Quantity
                <input type="number" min={1} max={1000} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={item.quantity} onChange={(event) => setItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, quantity: Number(event.target.value) || 1 } : row))} />
              </label>
              <label className="text-[10px] font-bold text-slate-600 sm:col-span-3">
                Directions (private)
                <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={item.directions} onChange={(event) => setItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, directions: event.target.value } : row))} />
              </label>
              <label className="flex items-center gap-2 text-[10px] font-bold text-slate-600">
                <input type="checkbox" checked={item.substitutionAllowed} onChange={(event) => setItems((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, substitutionAllowed: event.target.checked } : row))} />
                Generic substitution allowed
              </label>
              <button
                type="button"
                onClick={() => setItems((current) => current.length > 1 ? current.filter((_, rowIndex) => rowIndex !== index) : current)}
                className="justify-self-end rounded-lg border border-slate-300 px-2 py-1 text-[10px] font-bold text-slate-600"
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setItems((current) => [...current, { ...EMPTY_ITEM }])} className="rounded-lg border border-slate-300 px-3 py-2 text-[11px] font-bold text-slate-700">
            Add another medicine
          </button>
          <button type="button" onClick={submit} disabled={submitting} className="rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white disabled:bg-slate-300">
            {submitting ? 'Submitting…' : 'Submit for pharmacist review'}
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900">Your prescriptions</h2>
          <Link href="/orders" className="text-[11px] font-bold text-primary-700 hover:underline">Pharmacy orders →</Link>
        </div>
        {loading ? (
          <div className="mt-3 h-20 animate-pulse rounded-xl bg-slate-100" />
        ) : prescriptions.length === 0 ? (
          <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">No prescriptions submitted yet.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {prescriptions.map((prescription) => (
              <li key={prescription.prescriptionRef} className="rounded-xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">{prescription.prescriptionRef}</p>
                    <p className="text-[11px] text-slate-600">
                      {prescriptionStatusLabel(prescription.status)} · {prescription.itemCount} item(s)
                      {prescription.validUntil ? ` · valid until ${new Date(prescription.validUntil).toLocaleDateString()}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => void openPrescription(prescription.prescriptionRef)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-[10px] font-bold text-slate-700">
                      View
                    </button>
                    {(prescription.status === 'APPROVED' || prescription.status === 'PARTIALLY_APPROVED') && (
                      <button type="button" onClick={() => selectForCheckout(prescription.prescriptionRef)} className="rounded-lg bg-primary-700 px-2.5 py-1 text-[10px] font-bold text-white">
                        Use at checkout
                      </button>
                    )}
                    {['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'].includes(prescription.status) && (
                      <button type="button" onClick={() => void cancelPrescription(prescription.prescriptionRef)} className="rounded-lg border border-amber-300 px-2.5 py-1 text-[10px] font-bold text-amber-800">
                        Cancel
                      </button>
                    )}
                    {['REJECTED', 'CANCELLED', 'EXPIRED'].includes(prescription.status) && (
                      <button type="button" onClick={() => void deletePrescription(prescription.prescriptionRef)} className="rounded-lg border border-red-300 px-2.5 py-1 text-[10px] font-bold text-red-700">
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {selectable.length > 0 && (
          <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-[11px] text-emerald-900">
            {selectable.length} prescription(s) are approved and can be used at checkout for prescription-only medicines.
          </p>
        )}
      </section>

      {selected && (
        <section className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-slate-900">Prescription {selected.prescriptionRef}</h2>
            <button type="button" onClick={() => setSelected(null)} className="text-[11px] font-bold text-slate-500">Close</button>
          </div>
          <p className="mt-1 text-[11px] text-slate-600">
            Status: {prescriptionStatusLabel(selected.status)} · Channel: {selected.channel}
            {selected.reviewedAt ? ` · Reviewed ${new Date(selected.reviewedAt).toLocaleString()}` : ''}
          </p>
          {selected.prescriber && (
            <p className="mt-1 text-[11px] text-slate-600">
              Prescriber: {selected.prescriber.name}{selected.prescriber.clinicName ? ` · ${selected.prescriber.clinicName}` : ''} · {selected.prescriber.countryCode}
            </p>
          )}
          {selected.items && (
            <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
              {selected.items.map((item, index) => (
                <li key={index} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                  <span>{item.name}{item.strength ? ` ${item.strength}` : ''}</span>
                  <span>{item.approvedQuantity != null ? `${item.approvedQuantity}/` : ''}{item.quantity} · {item.status.replace(/_/g, ' ').toLowerCase()}</span>
                </li>
              ))}
            </ul>
          )}
          {selected.rejectionCode && (
            <p className="mt-2 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-900">Not approved: {selected.rejectionCode.replace(/_/g, ' ').toLowerCase()}</p>
          )}
          <div className="mt-3">
            <h3 className="text-[11px] font-extrabold text-slate-800">Who accessed this record</h3>
            {accessLog.length === 0 ? (
              <p className="text-[11px] text-slate-500">No access recorded.</p>
            ) : (
              <ul className="mt-1 space-y-1 text-[10px] text-slate-600">
                {accessLog.map((entry, index) => (
                  <li key={index} className="flex flex-wrap justify-between gap-2 rounded bg-slate-50 px-2 py-1">
                    <span>{entry.actorType} · {entry.action}</span>
                    <span>{new Date(entry.occurredAt).toLocaleString()}{entry.purpose ? ` · ${entry.purpose.replace(/_/g, ' ').toLowerCase()}` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <p className="text-[10px] leading-5 text-slate-500">
        WMPC stores prescriptions encrypted, readable only by you and authorised clinical staff of the pharmacy you choose. Clinical content is never placed in URLs,
        notifications or analytics. You can delete a prescription once it is no longer in active review, subject to the retention rules of your country.
      </p>
    </PublicFeaturePage>
  );
}
