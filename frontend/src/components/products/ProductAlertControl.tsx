'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import toast from 'react-hot-toast';

export default function ProductAlertControl({
  productId,
  inStock,
  currentPrice,
  currency = 'NGN',
}: {
  productId: number;
  inStock: boolean;
  currentPrice: number;
  currency?: string;
}) {
  const isAuthenticated = useIsAuthenticated();
  const [notifyRestock, setNotifyRestock] = useState(false);
  const [notifyPriceDrop, setNotifyPriceDrop] = useState(false);
  const [targetPrice, setTargetPrice] = useState('');
  const [showTargetInput, setShowTargetInput] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    api
      .get(`/wishlist/alerts/${productId}`)
      .then((res) => {
        if (cancelled) return;
        const d = res.data?.data;
        if (d) {
          setNotifyRestock(Boolean(d.notifyOnRestock));
          setNotifyPriceDrop(Boolean(d.notifyOnPriceDrop && d.inWishlist));
          if (d.targetPrice != null) setTargetPrice(String(d.targetPrice));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, productId]);

  async function toggleRestockAlert() {
    if (!isAuthenticated) {
      toast.error('Sign in to get instant back-in-stock notifications');
      return;
    }
    setBusy(true);
    try {
      const next = !notifyRestock;
      await api.post('/wishlist/alerts', {
        productId,
        notifyOnRestock: next,
      });
      setNotifyRestock(next);
      toast.success(
        next
          ? 'We will notify you as soon as this item is back in stock!'
          : 'Back-in-stock alert turned off',
      );
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not update stock alert');
    } finally {
      setBusy(false);
    }
  }

  async function savePriceDropAlert() {
    if (!isAuthenticated) {
      toast.error('Sign in to track price drops on this item');
      return;
    }
    setBusy(true);
    try {
      const parsedTarget = targetPrice.trim() ? Number(targetPrice) : null;
      await api.post('/wishlist/alerts', {
        productId,
        notifyOnPriceDrop: true,
        targetPrice: parsedTarget && parsedTarget > 0 ? parsedTarget : null,
      });
      setNotifyPriceDrop(true);
      setShowTargetInput(false);
      toast.success('Price-drop alert enabled! You will be notified when the price drops.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not save price-drop alert');
    } finally {
      setBusy(false);
    }
  }

  async function disablePriceAlert() {
    setBusy(true);
    try {
      await api.post('/wishlist/alerts', {
        productId,
        notifyOnPriceDrop: false,
        targetPrice: null,
      });
      setNotifyPriceDrop(false);
      setTargetPrice('');
      toast('Price-drop alert paused');
    } catch {
      toast.error('Could not update alert');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
      {!inStock && (
        <button
          type="button"
          onClick={toggleRestockAlert}
          disabled={busy}
          className={`w-full rounded-lg px-3 py-2 font-bold transition ${
            notifyRestock
              ? 'border border-emerald-400 bg-emerald-50 text-emerald-900'
              : 'bg-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          {notifyRestock ? '🔔 Back-in-Stock Alert Active' : '🔔 Notify Me When Back in Stock'}
        </button>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-slate-700">
          {notifyPriceDrop ? '📉 Price-drop alert active' : '📉 Track price drops'}
        </span>
        {isAuthenticated ? (
          notifyPriceDrop ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowTargetInput((v) => !v)}
                className="font-semibold text-[#007185] hover:underline"
              >
                Target price
              </button>
              <button
                type="button"
                onClick={disablePriceAlert}
                disabled={busy}
                className="text-rose-600 hover:underline"
              >
                Turn off
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowTargetInput((v) => !v)}
              className="font-semibold text-[#007185] hover:underline"
            >
              Notify on drop
            </button>
          )
        ) : (
          <Link href={`/login?redirect=/products/${productId}`} className="font-semibold text-[#007185] hover:underline">
            Sign in to set alert
          </Link>
        )}
      </div>

      {showTargetInput && isAuthenticated && (
        <div className="flex items-center gap-1.5 pt-1">
          <input
            type="number"
            min="1"
            step="any"
            value={targetPrice}
            onChange={(e) => setTargetPrice(e.target.value)}
            placeholder={`Target (${currency}, optional < ${Math.round(currentPrice)})`}
            className="min-w-0 flex-1 rounded border border-gray-300 bg-white px-2 py-1 text-xs"
          />
          <button
            type="button"
            onClick={savePriceDropAlert}
            disabled={busy}
            className="rounded bg-orange-700 px-2.5 py-1 font-bold text-white hover:bg-orange-800"
          >
            Save
          </button>
        </div>
      )}
    </div>
  );
}
