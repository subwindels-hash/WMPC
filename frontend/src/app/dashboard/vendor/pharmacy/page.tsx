'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import { medicineTypeLabel, prescriptionStatusLabel } from '@/lib/pharmacy';
import toast from 'react-hot-toast';

interface ProviderSummary {
  id: number;
  legal_name: string;
  trading_name?: string | null;
  status: string;
  verification_level: string;
  is_published: boolean;
  provider_types: string[];
  accepts_prescriptions: boolean;
  required_credentials: string[];
  credentials: { id: number; credential_type: string; status: string; expires_at?: string | null }[];
}

interface QueueItem {
  id: number;
  name: string;
  strength?: string | null;
  dosageForm?: string | null;
  quantity: number;
  directions?: string | null;
  substitutionAllowed: boolean;
  status: string;
}

interface QueueEntry {
  prescriptionRef: string;
  status: string;
  channel: string;
  itemCount: number;
  submittedAt?: string | null;
  validUntil?: string | null;
  assignedToMyProvider: boolean;
  payload?: {
    prescriber?: { name?: string; licenceNumber?: string; clinicName?: string | null; countryCode?: string };
    patient?: { fullName?: string };
    issuedAt?: string;
    notes?: string;
  };
  items: QueueItem[];
}

interface MyMedicine {
  id: number;
  product_id: number;
  medicine_type: string;
  generic_name?: string | null;
  strength?: string | null;
  listing_status: string;
  regulatory_status: string;
  product?: { name?: string; price?: number | string; stock?: number; status?: string } | null;
}

interface MyService {
  id: number;
  service_uid: string;
  service_type: string;
  title: string;
  delivery_mode: string;
  country_code: string;
  status: string;
  price?: number | string | null;
  currency: string;
}

interface PharmacyOrder {
  order_id: number;
  status: string;
  pharmacist_review_status: string;
  prescription_ref?: string | null;
  created_at?: string;
}

const CHECKLIST = [
  ['patientsIdentityConfirmed', 'Patient identity confirmed'],
  ['prescriberVerified', 'Prescriber licence verified'],
  ['prescriptionInDate', 'Prescription is in date'],
  ['dosageReviewed', 'Dosage and duration reviewed'],
  ['interactionsReviewed', 'Interactions and contraindications reviewed'],
] as const;

const MEDICINE_TYPES = ['PRESCRIPTION', 'PHARMACY_ONLY', 'OTC', 'CONTROLLED', 'VITAMIN', 'MEDICAL_DEVICE', 'FIRST_AID', 'MEDICAL_SUPPLY'];
const SERVICE_TYPES = ['CONSULTATION', 'PHARMACIST_CONSULTATION', 'SCREENING', 'VACCINATION', 'TELEHEALTH', 'DIAGNOSTIC', 'HOME_CARE', 'OTHER'];

function PharmacyDashboard() {
  const [provider, setProvider] = useState<ProviderSummary | null>(null);
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [medicines, setMedicines] = useState<MyMedicine[]>([]);
  const [services, setServices] = useState<MyService[]>([]);
  const [orders, setOrders] = useState<PharmacyOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [openRef, setOpenRef] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [reviewNotes, setReviewNotes] = useState('');
  const [itemDecisions, setItemDecisions] = useState<Record<number, { status: 'APPROVED' | 'REJECTED'; approvedQuantity: number }>>({});

  const [medicineForm, setMedicineForm] = useState({
    productId: '', medicineType: 'OTC', genericName: '', strength: '', dosageForm: '', packageSize: '',
    manufacturer: '', productRegistrationNumber: '', registrationCountry: 'NG', prescriptionRequired: false,
    pharmacistReviewRequired: true, isControlled: false, coldChainRequired: false, maxQuantityPerOrder: '',
  });
  const [batchForm, setBatchForm] = useState({ productId: '', batchNumber: '', expiryDate: '', quantityReceived: '' });
  const [serviceForm, setServiceForm] = useState({ serviceType: 'CONSULTATION', title: '', deliveryMode: 'IN_PERSON', countryCode: 'NG', city: '', price: '', durationMinutes: '30' });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await api.get('/pharmacy/provider/me').then((response) => response.data?.data ?? null);
      setProvider(me);
      if (me) {
        const [queueResult, medicinesResult, servicesResult, ordersResult] = await Promise.allSettled([
          api.get('/pharmacy/prescriptions/queue', { params: { limit: 25 } }),
          api.get('/pharmacy/provider/medicines'),
          api.get('/pharmacy/provider/services'),
          api.get('/pharmacy/orders/queue'),
        ]);
        if (queueResult.status === 'fulfilled') setQueue(queueResult.value.data?.data ?? []);
        if (medicinesResult.status === 'fulfilled') setMedicines(medicinesResult.value.data?.data ?? []);
        if (servicesResult.status === 'fulfilled') setServices(servicesResult.value.data?.data ?? []);
        if (ordersResult.status === 'fulfilled') setOrders(ordersResult.value.data?.data ?? []);
      }
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(message ?? 'The healthcare workspace could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const activeEntry = useMemo(() => queue.find((entry) => entry.prescriptionRef === openRef) ?? null, [queue, openRef]);

  function openReview(entry: QueueEntry) {
    setOpenRef(entry.prescriptionRef);
    setChecks({});
    setReviewNotes('');
    setItemDecisions(Object.fromEntries(entry.items.map((item) => [item.id, { status: 'APPROVED' as const, approvedQuantity: item.quantity }])));
  }

  async function submitReview(decision: 'APPROVED' | 'PARTIALLY_APPROVED' | 'REJECTED' | 'INFO_REQUESTED') {
    if (!activeEntry) return;
    try {
      await api.post(`/pharmacy/prescriptions/${activeEntry.prescriptionRef}/review`, {
        decision,
        claim: !activeEntry.assignedToMyProvider,
        checklist: checks,
        notes: reviewNotes.trim() || undefined,
        items: activeEntry.items.map((item) => ({
          itemId: item.id,
          status: decision === 'REJECTED' ? 'REJECTED' : itemDecisions[item.id]?.status ?? 'APPROVED',
          approvedQuantity: decision === 'REJECTED' ? undefined : itemDecisions[item.id]?.approvedQuantity ?? item.quantity,
        })),
        rejectionCode: decision === 'REJECTED' ? 'CLINICAL_REVIEW_REJECTED' : undefined,
      });
      toast.success(decision === 'REJECTED' ? 'Rejected — the patient has been notified.' : decision === 'INFO_REQUESTED' ? 'More information requested.' : 'Prescription approved.');
      setOpenRef(null);
      await load();
    } catch (err) {
      const data = (err as { response?: { data?: { error?: { message?: string; details?: { missing?: string[] } } } } })?.response?.data?.error;
      toast.error(`${data?.message ?? 'Review could not be recorded.'}${data?.details?.missing?.length ? ` Missing: ${data.details.missing.join(', ')}` : ''}`);
    }
  }

  async function saveMedicine() {
    const productId = Number(medicineForm.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      toast.error('Enter the existing WMPC product id for this medicine.');
      return;
    }
    try {
      await api.post('/pharmacy/provider/medicines', {
        productId,
        medicineType: medicineForm.medicineType,
        genericName: medicineForm.genericName.trim() || undefined,
        strength: medicineForm.strength.trim() || undefined,
        dosageForm: medicineForm.dosageForm.trim() || undefined,
        packageSize: medicineForm.packageSize.trim() || undefined,
        manufacturer: medicineForm.manufacturer.trim() || undefined,
        productRegistrationNumber: medicineForm.productRegistrationNumber.trim() || undefined,
        registrationCountry: medicineForm.registrationCountry.toUpperCase(),
        prescriptionRequired: medicineForm.prescriptionRequired || medicineForm.medicineType === 'PRESCRIPTION' || medicineForm.medicineType === 'CONTROLLED',
        pharmacistReviewRequired: medicineForm.pharmacistReviewRequired,
        isControlled: medicineForm.isControlled || medicineForm.medicineType === 'CONTROLLED',
        coldChainRequired: medicineForm.coldChainRequired,
        maxQuantityPerOrder: medicineForm.maxQuantityPerOrder ? Number(medicineForm.maxQuantityPerOrder) : undefined,
      });
      toast.success('Medicine saved as a draft. Submit it for review to publish.');
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Medicine could not be saved.');
    }
  }

  async function addBatch() {
    const productId = Number(batchForm.productId);
    if (!Number.isInteger(productId) || productId <= 0 || !batchForm.batchNumber.trim() || !batchForm.expiryDate) {
      toast.error('Product id, batch number and expiry date are required.');
      return;
    }
    try {
      await api.post(`/pharmacy/provider/medicines/${productId}/batches`, {
        batchNumber: batchForm.batchNumber.trim(),
        expiryDate: new Date(`${batchForm.expiryDate}T23:59:59Z`).toISOString(),
        quantityReceived: Number(batchForm.quantityReceived) || 0,
      });
      toast.success('Batch recorded. Expired batches are never sellable.');
      setBatchForm({ productId: '', batchNumber: '', expiryDate: '', quantityReceived: '' });
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Batch could not be recorded.');
    }
  }

  async function submitMedicine(productId: number) {
    try {
      await api.post(`/pharmacy/provider/medicines/${productId}/submit`);
      toast.success('Submitted for WMPC review. It publishes only after approval.');
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Submission failed.');
    }
  }

  async function saveService() {
    if (serviceForm.title.trim().length < 3) {
      toast.error('A service title is required.');
      return;
    }
    try {
      await api.post('/pharmacy/provider/services', {
        serviceType: serviceForm.serviceType,
        title: serviceForm.title.trim(),
        deliveryMode: serviceForm.deliveryMode,
        countryCode: serviceForm.countryCode.toUpperCase(),
        city: serviceForm.city.trim() || undefined,
        price: serviceForm.price ? Number(serviceForm.price) : undefined,
        durationMinutes: Number(serviceForm.durationMinutes) || 30,
      });
      toast.success('Service saved. It publishes after review.');
      setServiceForm({ ...serviceForm, title: '', price: '' });
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Service could not be saved.');
    }
  }

  async function actOnOrder(orderId: number, action: 'APPROVE' | 'DISPENSE' | 'REJECT') {
    try {
      await api.post(`/pharmacy/orders/${orderId}/review`, { action, deliveryMethod: 'DELIVERY' });
      toast.success(`Order ${orderId}: ${action.toLowerCase()} recorded.`);
      await load();
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Action failed.');
    }
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-5xl space-y-5 p-4">
        <header>
          <h1 className="text-xl font-extrabold text-slate-900">Pharmacy & healthcare workspace</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Regulated operations for your verified provider account. Reviewing a prescription is a clinical act — your name, licence and checklist are recorded.
          </p>
        </header>

        {error && <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{error}</div>}

        {loading ? (
          <div className="h-32 animate-pulse rounded-2xl bg-slate-100" />
        ) : !provider ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-extrabold text-slate-900">Start a healthcare provider application</h2>
            <p className="mt-1 text-sm text-slate-600">
              Your vendor account is ready. Healthcare selling requires a separate verification of the licences and permits your provider type needs.
            </p>
            <Link href="/pharmacy/apply" className="mt-3 inline-block rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white">
              Apply for healthcare verification
            </Link>
          </section>
        ) : (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">{provider.trading_name || provider.legal_name}</h2>
                  <p className="text-xs text-slate-600">
                    {provider.provider_types.join(' · ')} · {provider.status.replace(/_/g, ' ')} · {provider.verification_level.replace(/_/g, ' ').toLowerCase()}
                  </p>
                </div>
                <Link href="/pharmacy/apply" className="rounded-lg border border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-700">
                  Manage licences
                </Link>
              </div>
              {provider.status !== 'VERIFIED' && (
                <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                  Your account is not verified yet. Nothing is published and no prescription can be dispensed until every mandatory credential is verified.
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-extrabold text-slate-900">Prescription queue</h2>
              <p className="mt-1 text-xs text-slate-600">
                Only prescriptions assigned to you (or unclaimed, when you claim them) appear here. Every view is written to the patient’s access log.
              </p>
              {queue.length === 0 ? (
                <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">No prescriptions are waiting for review.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {queue.map((entry) => (
                    <li key={entry.prescriptionRef} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold text-slate-900">{entry.prescriptionRef} · {entry.itemCount} item(s)</p>
                          <p className="text-[11px] text-slate-600">
                            {prescriptionStatusLabel(entry.status)}
                            {entry.submittedAt ? ` · submitted ${new Date(entry.submittedAt).toLocaleString()}` : ''}
                            {entry.assignedToMyProvider ? ' · assigned to you' : ' · unclaimed'}
                          </p>
                        </div>
                        <button type="button" onClick={() => openReview(entry)} className="rounded-lg bg-primary-700 px-3 py-1.5 text-[11px] font-bold text-white">
                          Review
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {activeEntry && (
                <div className="mt-4 rounded-xl border border-slate-300 bg-slate-50/60 p-4">
                  <h3 className="text-sm font-extrabold text-slate-900">Clinical review · {activeEntry.prescriptionRef}</h3>
                  <p className="mt-1 text-[11px] text-slate-600">
                    Prescriber: {activeEntry.payload?.prescriber?.name ?? '—'}
                    {activeEntry.payload?.prescriber?.licenceNumber ? ` (${activeEntry.payload.prescriber.licenceNumber})` : ''}
                    {activeEntry.payload?.prescriber?.clinicName ? ` · ${activeEntry.payload.prescriber.clinicName}` : ''}
                    · issued {activeEntry.payload?.issuedAt ? new Date(activeEntry.payload.issuedAt).toLocaleDateString() : '—'}
                  </p>
                  <ul className="mt-2 space-y-1 text-[11px] text-slate-700">
                    {activeEntry.items.map((item) => (
                      <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2">
                        <span>
                          {item.name}{item.strength ? ` ${item.strength}` : ''} × {item.quantity}
                          {item.directions ? ` — ${item.directions}` : ''}
                        </span>
                        <span className="flex items-center gap-2">
                          <select
                            aria-label={`Decision for ${item.name}`}
                            className="rounded border border-slate-300 px-1.5 py-1 text-[10px]"
                            value={itemDecisions[item.id]?.status ?? 'APPROVED'}
                            onChange={(event) => setItemDecisions((current) => ({
                              ...current,
                              [item.id]: { status: event.target.value as 'APPROVED' | 'REJECTED', approvedQuantity: current[item.id]?.approvedQuantity ?? item.quantity },
                            }))}
                          >
                            <option value="APPROVED">Approve</option>
                            <option value="REJECTED">Reject</option>
                          </select>
                          <input
                            aria-label={`Approved quantity for ${item.name}`}
                            type="number"
                            min={1}
                            max={item.quantity}
                            className="w-16 rounded border border-slate-300 px-1.5 py-1 text-[10px]"
                            value={itemDecisions[item.id]?.approvedQuantity ?? item.quantity}
                            onChange={(event) => setItemDecisions((current) => ({
                              ...current,
                              [item.id]: { status: current[item.id]?.status ?? 'APPROVED', approvedQuantity: Math.min(item.quantity, Math.max(1, Number(event.target.value) || 1)) },
                            }))}
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                  <fieldset className="mt-3">
                    <legend className="text-[11px] font-extrabold text-slate-800">Clinical checklist (required to approve)</legend>
                    <div className="mt-1 grid gap-1 sm:grid-cols-2">
                      {CHECKLIST.map(([key, label]) => (
                        <label key={key} className="flex items-center gap-2 text-[11px] text-slate-700">
                          <input type="checkbox" checked={Boolean(checks[key])} onChange={(event) => setChecks((current) => ({ ...current, [key]: event.target.checked }))} />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label className="mt-3 block text-[11px] font-bold text-slate-700">
                    Pharmacist notes (private)
                    <textarea className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" rows={2} value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} />
                  </label>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void submitReview('APPROVED')} className="rounded-lg bg-emerald-700 px-3 py-2 text-[11px] font-bold text-white">Approve</button>
                    <button type="button" onClick={() => void submitReview('PARTIALLY_APPROVED')} className="rounded-lg bg-amber-600 px-3 py-2 text-[11px] font-bold text-white">Approve selected lines</button>
                    <button type="button" onClick={() => void submitReview('INFO_REQUESTED')} className="rounded-lg border border-slate-300 px-3 py-2 text-[11px] font-bold text-slate-700">Request information</button>
                    <button type="button" onClick={() => void submitReview('REJECTED')} className="rounded-lg bg-red-700 px-3 py-2 text-[11px] font-bold text-white">Reject</button>
                    <button type="button" onClick={() => setOpenRef(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-[11px] font-bold text-slate-600">Close</button>
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-extrabold text-slate-900">Medicine listings</h2>
              <p className="mt-1 text-xs text-slate-600">A medicine is an existing WMPC product plus regulated attributes. It is never published before WMPC approval.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <label className="text-[11px] font-bold text-slate-700">Product id
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={medicineForm.productId} onChange={(event) => setMedicineForm({ ...medicineForm, productId: event.target.value })} inputMode="numeric" />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Medicine type
                  <select className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={medicineForm.medicineType} onChange={(event) => setMedicineForm({ ...medicineForm, medicineType: event.target.value })}>
                    {MEDICINE_TYPES.map((type) => <option key={type} value={type}>{medicineTypeLabel(type)}</option>)}
                  </select>
                </label>
                <label className="text-[11px] font-bold text-slate-700">Generic name
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={medicineForm.genericName} onChange={(event) => setMedicineForm({ ...medicineForm, genericName: event.target.value })} />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Strength
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={medicineForm.strength} onChange={(event) => setMedicineForm({ ...medicineForm, strength: event.target.value })} />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Dosage form
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={medicineForm.dosageForm} onChange={(event) => setMedicineForm({ ...medicineForm, dosageForm: event.target.value })} />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Package size
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={medicineForm.packageSize} onChange={(event) => setMedicineForm({ ...medicineForm, packageSize: event.target.value })} />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Manufacturer
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={medicineForm.manufacturer} onChange={(event) => setMedicineForm({ ...medicineForm, manufacturer: event.target.value })} />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Registration number
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={medicineForm.productRegistrationNumber} onChange={(event) => setMedicineForm({ ...medicineForm, productRegistrationNumber: event.target.value })} />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Max per order
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={medicineForm.maxQuantityPerOrder} onChange={(event) => setMedicineForm({ ...medicineForm, maxQuantityPerOrder: event.target.value })} inputMode="numeric" />
                </label>
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-slate-700">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={medicineForm.pharmacistReviewRequired} onChange={(event) => setMedicineForm({ ...medicineForm, pharmacistReviewRequired: event.target.checked })} /> Pharmacist review required</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={medicineForm.coldChainRequired} onChange={(event) => setMedicineForm({ ...medicineForm, coldChainRequired: event.target.checked })} /> Cold chain</label>
              </div>
              <button type="button" onClick={saveMedicine} className="mt-3 rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white">Save medicine</button>

              {medicines.length > 0 && (
                <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
                  {medicines.map((medicine) => (
                    <li key={medicine.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                      <span>{medicine.product?.name ?? `Product ${medicine.product_id}`} · {medicineTypeLabel(medicine.medicine_type)}</span>
                      <span className="flex items-center gap-2">
                        <span className="font-bold">{medicine.listing_status.replace(/_/g, ' ').toLowerCase()}</span>
                        {medicine.listing_status === 'DRAFT' && (
                          <button type="button" onClick={() => void submitMedicine(medicine.product_id)} className="rounded border border-slate-300 px-2 py-1 text-[10px] font-bold">Submit for review</button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-4 grid gap-2 sm:grid-cols-4">
                <label className="text-[11px] font-bold text-slate-700">Product id
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={batchForm.productId} onChange={(event) => setBatchForm({ ...batchForm, productId: event.target.value })} inputMode="numeric" />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Batch number
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={batchForm.batchNumber} onChange={(event) => setBatchForm({ ...batchForm, batchNumber: event.target.value })} />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Expiry date
                  <input type="date" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={batchForm.expiryDate} onChange={(event) => setBatchForm({ ...batchForm, expiryDate: event.target.value })} />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Quantity received
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={batchForm.quantityReceived} onChange={(event) => setBatchForm({ ...batchForm, quantityReceived: event.target.value })} inputMode="numeric" />
                </label>
              </div>
              <button type="button" onClick={addBatch} className="mt-3 rounded-lg border border-slate-300 px-4 py-2 text-[11px] font-bold text-slate-700">Record batch</button>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-extrabold text-slate-900">Clinical services</h2>
              <p className="mt-1 text-xs text-slate-600">Consultations and screenings are delivered by an independently licensed professional — WMPC does not practise medicine.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <label className="text-[11px] font-bold text-slate-700">Service type
                  <select className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={serviceForm.serviceType} onChange={(event) => setServiceForm({ ...serviceForm, serviceType: event.target.value })}>
                    {SERVICE_TYPES.map((type) => <option key={type} value={type}>{type.replace(/_/g, ' ').toLowerCase()}</option>)}
                  </select>
                </label>
                <label className="text-[11px] font-bold text-slate-700 sm:col-span-2">Title
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={serviceForm.title} onChange={(event) => setServiceForm({ ...serviceForm, title: event.target.value })} />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Delivery mode
                  <select className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={serviceForm.deliveryMode} onChange={(event) => setServiceForm({ ...serviceForm, deliveryMode: event.target.value })}>
                    <option value="IN_PERSON">In person</option>
                    <option value="VIRTUAL">Virtual</option>
                    <option value="BOTH">Both</option>
                  </select>
                </label>
                <label className="text-[11px] font-bold text-slate-700">Country
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs uppercase" maxLength={2} value={serviceForm.countryCode} onChange={(event) => setServiceForm({ ...serviceForm, countryCode: event.target.value.toUpperCase() })} />
                </label>
                <label className="text-[11px] font-bold text-slate-700">City
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={serviceForm.city} onChange={(event) => setServiceForm({ ...serviceForm, city: event.target.value })} />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Price
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={serviceForm.price} onChange={(event) => setServiceForm({ ...serviceForm, price: event.target.value })} inputMode="decimal" />
                </label>
                <label className="text-[11px] font-bold text-slate-700">Duration (minutes)
                  <input className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" value={serviceForm.durationMinutes} onChange={(event) => setServiceForm({ ...serviceForm, durationMinutes: event.target.value })} inputMode="numeric" />
                </label>
              </div>
              <button type="button" onClick={saveService} className="mt-3 rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white">Save service</button>

              {services.length > 0 && (
                <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
                  {services.map((service) => (
                    <li key={service.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                      <span>{service.title} · {service.service_type.replace(/_/g, ' ').toLowerCase()} · {service.country_code}</span>
                      <span className="font-bold">{service.status.replace(/_/g, ' ').toLowerCase()}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-extrabold text-slate-900">Pharmacy orders</h2>
              <p className="mt-1 text-xs text-slate-600">An order cannot be dispensed without a recorded pharmacist review. Dispensing records the exact batches used.</p>
              {orders.length === 0 ? (
                <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">No pharmacy orders yet.</p>
              ) : (
                <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
                  {orders.map((order) => (
                    <li key={order.order_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                      <span>
                        Order #{order.order_id} · {order.pharmacist_review_status.replace(/_/g, ' ').toLowerCase()}
                        {order.prescription_ref ? ` · ${order.prescription_ref}` : ''}
                      </span>
                      <span className="flex gap-2">
                        <button type="button" onClick={() => void actOnOrder(order.order_id, 'APPROVE')} className="rounded border border-slate-300 px-2 py-1 text-[10px] font-bold">Approve</button>
                        <button type="button" onClick={() => void actOnOrder(order.order_id, 'DISPENSE')} className="rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white">Dispense</button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}

export default function PharmacyVendorDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <PharmacyDashboard />
    </ProtectedRoute>
  );
}
