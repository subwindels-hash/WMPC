'use client';

import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import AffiliateDashboard from '@/components/affiliate/AffiliateDashboard';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

/**
 * Affiliate programme.
 *
 * Public landing for everyone (the programme is how the marketplace grows),
 * with the signed-in referral workspace rendered only for account holders.
 * Guests never trigger affiliate API calls.
 */
const STEPS: Array<[string, string, string]> = [
  ['1', 'Join free', 'Create an account and explore participating vendors’ affiliate programmes.'],
  ['2', 'Share your links', 'Choose an active vendor programme and create your personal referral link.'],
  ['3', 'Earn on every sale', 'Track qualifying referrals and review approval and payout terms for each programme.'],
];

const TIERS: Array<[string, string, string]> = [
  ['Vendor commission', 'Programme-specific', 'Each participating vendor publishes its own commission rate.'],
  ['Eligible referrals', 'Subject to approval', 'Review each programme’s eligibility and referral approval terms.'],
  ['Payout thresholds', 'Vendor-defined', 'Minimum payout amounts are shown with the programme details.'],
];

const TOOLS: Array<[string, string]> = [
  ['📊', 'Real-time dashboard'],
  ['🔗', 'Tracked referral links'],
  ['🧾', 'Transparent payout ledger'],
  ['📅', 'Programme-specific terms'],
  ['🌍', 'Global traffic support'],
  ['🤝', 'Partner support resources'],
];

export default function AffiliatePage() {
  const isAuthenticated = useIsAuthenticated();

  return (
    <PublicFeaturePage
      path="/affiliate"
      eyebrow="Sell & Grow · Partner programme"
      actions={
        isAuthenticated ? (
          <Link href="/products" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-primary-100">
            Find products to promote
          </Link>
        ) : (
          <>
            <Link href="/register" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-primary-100">
              Join the programme
            </Link>
            <Link href="/login?redirect=%2Faffiliate" className="rounded-lg bg-white/10 px-5 py-2.5 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20">
              Sign in
            </Link>
          </>
        )
      }
    >
      {isAuthenticated ? (
        <section aria-labelledby="affiliate-workspace-heading">
          <div className="mb-4">
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Your workspace</p>
            <h2 id="affiliate-workspace-heading" className="mt-1 text-2xl font-black text-slate-900">Referral performance</h2>
            <p className="mt-1 text-sm text-slate-600">Links, referrals and earnings update as your traffic converts.</p>
          </div>
          <AffiliateDashboard />
        </section>
      ) : (
        <section aria-labelledby="how-it-works-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 id="how-it-works-heading" className="text-2xl font-black text-slate-900">How the programme works</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {STEPS.map(([step, title, copy]) => (
              <div key={step} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-700 text-[11px] font-black text-white">{step}</span>
                <h3 className="mt-3 text-xs font-extrabold text-slate-900">{title}</h3>
                <p className="mt-1 text-[11px] leading-5 text-slate-600">{copy}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="commission-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 id="commission-heading" className="text-2xl font-black text-slate-900">Commission at a glance</h2>
        <p className="mt-1 text-sm text-slate-600">Rates vary by category and vendor. Every rate is shown before you create a link.</p>
        <div className="mt-5 divide-y divide-slate-100">
          {TIERS.map(([category, rate, copy]) => (
            <div key={category} className="flex flex-wrap items-center justify-between gap-2 py-4">
              <div>
                <p className="text-sm font-extrabold text-slate-900">{category}</p>
                <p className="text-[11px] text-slate-600">{copy}</p>
              </div>
              <span className="rounded-full bg-primary-50 px-3 py-1 text-xs font-black text-primary-700">{rate}</span>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="tools-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 id="tools-heading" className="text-2xl font-black text-slate-900">Built for serious partners</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map(([icon, label]) => (
            <div key={label} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              <span aria-hidden="true" className="text-lg">{icon}</span>
              <span className="text-xs font-semibold text-slate-700">{label}</span>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950 px-5 py-4 text-white">
          <div>
            <p className="text-xs font-extrabold">Understand your earnings</p>
            <p className="mt-0.5 text-[11px] text-slate-300">Review your referrals and earnings in your signed-in affiliate workspace.</p>
          </div>
          <Link href={isAuthenticated ? '/affiliate' : '/register'} className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-primary-100">
            {isAuthenticated ? 'View my links' : 'Create a free account'}
          </Link>
        </div>
      </section>
    </PublicFeaturePage>
  );
}
