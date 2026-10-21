'use client';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import SubscriptionBoxManager from '@/components/subscriptions/SubscriptionBoxManager';

/**
 * Vendor Subscription Commerce page.
 *
 * Hero banner uses a real-metallic gold gradient (a richer gold than the
 * default primary orange), to visually distinguish the recurring-revenue
 * workspace inside the vendor hub. The content card sits on white over the
 * gold band, so readability and contrast remain high.
 */
export default function SubscriptionCommercePage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-0">
          {/* Gold hero */}
          <section
            className="rounded-t-2xl px-6 py-7 text-[#2b1f06] shadow-sm"
            style={{
              background:
                'linear-gradient(135deg, #b8860b 0%, #d4af37 22%, #f7e084 48%, #d4af37 74%, #aa7f16 100%)',
            }}
          >
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/30 text-2xl ring-1 ring-white/50 backdrop-blur"
              >
                👑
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
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#3b2a05]">
              Run subscription boxes and recurring product programmes with predictable revenue.
              Curate weekly, monthly, quarterly or annual boxes and bill subscribers automatically.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-wider">
              <span className="rounded-full bg-white/30 px-3 py-1 ring-1 ring-white/50 backdrop-blur">
                🔁 Recurring billing
              </span>
              <span className="rounded-full bg-white/30 px-3 py-1 ring-1 ring-white/50 backdrop-blur">
                📦 Curated boxes
              </span>
              <span className="rounded-full bg-white/30 px-3 py-1 ring-1 ring-white/50 backdrop-blur">
                💰 Predictable revenue
              </span>
            </div>
          </section>

          {/* Gold accent divider + content on a warm cream */}
          <div
            className="rounded-b-2xl border border-[#d4af37]/40 bg-[#fffaf0] p-6 shadow-sm"
          >
            <SubscriptionBoxManager />
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
