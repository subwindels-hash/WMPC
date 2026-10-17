'use client';

import { useEffect, useState, useCallback } from 'react';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira } from '@/lib/constants';

// ---------------------------------------------------------------------------
// External Gift Card Marketplace — customer browse (SEPARATE system).
// Catalog is dynamically retrieved from connected provider(s) via the
// backend sync — no brand is hard-coded here.
// ---------------------------------------------------------------------------

interface Denomination { id: number; amount: string; currency: string; provider_price: string; customer_price: string; is_enabled: boolean }
interface Product {
  id: number; name: string; country: string | null; currency: string; description: string | null;
  image_url: string | null; min_denomination: string; max_denomination: string; discount_pct: string;
  delivery_methods: string[]; brand: { id: number; name: string; logo_url: string | null; category: string | null };
  denominations: Denomination[];
}
interface Facets { countries: string[]; currencies: string[]; categories: string[] }

const currencySymbol: Record<string, string> = { USD: '$', GBP: '£', EUR: '€', NGN: '₦' };
const fmt = (amount: string | number, currency: string) =>
  currency === 'NGN' ? formatNaira(Number(amount)) : `${currencySymbol[currency] ?? ''}${Number(amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

function ExternalGiftCardBrowser() {
  const isAuthenticated = useIsAuthenticated();
  const [products, setProducts] = useState<Product[]>([]);
  const [facets, setFacets] = useState<Facets>({ countries: [], currencies: [], categories: [] });
  const [brands, setBrands] = useState<Array<{ id: number; name: string; category: string | null }>>([]);
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [currency, setCurrency] = useState('');
  const [category, setCategory] = useState('');
  const [brandId, setBrandId] = useState('');
  const [busy, setBusy] = useState(false);
  const [buying, setBuying] = useState<Record<number, boolean>>({});

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const params: Record<string, string> = { limit: '48' };
      if (search) params.search = search;
      if (country) params.country = country;
      if (currency) params.currency = currency;
      if (category) params.category = category;
      if (brandId) params.brandId = brandId;
      const [catalog, facetRes, brandRes] = await Promise.all([
        api.get('/external-gift-cards/catalog', { params }),
        api.get('/external-gift-cards/facets'),
        api.get('/external-gift-cards/brands'),
      ]);
      setProducts(catalog.data?.data?.items ?? []);
      setFacets(facetRes.data?.data ?? { countries: [], currencies: [], categories: [] });
      setBrands(brandRes.data?.data ?? []);
    } catch {
      setProducts([]);
    } finally {
      setBusy(false);
    }
  }, [search, country, currency, category, brandId]);

  useEffect(() => { void load(); }, [load]);

  async function buy(product: Product, amount: number) {
    if (!isAuthenticated) {
      window.location.href = '/login?redirect=%2Fgift-cards%2Fexternal';
      return;
    }
    setBuying((b) => ({ ...b, [product.id]: true }));
    try {
      const key = `egc-buy-${product.id}-${amount}-${Date.now()}`;
      const res = await api.post('/external-gift-cards/orders', {
        productId: product.id,
        denomination: amount,
        idempotencyKey: key,
        deliveryMethod: 'EMAIL',
      });
      toast.success(`Order ${res.data?.data?.order_ref} created — your gift card is in My External Gift Cards 🎁`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message ?? 'Could not place the order');
    } finally {
      setBuying((b) => ({ ...b, [product.id]: false }));
    }
  }

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <div>
        <h2 className="text-2xl font-black text-slate-900">🎁 External gift cards</h2>
        <p className="text-sm text-gray-500 mt-1">
          Gift cards from the world’s leading brands and connected providers — delivered instantly to your account.
        </p>
      </div>

      {!isAuthenticated && (
        <div className="rounded-xl border border-primary-200 bg-primary-50 p-4 text-sm text-primary-900">
          <strong className="font-extrabold">Browse freely — sign in to buy.</strong>{' '}
          <a href="/login?redirect=%2Fgift-cards%2Fexternal" className="font-bold underline">Sign in</a> or{' '}
          <a href="/register" className="font-bold underline">create a free account</a> to purchase and store gift cards securely.
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search brands / products…"
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm min-w-[220px]"
        />
        <select value={brandId} onChange={(e) => setBrandId(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All brands</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All categories</option>
          {facets.categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={country} onChange={(e) => setCountry(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All countries</option>
          {facets.countries.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          <option value="">All currencies</option>
          {facets.currencies.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {busy && <p className="text-sm text-gray-400">Loading catalog…</p>}
      {!busy && products.length === 0 && <p className="text-sm text-gray-500 py-10 text-center">No external gift cards match — try clearing filters or ask an admin to sync the provider catalog.</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {products.map((p) => (
          <div key={p.id} className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center text-xl">🏷️</div>
              <div>
                <h3 className="font-semibold text-sm text-gray-900">{p.name}</h3>
                <p className="text-xs text-gray-500">{p.brand.name}{p.country ? ` · ${p.country}` : ''}</p>
              </div>
            </div>
            <p className="text-xs text-gray-600 line-clamp-2">{p.description ?? 'Gift card'}</p>
            <p className="text-xs text-gray-500">
              Range {fmt(p.min_denomination, p.currency)} – {fmt(p.max_denomination, p.currency)} {p.currency}
            </p>
            {p.discount_pct !== '0.00' && Number(p.discount_pct) > 0 && (
              <p className="text-[11px] text-green-700 bg-green-50 rounded px-2 py-0.5 w-fit">−{p.discount_pct}% provider discount</p>
            )}
            <div className="flex flex-wrap gap-2 mt-auto">
              {p.denominations.slice(0, 4).map((d) => (
                <button
                  key={d.id}
                  disabled={Boolean(buying[p.id])}
                  onClick={() => buy(p, Number(d.amount))}
                  className="text-xs border border-primary-300 text-primary-700 rounded-lg px-2.5 py-1.5 hover:bg-primary-50 disabled:opacity-50"
                >
                  {buying[p.id] ? '…' : fmt(d.customer_price, d.currency)}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-gray-400">Click a price to buy — delivered to My External Gift Cards.</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ExternalGiftCardsPage() {
  return (
    <PublicFeaturePage path="/gift-cards/external">
      <ExternalGiftCardBrowser />
    </PublicFeaturePage>
  );
}
