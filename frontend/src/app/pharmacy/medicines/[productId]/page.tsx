'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useDispatch } from 'react-redux';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';
import { addToCart } from '@/store/cartSlice';
import { medicineTypeLabel, verificationLabel, formatBatchExpiry } from '@/lib/pharmacy';
import toast from 'react-hot-toast';

interface MedicineDetail {
  productId: number;
  vendorId: number;
  slug: string;
  name: string;
  description?: string | null;
  price: number | string;
  currency: string;
  stock: number;
  images?: { images?: string[] } | null;
  medicine: {
    medicineType: string;
    genericName?: string | null;
    brandName?: string | null;
    manufacturer?: string | null;
    strength?: string | null;
    dosageForm?: string | null;
    packageSize?: string | null;
    activeIngredients: string[];
    approvedIndications?: string | null;
    warnings?: string | null;
    storageConditions?: string | null;
    prescriptionRequired: boolean;
    pharmacistReviewRequired: boolean;
    controlled: boolean;
    coldChainRequired: boolean;
    maxQuantityPerOrder?: number | null;
    leafletUrl?: string | null;
    approvedInformation?: Record<string, unknown> | null;
    productRegistrationNumber?: string | null;
    registrationCountry?: string | null;
  };
  provider: {
    slug: string;
    name: string;
    verificationLevel: string;
    country: string;
    offersDelivery: boolean;
    offersPickup: boolean;
    acceptsPrescriptions: boolean;
  };
  availability: { country: string; batches: { batchNumber: string; expiryDate: string; available: number }[] };
}

function money(value: number | string, currency: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return `${currency} —`;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export default function PharmacyMedicinePage() {
  const params = useParams<{ productId: string }>();
  const search = useSearchParams();
  const dispatch = useDispatch();
  const [country, setCountry] = useState((search.get('country') ?? 'NG').toUpperCase());
  const [detail, setDetail] = useState<MedicineDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const next = (search.get('country') ?? 'NG').toUpperCase();
    setCountry(next);
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.get(`/pharmacy/medicines/${params.productId}`, { params: { country } })
      .then((response) => { if (!cancelled) setDetail(response.data?.data ?? null); })
      .catch((err) => {
        if (cancelled) return;
        setDetail(null);
        setError(err?.response?.data?.error?.message ?? 'This medicine is not available in the selected country.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [params.productId, country]);

  const maxQuantity = detail?.medicine.maxQuantityPerOrder ?? detail?.stock ?? 1;

  function add() {
    if (!detail) return;
    dispatch(addToCart({
      productId: detail.productId,
      vendorId: detail.vendorId,
      vendorName: detail.provider.name,
      name: detail.name,
      slug: detail.slug,
      price: Number(detail.price),
      image: detail.images?.images?.[0],
      maxStock: Math.min(detail.stock, maxQuantity),
      quantity,
    }));
    toast.success(detail.medicine.prescriptionRequired
      ? 'Added. An approved prescription is required before you can pay.'
      : 'Added to cart');
  }

  return (
    <PublicFeaturePage
      path="/pharmacy"
      eyebrow="Pharmacy & Healthcare"
      title={detail?.name ?? 'Medicine details'}
      description="Product information from a verified provider. Prescription-only medicines are dispensed only after pharmacist review."
      actions={<Link href="/pharmacy" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 ring-1 ring-slate-300 hover:bg-[#E5E7EB]">Back to pharmacy</Link>}
    >
      {loading && <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />}

      {!loading && error && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
          <p className="font-extrabold">Not available here</p>
          <p className="mt-1 text-xs">{error}</p>
          <p className="mt-2 text-xs">Pharmacy availability depends on the country selected and on the provider’s licence coverage.</p>
        </div>
      )}

      {!loading && detail && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-700">{medicineTypeLabel(detail.medicine.medicineType)}</span>
                {detail.medicine.controlled && <span className="rounded-full bg-red-100 px-2 py-1 text-red-800">Controlled</span>}
                {detail.medicine.coldChainRequired && <span className="rounded-full bg-sky-100 px-2 py-1 text-sky-800">Cold chain</span>}
                {detail.medicine.prescriptionRequired && <span className="rounded-full bg-amber-100 px-2 py-1 text-amber-900">Prescription required</span>}
              </div>
              <h2 className="mt-3 text-lg font-extrabold text-slate-900">{detail.name}</h2>
              <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                {[
                  ['Generic name', detail.medicine.genericName],
                  ['Brand', detail.medicine.brandName],
                  ['Manufacturer', detail.medicine.manufacturer],
                  ['Strength', detail.medicine.strength],
                  ['Dosage form', detail.medicine.dosageForm],
                  ['Package size', detail.medicine.packageSize],
                  ['Registration', detail.medicine.productRegistrationNumber],
                  ['Registered in', detail.medicine.registrationCountry],
                ].filter(([, value]) => Boolean(value)).map(([label, value]) => (
                  <div key={String(label)} className="rounded-lg bg-slate-50 p-2">
                    <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</dt>
                    <dd className="text-slate-800">{value}</dd>
                  </div>
                ))}
              </dl>
              {detail.medicine.activeIngredients.length > 0 && (
                <p className="mt-3 text-xs text-slate-700">
                  <span className="font-bold">Active ingredients:</span> {detail.medicine.activeIngredients.join(', ')}
                </p>
              )}
              {detail.medicine.approvedIndications && (
                <p className="mt-2 text-xs leading-5 text-slate-700"><span className="font-bold">Approved information:</span> {detail.medicine.approvedIndications}</p>
              )}
              {detail.medicine.warnings && (
                <p className="mt-2 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900"><span className="font-bold">Warnings:</span> {detail.medicine.warnings}</p>
              )}
              {detail.description && <p className="mt-3 text-xs leading-6 text-slate-700">{detail.description}</p>}
              {detail.medicine.leafletUrl && (
                <a href={detail.medicine.leafletUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-[11px] font-bold text-primary-700 hover:underline">
                  Open manufacturer leaflet →
                </a>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-slate-900">Batch and expiry transparency</h3>
              <p className="mt-1 text-[11px] text-slate-600">Every dispensed unit is traced to a batch. The earliest expiry available for this country is shown to you.</p>
              {detail.availability.batches.length === 0 ? (
                <p className="mt-3 text-xs text-slate-600">No unexpired batch is currently recorded for this destination.</p>
              ) : (
                <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
                  {detail.availability.batches.slice(0, 5).map((batch) => (
                    <li key={batch.batchNumber} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                      <span>Batch {batch.batchNumber}</span>
                      <span>Expires {formatBatchExpiry(batch.expiryDate) ?? batch.expiryDate}</span>
                      <span>{batch.available} available</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <aside className="space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xl font-black text-slate-900">{money(detail.price, detail.currency)}</p>
              <p className="mt-1 text-[11px] text-slate-600">
                {detail.stock > 0 ? `${detail.stock} in stock` : 'Out of stock'}
              </p>
              <label className="mt-3 block text-[11px] font-bold text-slate-700">
                Quantity
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, maxQuantity)}
                  value={quantity}
                  onChange={(event) => setQuantity(Math.min(Math.max(1, Number(event.target.value) || 1), Math.max(1, maxQuantity)))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
              {detail.medicine.maxQuantityPerOrder && (
                <p className="mt-1 text-[10px] text-amber-800">Limited to {detail.medicine.maxQuantityPerOrder} per order for safety.</p>
              )}
              <button
                type="button"
                onClick={add}
                disabled={detail.stock <= 0}
                className="mt-3 w-full rounded-lg bg-primary-700 px-4 py-2.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {detail.stock > 0 ? 'Add to cart' : 'Out of stock'}
              </button>
              {detail.medicine.prescriptionRequired && (
                <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] leading-5 text-amber-900">
                  <p className="font-extrabold">A prescription is required</p>
                  <p className="mt-1">Upload or submit your prescription and wait for a licensed pharmacist to approve it. Checkout will refuse payment without an approved prescription covering this item.</p>
                  <Link href="/pharmacy/prescriptions" className="mt-2 inline-block font-bold underline">Submit a prescription →</Link>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-slate-900">Supplied by</h3>
              <Link href={`/pharmacy/providers/${detail.provider.slug}`} className="mt-2 block text-xs font-bold text-primary-700 hover:underline">
                {detail.provider.name}
              </Link>
              <p className="mt-1 text-[11px] text-slate-600">
                {verificationLabel(detail.provider.verificationLevel)} · Licensed in {detail.provider.country}
              </p>
              <ul className="mt-2 space-y-1 text-[11px] text-slate-600">
                <li>{detail.provider.offersDelivery ? '✅ Delivery available' : '— No delivery recorded'}</li>
                <li>{detail.provider.offersPickup ? '✅ Pickup available' : '— No pickup recorded'}</li>
                <li>{detail.provider.acceptsPrescriptions ? '✅ Accepts prescriptions' : '— Does not accept prescriptions'}</li>
              </ul>
              <p className="mt-3 text-[10px] leading-4 text-slate-500">
                WMPC is the marketplace. The medicine is supplied by the independently licensed provider above; WMPC does not manufacture, prescribe or dispense medicines.
              </p>
            </section>
          </aside>
        </div>
      )}
    </PublicFeaturePage>
  );
}
