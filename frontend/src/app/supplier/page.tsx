'use client';

import { useCallback, useState, type FormEvent } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { exact, gold, input, panel, silver } from '@/components/cars/lib';
import { useAction } from '@/components/cars/useAction';
import Feedback from '@/components/cars/Feedback';
import { countryName, label, saveDocument, toList, type Profile, type SupplierDoc, type SupplierType, type Terms, type TypeRule } from '@/components/suppliers/lib';

interface Overview { profile: Profile | null; documents: SupplierDoc[]; missing: string[]; listings: Record<string, number>; rules: Record<SupplierType, TypeRule> }
interface Listing { id: number; name: string; sku: string | null; status: string; stock: number; price: string; wholesale_price: string | null; min_order_qty: number; currency: string; terms: Terms | null }

const DOC_TYPES = ['REGISTRATION_CERTIFICATE', 'TAX_DOCUMENT', 'FACTORY_PHOTO', 'BRAND_PROOF', 'PRODUCT_CERTIFICATE', 'INSPECTION_REPORT', 'OTHER'];
const STATUS_TEXT: Record<string, string> = {
  PENDING_VERIFICATION: 'Waiting for the marketplace to start checking your application.',
  UNDER_REVIEW: 'The marketplace is checking your business.',
  VERIFIED: 'Verified. Approved listings are on sale.',
  REJECTED: 'Not approved. Correct the details and submit again.',
  SUSPENDED: 'Suspended. Your listings are off sale.',
  RESTRICTED: 'Restricted. Current listings stay on sale but new ones cannot be published.',
};
const TOOLS: Array<[string, string]> = [
  ['Add a product', '/vendor/products/new'], ['Catalogue', '/vendor/products'], ['Inventory', '/vendor/products/inventory'],
  ['Bulk import', '/vendor/products/bulk'], ['Orders, fulfilment and tracking', '/vendor/fulfillment'], ['Store, revenue and payouts', '/dashboard/vendor'],
  ['Analytics', '/vendor/analytics'], ['Messages', '/messages'], ['Returns', '/returns'],
];

const field = (name: string, title: string, value: string | null | undefined, extra: Record<string, unknown> = {}) => (
  <label className="block text-sm font-medium">{title}<input name={name} defaultValue={value ?? ''} className={`${input} mt-1`} {...extra} /></label>
);
const area = (name: string, title: string, value: string | null | undefined, extra: Record<string, unknown> = {}) => (
  <label className="block text-sm font-medium sm:col-span-2">{title}<textarea name={name} defaultValue={value ?? ''} rows={3} className={`${input} mt-1`} {...extra} /></label>
);
const optional = (value: string) => value.trim() || undefined;

function SupplierHub() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [chosenType, setChosenType] = useState<SupplierType | ''>('');
  const load = useCallback(async () => {
    const data = (await api.get('/suppliers/me')).data.data as Overview;
    setOverview(data);
    if (data.profile) setListings((await api.get('/suppliers/me/listings')).data.data);
  }, []);
  const { error, notice, busy, act } = useAction(load);

  if (!overview) return <main className="p-4"><Feedback error={error} notice={notice} /><p className="text-sm">Loading…</p></main>;
  const { profile, documents, missing, rules } = overview;
  const type: SupplierType = (chosenType || profile?.supplier_type) ?? 'MANUFACTURER';
  const locked = !!profile && !['PENDING_VERIFICATION', 'REJECTED'].includes(profile.status);
  const canSubmit = !!profile && (profile.status === 'REJECTED' || (profile.status === 'PENDING_VERIFICATION' && !profile.submitted_at));

  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    void act(() => api.put('/suppliers/me', {
      supplierType: locked ? profile!.supplier_type : f.supplierType,
      businessName: locked ? profile!.business_name : f.businessName,
      country: locked ? profile!.country : f.country,
      registrationNumber: locked ? profile!.registration_number : f.registrationNumber,
      taxId: locked ? profile!.tax_id ?? undefined : optional(f.taxId),
      address: f.address, website: optional(f.website), businessEmail: f.businessEmail, businessPhone: f.businessPhone,
      representativeName: f.representativeName, representativeTitle: optional(f.representativeTitle),
      manufacturingCategories: toList(f.manufacturingCategories ?? ''), productCategories: toList(f.productCategories),
      capabilities: optional(f.capabilities ?? ''), exportExperience: optional(f.exportExperience),
      shippingCapabilities: optional(f.shippingCapabilities), paymentMethods: toList(f.paymentMethods),
    }), 'Details saved');
  };
  const upload = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const file = (form.elements.namedItem('file') as HTMLInputElement).files?.[0];
    const docType = (form.elements.namedItem('docType') as HTMLSelectElement).value;
    if (!file) return;
    void act(() => api.post('/suppliers/me/documents', file, { params: { docType, fileName: file.name }, headers: { 'Content-Type': file.type } }), 'Uploaded')
      .then((ok) => ok && form.reset());
  };
  const saveTerms = (e: FormEvent<HTMLFormElement>, productId: number) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    void act(() => api.put(`/suppliers/me/listings/${productId}`, {
      leadTimeDays: Number(f.leadTimeDays), dispatchDays: Number(f.dispatchDays), hsCode: optional(f.hsCode),
      certifications: toList(f.certifications), shipTo: toList(f.shipTo), returnTerms: f.returnTerms,
    }), 'Trade terms saved');
  };

  return (
    <main className="space-y-6 p-4">
      <header>
        <h1 className="text-2xl font-bold">Supplier centre</h1>
        <p className="text-sm text-slate-600">For manufacturers, wholesalers, distributors, dropshippers, importers and brand owners.</p>
      </header>
      <Feedback error={error} notice={notice} />

      {profile && (
        <section className={panel} aria-label="Verification status">
          <p className="font-semibold">{profile.business_name} · {countryName(profile.country)} · {label(profile.status)}</p>
          <p className="text-sm">{profile.status === 'PENDING_VERIFICATION' && !profile.submitted_at ? 'Not submitted yet. Complete the details and documents, then submit.' : STATUS_TEXT[profile.status]}</p>
          {profile.status_reason && <p className="text-sm text-red-700">Reason: {profile.status_reason}</p>}
          {canSubmit && missing.length > 0 && <p className="mt-1 text-sm">Still needed: {missing.map(label).join(', ')}</p>}
          {canSubmit && <button className={`${gold} mt-2`} disabled={busy || missing.length > 0} onClick={() => act(() => api.post('/suppliers/me/submit'), 'Submitted for verification')}>Submit for verification</button>}
          {Object.keys(overview.listings).length > 0 && <p className="mt-2 text-xs text-slate-600">Listings: {Object.entries(overview.listings).map(([k, v]) => `${v} ${label(k).toLowerCase()}`).join(' · ')}</p>}
          <nav className="mt-3 flex flex-wrap gap-2" aria-label="Seller tools">{TOOLS.map(([title, href]) => <Link key={href} href={href} className={silver}>{title}</Link>)}</nav>
        </section>
      )}

      <section>
        <h2 className="text-lg font-bold">{profile ? 'Business details' : 'Register your business'}</h2>
        {locked && <p className="text-sm text-slate-600">Type, name, country and registration numbers are locked once review starts.</p>}
        <form key={profile?.id ?? 'new'} onSubmit={save} className={`${panel} mt-2 grid gap-3 sm:grid-cols-2`}>
          <label className="block text-sm font-medium">Supplier type
            <select name="supplierType" className={`${input} mt-1`} value={type} disabled={locked} onChange={(e) => setChosenType(e.target.value as SupplierType)}>
              {Object.keys(rules).map((t) => <option key={t} value={t}>{label(t)}</option>)}
            </select>
          </label>
          {field('businessName', 'Business name', profile?.business_name, { required: true, disabled: locked })}
          {field('country', 'Country code (e.g. CN, NG)', profile?.country, { required: true, disabled: locked, maxLength: 2, pattern: '[A-Za-z]{2}' })}
          {field('registrationNumber', 'Company registration number', profile?.registration_number, { required: true, disabled: locked })}
          {field('taxId', 'Tax identification', profile?.tax_id, { disabled: locked })}
          {field('address', 'Business address', profile?.address, { required: true, minLength: 5 })}
          {field('website', 'Website', profile?.website, { type: 'url', placeholder: 'https://' })}
          {field('businessEmail', 'Business email', profile?.business_email, { type: 'email', required: true })}
          {field('businessPhone', 'Business phone', profile?.business_phone, { required: true })}
          {field('representativeName', 'Authorised representative', profile?.representative_name, { required: true })}
          {field('representativeTitle', 'Representative’s role', profile?.representative_title)}
          {type === 'MANUFACTURER' && field('manufacturingCategories', 'Manufacturing categories (comma separated)', profile?.manufacturing_categories.join(', '))}
          {field('productCategories', 'Product categories (comma separated)', profile?.product_categories.join(', '))}
          {field('paymentMethods', 'Accepted payment methods (comma separated)', profile?.payment_methods.join(', '))}
          {type === 'MANUFACTURER' && area('capabilities', 'Production capabilities', profile?.capabilities)}
          {area('exportExperience', 'Export experience', profile?.export_experience)}
          {area('shippingCapabilities', 'Shipping capabilities', profile?.shipping_capabilities)}
          <div className="sm:col-span-2"><button className={gold} disabled={busy}>{profile ? 'Save details' : 'Save and continue'}</button></div>
        </form>
      </section>

      {profile && (
        <section>
          <h2 className="text-lg font-bold">Verification documents</h2>
          <p className="text-sm text-slate-600">Required: {rules[profile.supplier_type].documents.map(label).join(', ')}. PDF, JPEG or PNG up to 8 MB. Only you and marketplace staff can open them.</p>
          <form onSubmit={upload} className={`${panel} mt-2 flex flex-wrap items-end gap-2`}>
            <label className="text-sm">Type<select name="docType" className={`${input} mt-1`}>{DOC_TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select></label>
            <label className="text-sm">File<input name="file" type="file" required accept="application/pdf,image/jpeg,image/png" className={`${input} mt-1`} /></label>
            <button className={silver} disabled={busy}>Upload</button>
          </form>
          <ul className="mt-2 space-y-1 text-sm">
            {documents.map((d) => (
              <li key={d.id}>{label(d.doc_type)} · <button className="underline" onClick={() => act(() => saveDocument(`/suppliers/me/documents/${d.id}/download`, d.file_name), 'Downloaded')}>{d.file_name}</button> · {label(d.status)}</li>
            ))}
          </ul>
        </section>
      )}

      {profile && (
        <section>
          <h2 className="text-lg font-bold">Listings and trade terms</h2>
          <p className="text-sm text-slate-600">Photos, video, price, wholesale price, minimum order, variations, weight and stock are set in the product editor. Add trade terms here to send a listing for approval.</p>
          {listings.length === 0 && <p className="mt-2 text-sm">No products yet. <Link className="underline" href="/vendor/products/new">Add one</Link>.</p>}
          {listings.map((p) => (
            <details key={p.id} className={`${panel} mt-2 text-sm`}>
              <summary className="cursor-pointer">
                <span className="font-semibold">{p.name}</span> · {label(p.status)} · {exact(p.price, p.currency)} · {p.stock} in stock · minimum {p.min_order_qty}
                {p.wholesale_price && ` · wholesale ${exact(p.wholesale_price, p.currency)}`}{!p.terms && ' · trade terms needed'}
              </summary>
              <form key={p.terms ? 'saved' : 'new'} onSubmit={(e) => saveTerms(e, p.id)} className="mt-3 grid gap-3 sm:grid-cols-2">
                {field('leadTimeDays', 'Production lead time (days)', p.terms ? String(p.terms.lead_time_days) : '', { type: 'number', min: 0, max: 365, required: true })}
                {field('dispatchDays', 'Dispatch time (days)', p.terms ? String(p.terms.dispatch_days) : '', { type: 'number', min: 0, max: 90, required: true })}
                {field('hsCode', 'HS code', p.terms?.hs_code)}
                {field('certifications', 'Certifications (comma separated)', p.terms?.certifications.join(', '))}
                {field('shipTo', 'Ships to (country codes; blank = no restriction)', p.terms?.ship_to.join(', '), { placeholder: 'NG, GH' })}
                {area('returnTerms', 'Return terms', p.terms?.return_terms, { required: true, minLength: 5 })}
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  <button className={gold} disabled={busy}>Save terms</button>
                  <Link className={silver} href={`/vendor/products/${p.id}/edit`}>Edit product</Link>
                </div>
              </form>
            </details>
          ))}
        </section>
      )}
    </main>
  );
}

export default function SupplierPage() {
  return <ProtectedRoute allowedRoles={['VENDOR']}><DashboardLayout><SupplierHub /></DashboardLayout></ProtectedRoute>;
}
