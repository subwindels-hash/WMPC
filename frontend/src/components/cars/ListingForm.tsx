'use client';

import { useEffect, useState, type FormEvent } from 'react';
import api from '@/lib/api';
import { BODY_TYPES, CONDITIONS, COUNTRIES, CURRENCIES, DRIVETRAINS, FUEL_TYPES, TRANSMISSIONS, errorText, gold, input, label, panel, silver, type Vehicle, type VehicleImage } from './lib';

type Field = { key: string; title: string; required?: boolean; type?: 'number' | 'text' | 'area'; options?: Array<[string, string]> };
const opts = (values: string[]): Array<[string, string]> => values.map((v) => [v, label(v)]);
const FIELDS: Field[] = [
  { key: 'make', title: 'Make', required: true }, { key: 'model', title: 'Model', required: true }, { key: 'trim', title: 'Trim' },
  { key: 'year', title: 'Year', required: true, type: 'number' }, { key: 'price', title: 'Price', required: true, type: 'number' },
  { key: 'currency', title: 'Currency', required: true, options: CURRENCIES.map((c) => [c, c]) },
  { key: 'condition', title: 'Condition', required: true, options: opts(CONDITIONS) },
  { key: 'body_type', title: 'Body type', required: true, options: opts(BODY_TYPES) },
  { key: 'transmission', title: 'Transmission', required: true, options: opts(TRANSMISSIONS) },
  { key: 'fuel_type', title: 'Fuel type', required: true, options: opts(FUEL_TYPES) },
  { key: 'mileage_km', title: 'Mileage (km)', required: true, type: 'number' }, { key: 'color', title: 'Colour', required: true },
  { key: 'country', title: 'Country', required: true, options: COUNTRIES }, { key: 'state', title: 'State' }, { key: 'city', title: 'City', required: true },
  { key: 'vin', title: 'VIN (shown masked to the public)' }, { key: 'engine_size', title: 'Engine size' }, { key: 'interior_color', title: 'Interior colour' },
  { key: 'doors', title: 'Doors', type: 'number' }, { key: 'seats', title: 'Seats', type: 'number' },
  { key: 'drivetrain', title: 'Drivetrain', options: opts(DRIVETRAINS) },
  { key: 'customs_status', title: 'Customs status', options: [['CLEARED', 'Cleared'], ['NOT_CLEARED', 'Not cleared'], ['NOT_APPLICABLE', 'Not applicable']] },
  { key: 'registration_status', title: 'Registration', options: [['REGISTERED', 'Registered'], ['UNREGISTERED', 'Unregistered']] },
  { key: 'description', title: 'Description (at least 20 characters)', required: true, type: 'area' },
  { key: 'accident_history', title: 'Accident history', type: 'area' }, { key: 'service_history', title: 'Service history', type: 'area' },
  { key: 'warranty', title: 'Warranty', type: 'area' }, { key: 'financing_info', title: 'Financing information', type: 'area' },
  { key: 'delivery_options', title: 'Delivery options', type: 'area' }, { key: 'import_notes', title: 'Import / shipping notes', type: 'area' },
];
const NUMBERS = new Set(['year', 'price', 'mileage_km', 'doors', 'seats']);
const NULLABLE = new Set(['doors', 'seats', 'drivetrain', 'customs_status', 'registration_status']);

interface Department { slug: string; children?: Array<{ id: number; slug: string; name: string }> }
const NOT_VEHICLES = /--(car-parts-accessories|vehicle-auctions|motorcycle-parts-accessories)$/;

function useVehicleCategories() {
  const [departments, setDepartments] = useState<Department[]>([]);
  useEffect(() => {
    api.get('/products/categories')
      .then((r) => setDepartments((r.data?.data ?? []).map((d: Department) => ({ ...d, children: d.children?.filter((c) => !NOT_VEHICLES.test(c.slug)) }))))
      .catch(() => setDepartments([]));
  }, []);
  return departments;
}

export default function ListingForm({ vehicle, onDone, onCancel }: { vehicle: Vehicle | null; onDone: () => void; onCancel: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(FIELDS.map((f) => [f.key, String(vehicle?.[f.key] ?? (f.key === 'currency' ? 'NGN' : f.key === 'country' ? 'NG' : ''))])));
  const [images, setImages] = useState<VehicleImage[]>(vehicle?.images ?? []);
  const [shipping, setShipping] = useState(Boolean(vehicle?.international_shipping));
  const [kind, setKind] = useState<VehicleImage['kind']>('EXTERIOR');
  const [error, setError] = useState('');
  const [category, setCategory] = useState(String(vehicle?.category_id ?? ''));
  const departments = useVehicleCategories();
  const motorcycle = values.body_type === 'MOTORCYCLE';
  const choices = departments.find((d) => d.slug === (motorcycle ? 'motorcycles-bikes' : 'automotive-vehicles'))?.children ?? [];
  const [busy, setBusy] = useState(false);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setError('');
    try {
      const added: VehicleImage[] = [];
      for (const file of Array.from(files).slice(0, 36 - images.length)) {
        const data = new FormData();
        data.append('file', file);
        const res = await api.post('/automotive/seller/photos', data, { headers: { 'Content-Type': 'multipart/form-data' } });
        added.push({ url: res.data.data.url, kind });
      }
      setImages((current) => [...current, ...added]);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!images.length) { setError('Add at least one photo.'); return; }
    setBusy(true); setError('');
    const body: Record<string, unknown> = { images, international_shipping: shipping, category_id: category ? Number(category) : null };
    for (const [key, value] of Object.entries(values)) {
      if (NULLABLE.has(key) && value === '') body[key] = null;
      else body[key] = NUMBERS.has(key) ? Number(value) : value;
    }
    try {
      if (vehicle) await api.put(`/automotive/seller/vehicles/${vehicle.id}`, body);
      else await api.post('/automotive/seller/vehicles', body);
      onDone();
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <form onSubmit={save} className={`${panel} mt-4`}>
      <h2 className="text-lg font-bold">{vehicle ? `Edit ${vehicle.title}` : 'Add a vehicle'}</h2>
      {vehicle && <p className="text-xs text-slate-600">Edits to a submitted listing are reviewed again before they go public.</p>}
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block text-xs font-semibold text-slate-700">
          Category *
          <select required={choices.length > 0} className={input} value={choices.some((c) => String(c.id) === category) ? category : ''} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{values.body_type ? 'Select…' : 'Choose a body type first'}</option>
            {values.body_type && choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        {FIELDS.map((f) => (
          <label key={f.key} className={`block text-xs font-semibold text-slate-700 ${f.type === 'area' ? 'sm:col-span-2 lg:col-span-3' : ''}`}>
            {f.title}{f.required ? ' *' : ''}
            {f.options ? (
              <select required={f.required} className={input} value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}>
                <option value="">Select…</option>{f.options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            ) : f.type === 'area' ? (
              <textarea required={f.required} rows={3} className={input} value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
            ) : (
              <input required={f.required} type={f.type ?? 'text'} step={f.key === 'price' ? '0.01' : undefined} className={input} value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
            )}
          </label>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={shipping} onChange={(e) => setShipping(e.target.checked)} /> I can ship internationally</label>
      <fieldset className="mt-3">
        <legend className="text-xs font-semibold">Photos * (JPEG, PNG or WebP; up to 36. 360° frames: add in rotation order)</legend>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <select aria-label="Photo type" className={`${input} !w-auto`} value={kind} onChange={(e) => setKind(e.target.value as VehicleImage['kind'])}>
            <option value="EXTERIOR">Exterior</option><option value="INTERIOR">Interior</option><option value="SPIN">360° frame</option>
          </select>
          <input type="file" aria-label="Upload photos" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} />
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {images.map((img, i) => (
            <figure key={img.url + i} className="w-24 text-center text-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt={`${label(img.kind)} ${i + 1}`} className="h-16 w-24 rounded object-cover" />
              <button type="button" className="underline" onClick={() => setImages(images.filter((_, n) => n !== i))}>Remove</button>
            </figure>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="mt-3 rounded bg-red-50 p-2 text-sm text-red-800">{error}</p>}
      <div className="mt-4 flex gap-2"><button className={gold} disabled={busy}>{busy ? 'Working…' : 'Save listing'}</button><button type="button" className={silver} onClick={onCancel}>Cancel</button></div>
    </form>
  );
}
