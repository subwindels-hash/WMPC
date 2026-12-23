'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { useLocalization } from '@/components/localization/LocalizationProvider';
import VehicleCard from '@/components/cars/VehicleCard';
import { COUNTRIES, errorText, gold, input, money, panel, type Seller, type Vehicle } from '@/components/cars/lib';
import { recentIds } from '@/components/cars/recent';

interface Home {
  featured: Vehicle[]; newest: Vehicle[]; affordable: Vehicle[]; luxury: Vehicle[]; electric: Vehicle[]; nearby: Vehicle[];
  dealerships: Seller[]; makes: Array<{ make: string; count: number }>;
  auctions: Array<{ id: number; title: string; price: number; bids: number; endsAt: string; status: string }>;
  features: { auctions: boolean };
}

const CATEGORIES: Array<[string, string]> = [
  ['New Cars', '/cars/search?condition=BRAND_NEW'],
  ['Used Cars', '/cars/search?condition=FOREIGN_USED'],
  ['SUVs & Crossovers', '/cars/search?bodyType=SUV'],
  ['Trucks & Commercial', '/cars/search?bodyType=PICKUP,TRUCK,VAN,BUS'],
  ['Electric & Hybrid', '/cars/search?fuelType=ELECTRIC,HYBRID'],
  ['Luxury Vehicles', '/cars/search?category=automotive-vehicles--luxury-cars'],
  ['Parts & Accessories', '/cars/parts?kind=AUTOMOTIVE'],
  ['Motorcycles', '/cars/search?bodyType=MOTORCYCLE'],
  ['Motorcycle Parts', '/cars/parts?kind=MOTORCYCLE'],
  ['Bicycles', '/cars/parts?type=BICYCLE'],
  ['Vehicle Auctions', '#auctions'],
  ['Dealerships', '#dealerships'],
];

function Section({ title, vehicles, href }: { title: string; vehicles: Vehicle[]; href?: string }) {
  if (!vehicles.length) return null;
  return (
    <section className="mt-10">
      <div className="mb-3 flex items-end justify-between">
        <h2 className="text-xl font-bold text-slate-900">{title}</h2>
        {href && <Link href={href} className="text-sm font-semibold text-slate-700 underline">See all</Link>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{vehicles.slice(0, 4).map((v) => <VehicleCard key={v.id} vehicle={v} />)}</div>
    </section>
  );
}

export default function CarsHome() {
  const router = useRouter();
  const localization = useLocalization();
  const country = localization.country || 'NG';
  const [data, setData] = useState<Home | null>(null);
  const [recent, setRecent] = useState<Vehicle[]>([]);
  const [recommended, setRecommended] = useState<Vehicle[]>([]);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    api.get('/automotive/home', { params: { country } }).then((r) => { setData(r.data.data); setError(''); }).catch((e) => setError(errorText(e)));
  }, [country]);

  useEffect(() => {
    const ids = recentIds();
    if (!ids.length) return;
    api.get('/automotive/vehicles', { params: { ids: ids.join(',') } }).then(async (r) => {
      const seen: Vehicle[] = r.data.data;
      setRecent(seen);
      if (!seen.length) return;
      const more = await api.get('/automotive/vehicles', { params: { bodyType: [...new Set(seen.map((v) => v.body_type))].join(','), availability: 'AVAILABLE' } });
      setRecommended((more.data.data as Vehicle[]).filter((v) => !ids.includes(v.id)));
    }).catch(() => undefined);
  }, []);

  const countryName = COUNTRIES.find(([code]) => code === country)?.[1] ?? country;

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16">
      <header className="mt-6 rounded-2xl border border-[#c9a227]/60 bg-gradient-to-br from-slate-950 via-slate-800 to-slate-600 p-6 text-white sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#e3c565]">WMPC Cars &amp; Vehicles</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-bold sm:text-4xl">Find your next vehicle from reviewed sellers</h1>
        <p className="mt-2 max-w-2xl text-sm text-silver-200">Every listing is reviewed before it goes live. Payments made through WMPC are held until handover is confirmed and reviewed.</p>
        <form className="mt-5 flex max-w-2xl gap-2" onSubmit={(e) => { e.preventDefault(); router.push(`/cars/search?q=${encodeURIComponent(q)}`); }}>
          <input aria-label="Search vehicles" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Make, model or keyword" className={input} />
          <button className={gold}>Search</button>
        </form>
      </header>

      <nav aria-label="Vehicle categories" className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {CATEGORIES.filter(([name]) => name !== 'Vehicle Auctions' || data?.features.auctions !== false).map(([name, href]) => (
          <Link key={name} href={href} className="rounded-lg border border-silver-300 bg-gradient-to-b from-white to-silver-200 px-3 py-3 text-center text-sm font-semibold text-slate-800 hover:border-[#c9a227]">{name}</Link>
        ))}
      </nav>

      {error && <p role="alert" className={`${panel} mt-6 text-slate-700`}>{error}</p>}
      {!data && !error && <p className="py-16 text-center text-slate-500">Loading the showroom…</p>}

      {data && (
        <>
          <Section title="Premium Featured Vehicles" vehicles={data.featured} href="/cars/search?featured=1" />
          <Section title="Newly Listed" vehicles={data.newest} href="/cars/search?sort=newest" />
          <section id="dealerships" className="mt-10">
            <h2 className="mb-3 text-xl font-bold text-slate-900">Verified Dealerships</h2>
            {data.dealerships.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {data.dealerships.map((d) => (
                  <Link key={d.id} href={`/cars/search?sellerId=${d.id}`} className={`${panel} hover:border-[#c9a227]`}>
                    <p className="font-semibold text-slate-900">{d.displayName} <span className="text-[#8a6d12]">✔</span></p>
                    <p className="text-sm text-slate-600">{d.city}, {d.country} · {d.listings} listing(s)</p>
                  </Link>
                ))}
              </div>
            ) : <p className="text-sm text-slate-500">No verified dealerships yet.</p>}
          </section>
          <Section title="Affordable Cars" vehicles={data.affordable} href="/cars/search?maxPrice=15000000&currency=NGN&sort=price_asc" />
          <Section title="Luxury Collection" vehicles={data.luxury} href="/cars/search?minPrice=60000000&currency=NGN" />
          <Section title="Electric & Hybrid Vehicles" vehicles={data.electric} href="/cars/search?fuelType=ELECTRIC,HYBRID" />
          <Section title={`Vehicles Near You (${countryName})`} vehicles={data.nearby} href={`/cars/search?country=${country}`} />
          <Section title="Recently Viewed" vehicles={recent} />
          <Section title="Recommended for You" vehicles={recommended} />
          {data.features.auctions && (
            <section id="auctions" className="mt-10">
              <h2 className="mb-3 text-xl font-bold text-slate-900">Auction Listings</h2>
              {data.auctions.length ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {data.auctions.map((a) => (
                    <Link key={a.id} href={`/auctions/${a.id}`} className={panel}>
                      <p className="font-semibold text-slate-900">{a.title}</p>
                      <p className="text-lg font-bold">{money(a.price)}</p>
                      <p className="text-xs text-slate-600">{a.bids} bid(s) · ends {new Date(a.endsAt).toLocaleString()}</p>
                    </Link>
                  ))}
                </div>
              ) : <p className="text-sm text-slate-500">No vehicle auctions are running right now.</p>}
            </section>
          )}
        </>
      )}
    </main>
  );
}
