'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import { formatNaira } from '@/lib/constants';

interface OwnProduct { id: number; name: string; price: string }
interface Quote { days: number; dailyRate: number; price: number; currency: string }
interface FeaturedRow { id: number; product_id: number; slot: string; start_at: string; end_at: string; paid_amount: string; is_active: boolean; product?: { id: number; name: string } }

/**
 * Session 6 Deep Batch 2 (Step 67) — vendor "boost visibility" panel.
 * The price is quoted AND charged by the server (settings rate card ×
 * window days); the panel never sends an amount — it only shows what the
 * server computed and confirms. Charges hit the vendor's wallet with a
 * ledger row (idempotent per product+window).
 */
export default function BoostProductPanel() {
  const userId = useSelector((state: RootState) => state.auth.user?.id);
  const [products, setProducts] = useState<OwnProduct[]>([]);
  const [featured, setFeatured] = useState<FeaturedRow[]>([]);
  const [productId, setProductId] = useState(0);
  const [days, setDays] = useState(7);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [buying, setBuying] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    if (!userId) return;
    setLoadError('');
    try {
      const [p, f, w] = await Promise.all([
        api.get(`/products?vendorId=${userId}&limit=50`),
        api.get('/monetization/featured'),
        api.get('/wallet'),
      ]);
      if (!Array.isArray(p.data?.data) || !Array.isArray(f.data?.data)) throw new Error('Unexpected boost workspace response');
      setProducts(p.data.data);
      setFeatured(f.data.data);
      const bal = w.data?.data?.balance;
      if (bal !== undefined) setWalletBalance(Number(bal));
    } catch (error: any) {
      setLoadError(error?.response?.data?.error?.message || 'Boost workspace could not be loaded.');
    }
  }, [userId]);

  useEffect(() => { void load(); }, [load]);

  function computeEndAt(d: number): string {
    return new Date(Date.now() + d * 86_400_000).toISOString();
  }

  async function requestQuote(d = days) {
    setLoadingQuote(true);
    setQuote(null);
    try {
      const res = await api.post('/monetization/featured/quote', { endAt: computeEndAt(d) });
      setQuote(res.data.data);
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Could not price that window');
    } finally {
      setLoadingQuote(false);
    }
  }

  useEffect(() => {
    requestQuote(days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  async function buy(e: React.FormEvent) {
    e.preventDefault();
    if (!productId) { toast.error('Pick a product to boost'); return; }
    setBuying(true);
    try {
      const res = await api.post('/monetization/featured', {
        productId,
        endAt: computeEndAt(days),
      });
      const charged = res.data?.data?.charged;
      toast.success(charged ? `Boosted! Charged ${formatNaira(Number(res.data.data.price))} from your wallet` : 'Already boosted for this window (no charge)');
      setFeatured((prev) => [res.data.data.placement, ...prev.filter((x) => x?.product_id !== productId)]);
      const w = await api.get('/wallet').catch(() => null);
      const bal = w?.data?.data?.balance;
      if (bal !== undefined) setWalletBalance(Number(bal));
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Boost purchase failed');
    } finally {
      setBuying(false);
    }
  }

  const mine = featured.filter((f) => products.some((p) => p.id === f.product_id));

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-lg font-semibold">Boost a product (Featured placement)</h2>
          <p className="text-sm text-gray-500">
            Feature a product on the storefront. Server-priced from the platform rate card; charged from your wallet.
          </p>
        </div>
        {walletBalance !== null && (
          <div className="text-sm text-gray-600">Wallet: <span className="font-semibold">{formatNaira(walletBalance)}</span></div>
        )}
      </div>

      {loadError && <div role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{loadError} <button type="button" className="font-semibold underline" onClick={() => void load()}>Retry</button></div>}

      <form onSubmit={buy} className="mt-4 grid md:grid-cols-4 gap-3 items-end">
        <label className="block md:col-span-2">
          <span className="text-sm text-gray-600">Product</span>
          <select
            className="mt-1 w-full border rounded-lg px-3 py-2"
            value={productId}
            onChange={(e) => setProductId(Number(e.target.value))}
          >
            <option value={0}>Select product…</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-sm text-gray-600">Duration</span>
          <select
            className="mt-1 w-full border rounded-lg px-3 py-2"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            {[3, 7, 14, 30].map((d) => <option key={d} value={d}>{d} days</option>)}
          </select>
        </label>
        <div className="flex flex-col gap-2">
          <div className="text-sm">
            {loadingQuote ? 'Pricing…' : quote ? (
              <>
                <span className="font-semibold text-primary-700">{formatNaira(quote.price)}</span>
                <span className="text-gray-500"> · {quote.days} day{quote.days === 1 ? '' : 's'} @ {formatNaira(quote.dailyRate)}/day</span>
              </>
            ) : '—'}
          </div>
          <Button type="submit" disabled={buying || loadingQuote || !productId}>
            {buying ? 'Charging…' : 'Boost now'}
          </Button>
        </div>
      </form>


      {mine.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-gray-700">Your live boosts</h3>
          <div className="mt-2 divide-y border rounded-lg">
            {mine.map((f) => (
              <div key={f.id} className="flex items-center justify-between px-3 py-2 text-sm">
                <span>{f.product?.name ?? `Product #${f.product_id}`}</span>
                <span className="text-gray-500">
                  {f.slot} · until {new Date(f.end_at).toLocaleDateString()} · paid {formatNaira(Number(f.paid_amount))}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
