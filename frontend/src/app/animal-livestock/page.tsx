'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import Link from 'next/link';
import ProductActions from '@/components/products/ProductActions';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import LocalizedPrice from '@/components/localization/LocalizedPrice';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import SmartImage from '@/components/ui/SmartImage';

const CATEGORIES = ['LIVESTOCK', 'POULTRY', 'BIRDS', 'FISH_AQUACULTURE', 'RABBITS', 'GOATS', 'SHEEP', 'CATTLE', 'OTHER'];
const FULFILLMENT = ['VENDOR_PICKUP', 'CUSTOMER_PICKUP', 'FARM_COLLECTION', 'APPROVED_ANIMAL_TRANSPORT', 'SPECIALIZED_DELIVERY'];

export default function AnimalLivestockPage() {
  const authenticated = useIsAuthenticated();
  const role = useSelector((state: RootState) => state.auth.user?.roleName);
  const canSell = authenticated && (role === 'VENDOR' || role === 'SUPER_ADMIN');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [breed, setBreed] = useState('');
  const [sex, setSex] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [pickup, setPickup] = useState(true);
  const [delivery, setDelivery] = useState(false);
  const [docs, setDocs] = useState(false);

  const params = useMemo(() => ({
    q: q || undefined,
    category: category || undefined,
    breed: breed || undefined,
    sex: sex || undefined,
    minPrice: minPrice ? Number(minPrice) : undefined,
    maxPrice: maxPrice ? Number(maxPrice) : undefined,
    pickupAvailable: pickup,
    deliveryAvailable: delivery,
    documentsAvailable: docs,
    limit: 24,
  }), [q, category, breed, sex, minPrice, maxPrice, pickup, delivery, docs]);

  useEffect(() => {
    setLoading(true);
    api.get('/animal-marketplace/listings', { params })
      .then((res) => setItems(res.data?.data ?? []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [params]);

  return (
    <PublicFeaturePage path="/animal-livestock">
        <div className="space-y-6">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
            <h2 className="text-2xl font-bold text-emerald-950">Animal &amp; Livestock Marketplace</h2>
            <p className="mt-1 text-sm text-emerald-800">
              Explore permitted listings, review seller documentation and arrange checkout and fulfilment through WMPC.
              Health and certification records are vendor-provided unless marked WMPC/admin verified.
            </p>
            <div className="mt-4 flex gap-3">
              <Link href={canSell ? '/vendor/products/new' : '/sell'} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">{canSell ? 'Create animal listing' : 'Sell on WMPC'}</Link>
              {authenticated && role === 'SUPER_ADMIN' && <Link href="/dashboard/admin/animal-livestock" className="rounded-lg border border-emerald-700 px-4 py-2 text-sm font-semibold text-emerald-800">Super Admin controls</Link>}
            </div>
          </div>

          <div className="grid gap-3 rounded-xl border bg-white p-4 md:grid-cols-4">
            <input aria-label="Search animal listings" className="border rounded p-2" placeholder="Search goats, cattle, breed..." value={q} onChange={(e) => setQ(e.target.value)} />
            <select aria-label="Animal category" className="border rounded p-2" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
            </select>
            <input aria-label="Breed" className="border rounded p-2" placeholder="Breed" value={breed} onChange={(e) => setBreed(e.target.value)} />
            <select aria-label="Animal sex" className="border rounded p-2" value={sex} onChange={(e) => setSex(e.target.value)}>
              <option value="">Any sex</option><option>MALE</option><option>FEMALE</option><option>UNKNOWN</option>
            </select>
            <input aria-label="Minimum listing price" min="0" type="number" className="border rounded p-2" placeholder="Min price" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
            <input aria-label="Maximum listing price" min="0" type="number" className="border rounded p-2" placeholder="Max price" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pickup} onChange={(e) => setPickup(e.target.checked)} /> Pickup/farm collection</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={delivery} onChange={(e) => setDelivery(e.target.checked)} /> Approved transport</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={docs} onChange={(e) => setDocs(e.target.checked)} /> Documentation available</label>
          </div>

          {loading ? <p className="text-gray-500">Loading animal listings…</p> : items.length === 0 ? (
            <div className="rounded-xl border bg-white p-10 text-center text-gray-500">No permitted animal listings found.</div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((p) => {
                const a = p.animal_extension ?? {};
                const images = p.images?.images ?? [];
                return (
                  <div key={p.id} className="rounded-2xl border bg-white p-4 shadow-sm">
                    <div className="aspect-video rounded-xl bg-gray-100 mb-3 overflow-hidden">
                      {images[0] ? <SmartImage src={images[0]} alt={p.name} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-4xl">🐄</div>}
                    </div>
                    <div className="text-xs text-emerald-700 font-semibold">{a.animal_category?.replace(/_/g, ' ')} • {a.species || 'Species unavailable'}</div>
                    <h3 className="font-bold text-gray-950">{p.name}</h3>
                    <p className="text-sm text-gray-500">{a.breed ? `${a.breed} • ` : ''}{a.sex || 'Sex unavailable'} • {a.age_value != null ? `${a.age_value} ${a.age_unit}` : 'Age unavailable'}</p>
                    <p className="mt-2 text-lg font-bold text-emerald-800"><LocalizedPrice amount={Number(p.price)} /> <span className="text-xs font-normal text-gray-500">per {a.pricing_unit || 'HEAD'}</span></p>
                    <div className="mt-2 flex flex-wrap gap-1 text-[10px]">
                      {a.fulfillment_options?.map((f: string) => <span key={f} className="rounded-full bg-gray-100 px-2 py-0.5">{f.replace(/_/g, ' ')}</span>)}
                      {a.documents_provided?.length ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Vendor documents</span> : null}
                      {a.verification_status === 'VERIFIED' ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-green-800">WMPC verified</span> : null}
                    </div>
                    <ProductReactionButtons product={p} className="mt-3" />
                    <div className="mt-4">
                      <ProductActions product={p} layout="card" />
                    </div>
                    <Link href={`/products/${p.id}`} className="mt-2 inline-block text-xs font-semibold text-emerald-800 hover:underline">View full listing</Link>
                  </div>
                );
              })}
            </div>
          )}
          <div className="text-xs text-gray-500">Supported fulfillment methods: {FULFILLMENT.join(', ').replace(/_/g, ' ')}.</div>
        </div>
    </PublicFeaturePage>
  );
}
