'use client';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import SubscriptionBoxManager from '@/components/subscriptions/SubscriptionBoxManager';

/**
 * Vendor Subscription Commerce page.
 *
 * Hero uses a true metallic gold foil gradient (deep antique gold → brand
 * gold → bright highlight → gold → dark gold) with a subtle diagonal
 * shimmer overlay and a thin gold inner ring, so the background reads as
 * genuine gold rather than flat yellow/orange. Text is a dark espresso
 * brown (#2b1f06) for high contrast against the light-gold highlight.
 */
export default function SubscriptionCommercePage() {
  const goldFoil =
    'linear-gradient(135deg,#7a5a06 0%,#a87910 10%,#c99a1d 22%,#e9c957 36%,#fbe9a3 48%,#f0d073 58%,#d4af37 70%,#a87910 84%,#6a4c04 100%)';

  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-0">
          {/* Gold hero */}
          <section
            className="relative overflow-hidden rounded-t-2xl px-6 py-8 text-[#2b1f06] shadow-lg shadow-amber-900/30"
            style={{ background: goldFoil }}
          >
            {/* Diagonal shimmer highlight */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(115deg, transparent 20%, rgba(255,255,255,0.35) 38%, rgba(255,255,255,0.08) 48%, transparent 60%)',
              }}
            />
            {/* Inner thin gold ring */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-1 rounded-xl ring-1 ring-[#f7e084]/50"
            />

            <div className="relative flex items-center gap-3">
              <span
                aria-hidden="true"
                className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#2b1f06] text-2xl text-[#f7e084] ring-2 ring-[#f7e084]/60 shadow-md"
              >
                ♛
              </span>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#4a3406]">
                  Vendor · Recurring revenue
                </p>
                <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
                  Subscription commerce
                </h1>
              </div>
            </div>
            <p className="relative mt-3 max-w-2xl text-sm leading-6 text-[#3b2a05]">
              Run subscription boxes and recurring product programmes with predictable revenue.
              Curate weekly, monthly, quarterly or annual boxes and bill subscribers automatically.
            </p>
            <div className="relative mt-4 flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-wider">
              <span className="rounded-full bg-[#2b1f06]/10 px-3 py-1 text-[#2b1f06] ring-1 ring-[#2b1f06]/25 backdrop-blur-sm">
                🔁 Recurring billing
              </span>
              <span className="rounded-full bg-[#2b1f06]/10 px-3 py-1 text-[#2b1f06] ring-1 ring-[#2b1f06]/25 backdrop-blur-sm">
                📦 Curated boxes
              </span>
              <span className="rounded-full bg-[#2b1f06]/10 px-3 py-1 text-[#2b1f06] ring-1 ring-[#2b1f06]/25 backdrop-blur-sm">
                💰 Predictable revenue
              </span>
            </div>
          </section>

          {/* Content card on a warm ivory, bordered with the same gold */}
          <div
            className="rounded-b-2xl border border-t-0 border-[#b8860b]/40 bg-[#fffaf0] p-6 shadow-sm"
          >
            <SubscriptionBoxManager />
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
