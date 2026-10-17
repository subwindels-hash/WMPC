'use client';

import Link from 'next/link';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import GiftCardWalletRedemptionPanel from './GiftCardWalletRedemptionPanel';

/**
 * Public gift-card page guard.
 *
 * Guests can browse and buy gift cards, but their personal cards and any
 * wallet redemption surface are private account data: nothing is requested
 * or rendered until the visitor is signed in. This keeps the wallet rule
 * ("only logged-in users see a wallet") true even on public marketing pages.
 */
export default function GiftCardRedemptionGate() {
  const isAuthenticated = useIsAuthenticated();

  if (!isAuthenticated) {
    return (
      <section className="rounded-2xl border border-primary-200 bg-white p-6 shadow-sm sm:flex sm:items-center sm:justify-between">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Your gift cards</p>
          <h2 className="mt-1 text-lg font-extrabold text-slate-900">Sign in to see your cards</h2>
          <p className="mt-1 max-w-xl text-sm text-slate-600">
            Purchased gift cards, balances and redemption are private to your WMPC account. Sign in or create a free
            account to continue.
          </p>
        </div>
        <div className="mt-4 flex shrink-0 gap-2 sm:mt-0">
          <Link href="/login?redirect=/gift-cards" className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700">
            Sign in
          </Link>
          <Link href="/register" className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50">
            Create account
          </Link>
        </div>
      </section>
    );
  }

  return <GiftCardWalletRedemptionPanel />;
}
