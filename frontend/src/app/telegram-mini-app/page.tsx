'use client';

/**
 * WMPC Telegram Mini App
 *
 * Rich shopping UI inside Telegram that reuses the existing WMPC storefront
 * surfaces (products, cart, checkout, orders) via the same API — NOT a second
 * frontend architecture. Session is established by verifying Telegram
 * WebApp initData on the backend (HMAC), never by trusting client user ids.
 */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useDispatch } from 'react-redux';
import api from '@/lib/api';
import { addToCart as addItemToCart } from '@/store/cartSlice';

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData: string;
        initDataUnsafe?: { user?: { id: number; first_name?: string }; start_param?: string };
        ready: () => void;
        expand: () => void;
        themeParams?: Record<string, string>;
        MainButton?: { text: string; show: () => void; hide: () => void; onClick: (cb: () => void) => void };
        openLink?: (url: string) => void;
        close?: () => void;
      };
    };
  }
}

interface MiniSession {
  telegramUserId: string;
  userId: number;
  provisional: boolean;
  verified: boolean;
  miniAppUrl?: string;
  features: Record<string, boolean>;
  startParam?: string;
}

interface ProductCard {
  id: number;
  name: string;
  price: number;
  currency?: string;
  images?: unknown;
  vendorId?: number;
  vendorName?: string;
  slug?: string;
  stock?: number;
}

function coverImage(images: unknown): string | null {
  if (Array.isArray(images) && images.length) {
    const first = images[0];
    if (typeof first === 'string') return first;
    if (first && typeof first === 'object' && 'url' in (first as object)) return String((first as any).url);
  }
  return null;
}

export default function TelegramMiniAppPage() {
  const dispatch = useDispatch();
  const [session, setSession] = useState<MiniSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [products, setProducts] = useState<ProductCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'home' | 'search' | 'cart' | 'orders' | 'account'>('home');
  const [cartNote, setCartNote] = useState<string | null>(null);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Load Telegram WebApp script if present
      if (typeof window !== 'undefined' && !window.Telegram?.WebApp) {
        await new Promise<void>((resolve) => {
          const s = document.createElement('script');
          s.src = 'https://telegram.org/js/telegram-web-app.js';
          s.onload = () => resolve();
          s.onerror = () => resolve();
          document.head.appendChild(s);
          setTimeout(() => resolve(), 1500);
        });
      }
      const tg = window.Telegram?.WebApp;
      tg?.ready?.();
      tg?.expand?.();

      const initData = tg?.initData || '';
      if (!initData) {
        // Dev / desktop browser preview — limited mode without verified session
        setSession(null);
        setError('Open this Mini App from the WMPC Telegram bot for a verified session. Preview mode only.');
        setLoading(false);
        return;
      }

      const res = await api.post('/telegram/mini-app/session', { initData });
      setSession(res.data.data);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Could not verify Telegram session');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  async function search(query?: string) {
    const term = (query ?? q).trim();
    if (!term) return;
    try {
      const res = await api.get('/search', { params: { q: term, limit: 12 } }).catch(() =>
        api.get('/products', { params: { q: term, limit: 12 } })
      );
      const items = res.data?.data?.items ?? res.data?.data?.products ?? res.data?.data ?? [];
      setProducts(
        (Array.isArray(items) ? items : []).map((p: any) => ({
          id: p.id,
          name: p.name,
          price: Number(p.price ?? p.sale_price ?? 0),
          currency: p.currency ?? 'NGN',
          images: p.images,
          vendorId: p.vendor_id ?? p.vendorId ?? p.vendor?.id,
          vendorName: p.vendor?.vendor_profile?.business_name ?? p.vendorName,
          slug: p.slug,
          stock: p.stock,
        }))
      );
      setTab('search');
    } catch {
      setProducts([]);
    }
  }

  function addToCart(product: ProductCard) {
    // There is no customer-facing cart REST API: `/cart` and `/cart/items` do
    // not exist (the only cart endpoints are the service-credentialed WINDELS
    // M2M gateway, which a browser cannot call). This used to POST to both,
    // swallow the 404s, and show "Sign in / link account to sync cart" — a
    // misleading message for a bug that had nothing to do with sign-in, and
    // the item was never added anywhere.
    //
    // The real WMPC cart is the Redux slice persisted to localStorage, which
    // is exactly what the web storefront uses, so dispatching to it genuinely
    // shares the cart with the web app on this device.
    if (!product.vendorId) {
      setCartNote('This product is missing vendor information and cannot be added.');
      setTimeout(() => setCartNote(null), 3000);
      return;
    }
    dispatch(
      addItemToCart({
        productId: product.id,
        vendorId: product.vendorId,
        vendorName: product.vendorName ?? 'Vendor',
        name: product.name,
        slug: product.slug,
        price: product.price,
        image: coverImage(product.images) ?? undefined,
        maxStock: product.stock,
        quantity: 1,
      })
    );
    setCartNote(`Added ${product.name} to your WMPC cart.`);
    setTimeout(() => setCartNote(null), 3000);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-600 text-sm">
        Connecting to WMPC…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 pb-20">
      <header className="sticky top-[var(--wmpc-announcement-height)] z-10 bg-white border-b px-4 py-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-bold text-base">🛍 WMPC</div>
            <div className="text-[11px] text-gray-500">Telegram Mini App · same marketplace</div>
          </div>
          {session && (
            <div className="text-[11px] text-right">
              <div className={session.verified ? 'text-green-700' : 'text-amber-600'}>
                {session.verified ? 'Linked ✅' : 'Provisional'}
              </div>
              <div className="text-gray-400">tg:{session.telegramUserId}</div>
            </div>
          )}
        </div>
        {error && <div className="mt-2 text-xs text-amber-700 bg-amber-50 rounded p-2">{error}</div>}
        {cartNote && <div className="mt-2 text-xs text-green-700 bg-green-50 rounded p-2">{cartNote}</div>}
      </header>

      <main className="px-4 py-4 space-y-4 max-w-lg mx-auto">
        {tab === 'home' && (
          <>
            <section className="rounded-xl border border-[#9CA3AF] bg-[#C0C0C0] bg-[linear-gradient(135deg,#E5E7EB_0%,#C0C0C0_52%,#A8B0BA_100%)] p-4 text-[#1F2937]">
              <h1 className="text-lg font-semibold">Shop WMPC inside Telegram</h1>
              <p className="mt-1 text-xs text-[#4B5563]">
                One catalog · one cart · one checkout · one payment engine. Not a separate marketplace.
              </p>
            </section>
            <div className="flex gap-2">
              <input
                className="flex-1 border rounded-lg px-3 py-2 text-sm"
                placeholder="Search phones, shoes, laptops…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && search()}
              />
              <button
                type="button"
                onClick={() => search()}
                className="px-4 py-2 rounded-lg bg-sky-600 text-white text-sm font-medium"
              >
                Search
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { t: '🔥 Deals', q: 'sale discount' },
                { t: '📱 Phones', q: 'phones' },
                { t: '💻 Laptops', q: 'laptops' },
                { t: '👟 Shoes', q: 'shoes' },
              ].map((c) => (
                <button
                  key={c.t}
                  type="button"
                  onClick={() => {
                    setQ(c.q);
                    search(c.q);
                  }}
                  className="p-3 rounded-lg border bg-white text-sm font-medium text-left"
                >
                  {c.t}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500">
              Full storefront also available on web. Cart syncs when your Telegram account is linked to WMPC.
            </p>
          </>
        )}

        {tab === 'search' && (
          <section className="space-y-3">
            <div className="flex gap-2">
              <input
                className="flex-1 border rounded-lg px-3 py-2 text-sm"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && search()}
              />
              <button type="button" onClick={() => search()} className="px-3 py-2 rounded-lg bg-sky-600 text-white text-sm">
                Go
              </button>
            </div>
            {products.length === 0 && <div className="text-sm text-gray-500">No products yet — try a search.</div>}
            <div className="space-y-2">
              {products.map((p) => {
                const img = coverImage(p.images);
                return (
                  <div key={p.id} className="flex gap-3 p-3 rounded-lg border bg-white">
                    <div className="w-16 h-16 rounded bg-gray-100 overflow-hidden shrink-0">
                      {img ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={img} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-300 text-xs">N/A</div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{p.name}</div>
                      <div className="text-sm text-sky-700 font-semibold">
                        ₦{Number(p.price).toLocaleString('en-NG')}
                      </div>
                      <div className="text-[11px] text-gray-500">{p.vendorName ?? 'WMPC Store'}</div>
                      <div className="mt-1 flex gap-2">
                        <button
                          type="button"
                          onClick={() => addToCart(p)}
                          className="text-[11px] px-2 py-1 rounded bg-sky-50 text-sky-800 border border-sky-100"
                        >
                          Add to cart
                        </button>
                        <button
                          type="button"
                          onClick={() => { addToCart(p); window.location.href = '/checkout'; }}
                          className="text-[11px] px-2 py-1 rounded bg-sky-700 text-white"
                        >
                          Buy now
                        </button>
                        <Link href={`/products/${p.id}`} className="text-[11px] px-2 py-1 rounded bg-gray-50 border">
                          View
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'cart' && (
          <section className="space-y-3">
            <h2 className="font-semibold">Your WMPC cart</h2>
            <p className="text-sm text-gray-600">
              This Mini App uses the <strong>same CartSession</strong> as web and mobile. Open the full cart to
              adjust quantities, shipping and checkout.
            </p>
            <Link href="/cart" className="inline-block px-4 py-2 rounded-lg bg-sky-600 text-white text-sm">
              Open full cart
            </Link>
            <Link href="/checkout" className="inline-block ml-2 px-4 py-2 rounded-lg border text-sm">
              Checkout
            </Link>
          </section>
        )}

        {tab === 'orders' && (
          <section className="space-y-3">
            <h2 className="font-semibold">Orders</h2>
            <p className="text-sm text-gray-600">Track orders from the authoritative WMPC order system.</p>
            <Link href="/orders" className="inline-block px-4 py-2 rounded-lg bg-sky-600 text-white text-sm">
              My orders
            </Link>
          </section>
        )}

        {tab === 'account' && (
          <section className="space-y-3">
            <h2 className="font-semibold">Account</h2>
            {session ? (
              <div className="text-sm space-y-1">
                <div>WMPC user id: {session.userId}</div>
                <div>Status: {session.verified ? 'Verified & linked' : 'Provisional (link via bot /link)'}</div>
                <div className="text-xs text-gray-500">
                  Wallet, wishlist, notifications and KYC remain on the main WMPC account — never duplicated here.
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-600">No verified Telegram session. Open from the bot.</p>
            )}
            <Link href="/account/link-telegram" className="inline-block text-sm text-sky-700 underline">
              Link Telegram ↔ WMPC
            </Link>
          </section>
        )}
      </main>

      <nav className="fixed bottom-0 inset-x-0 bg-white border-t flex justify-around py-2 text-[11px]">
        {(
          [
            ['home', 'Home'],
            ['search', 'Search'],
            ['cart', 'Cart'],
            ['orders', 'Orders'],
            ['account', 'Account'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-2 py-1 ${tab === id ? 'text-sky-700 font-semibold' : 'text-gray-500'}`}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
