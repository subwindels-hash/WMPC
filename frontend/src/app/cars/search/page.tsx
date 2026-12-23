'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import api from '@/lib/api';
import VehicleCard from '@/components/cars/VehicleCard';
import { BODY_TYPES, CONDITIONS, COUNTRIES, CURRENCIES, DRIVETRAINS, FUEL_TYPES, TRANSMISSIONS, errorText, gold, input, label, panel, silver, type Vehicle } from '@/components/cars/lib';

const YEARS = Array.from({ length: new Date().getFullYear() + 2 - 1990 }, (_, i) => String(new Date().getFullYear() + 1 - i));
type Field = [key: string, title: string, options?: Array<[string, string]>];
const opts = (values: string[]): Array<[string, string]> => values.map((v) => [v, label(v)]);
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const FIELDS: Field[] = [
  ['q', 'Keyword'], ['make', 'Make'], ['model', 'Model'],
  ['minYear', 'Year from', YEARS.map((y) => [y, y])], ['maxYear', 'Year to', YEARS.map((y) => [y, y])],
  ['currency', 'Price currency', opts(CURRENCIES).map(([v]) => [v, v])], ['minPrice', 'Minimum price'], ['maxPrice', 'Maximum price'],
  ['category', 'Category', [
    ...['Brand New Cars', 'Foreign Used Cars', 'Nigerian Used Cars', 'SUVs & Crossovers', 'Luxury Cars', 'Electric & Hybrid Cars', 'Trucks & Commercial Vehicles', 'Vans & Buses'].map((n): [string, string] => [`automotive-vehicles--${slug(n)}`, n]),
    ...['Brand New Motorcycles', 'Used Motorcycles', 'Electric Motorcycles', 'Scooters', 'Sport Bikes', 'Cruiser Motorcycles', 'Touring Motorcycles', 'Off-Road Motorcycles', 'Tricycles'].map((n): [string, string] => [`motorcycles-bikes--${slug(n)}`, n]),
  ]],
  ['condition', 'Condition', opts(CONDITIONS)], ['bodyType', 'Body type', opts(BODY_TYPES)], ['transmission', 'Transmission', opts(TRANSMISSIONS)],
  ['fuelType', 'Fuel type', opts(FUEL_TYPES)], ['minMileage', 'Mileage from (km)'], ['maxMileage', 'Mileage to (km)'],
  ['country', 'Country', COUNTRIES], ['state', 'State'], ['city', 'City'],
  ['sellerType', 'Seller type', [['INDIVIDUAL', 'Individual seller'], ['DEALERSHIP', 'Dealership']]],
  ['verifiedOnly', 'Verification', [['1', 'Verified sellers only']]],
  ['drivetrain', 'Drivetrain', opts(DRIVETRAINS)], ['availability', 'Availability', opts(['AVAILABLE', 'RESERVED', 'SOLD'])],
  ['customsStatus', 'Customs', [['CLEARED', 'Customs cleared'], ['NOT_CLEARED', 'Not cleared']]],
  ['registrationStatus', 'Registration', [['REGISTERED', 'Registered'], ['UNREGISTERED', 'Unregistered']]],
];
const SORTS: Array<[string, string]> = [['best', 'Best match'], ['featured', 'Featured'], ['newest', 'Newest'], ['price_asc', 'Lowest price'], ['price_desc', 'Highest price'], ['mileage', 'Lowest mileage']];

function Search() {
  const router = useRouter();
  const query = useSearchParams().toString();
  const [form, setForm] = useState<Record<string, string>>({});
  const [items, setItems] = useState<Vehicle[]>([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const params = Object.fromEntries(new URLSearchParams(query));
    setForm(params);
    setLoading(true);
    let current = true;
    api.get('/automotive/vehicles', { params })
      .then((r) => { if (current) { setItems(r.data.data); setMeta(r.data.meta?.pagination ?? { page: 1, totalPages: 1, total: r.data.data.length }); setError(''); } })
      .catch((e) => { if (current) { setItems([]); setError(errorText(e)); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [query]);

  const go = (next: Record<string, string>) => {
    router.push(`/cars/search?${new URLSearchParams(Object.entries(next).filter(([, v]) => v)).toString()}`);
    setOpen(false);
  };
  const filtersFromForm = () => { const next = { ...form }; delete next.page; return next; };

  return (
    <main className="mx-auto grid max-w-7xl gap-5 px-4 py-6 lg:grid-cols-[260px_1fr]">
      <div>
        <button type="button" className={`${silver} w-full lg:hidden`} aria-expanded={open} onClick={() => setOpen(!open)}>Filters</button>
        <form className={`${panel} mt-2 space-y-3 lg:mt-0 lg:block ${open ? 'block' : 'hidden'}`} onSubmit={(e) => { e.preventDefault(); go(filtersFromForm()); }}>
          {FIELDS.map(([key, title, options]) => (
            <label key={key} className="block text-xs font-semibold text-slate-700">
              {title}
              {options ? (
                <select className={input} value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })}>
                  <option value="">Any</option>
                  {form[key] && !options.some(([v]) => v === form[key]) && <option value={form[key]}>{form[key].split(',').map(label).join(' / ')}</option>}
                  {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              ) : (
                <input className={input} inputMode={/Price|Mileage/.test(key) ? 'numeric' : undefined} value={form[key] ?? ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              )}
            </label>
          ))}
          <button className={`${gold} w-full`}>Apply filters</button>
          <button type="button" className={`${silver} w-full`} onClick={() => go({})}>Clear</button>
        </form>
      </div>
      <div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-slate-900">{loading ? 'Searching…' : `${meta.total} vehicle(s)`}</h1>
          <label className="flex items-center gap-2 text-sm text-slate-700">Sort
            <select className={input} value={form.sort ?? 'best'} onChange={(e) => go({ ...filtersFromForm(), sort: e.target.value })}>
              {SORTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </label>
        </div>
        {error && <p role="alert" className={panel}>{error}</p>}
        {!loading && !error && !items.length && <p className={panel}>No vehicles match these filters.</p>}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{items.map((v) => <VehicleCard key={v.id} vehicle={v} />)}</div>
        {meta.totalPages > 1 && (
          <div className="mt-6 flex items-center justify-center gap-3 text-sm">
            <button className={silver} disabled={meta.page <= 1} onClick={() => go({ ...form, page: String(meta.page - 1) })}>Previous</button>
            <span>Page {meta.page} of {meta.totalPages}</span>
            <button className={silver} disabled={meta.page >= meta.totalPages} onClick={() => go({ ...form, page: String(meta.page + 1) })}>Next</button>
          </div>
        )}
      </div>
    </main>
  );
}

export default function CarSearchPage() {
  return <Suspense fallback={<p className="p-10 text-center">Loading…</p>}><Search /></Suspense>;
}
