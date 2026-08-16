'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PRODUCT_TYPES } from '@/lib/commerceTypes';

export default function VendorProductsPage() {
  const [products, setProducts] = useState<any[]>([]);

  useEffect(() => {
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/products?vendorId=me&limit=50`, { headers: { Authorization: `Bearer ${localStorage.getItem('wmpc_access_token')}` } })
      .then(r => r.json()).then(d => setProducts(d.data?.items ?? d.data ?? []))
      .catch(() => setProducts([]));
  }, []);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Unified Commerce — 12 Product Types (Step 129)</h1>
        <Link href="/vendor/products/new" className="bg-black text-white px-4 py-2 rounded">+ New Product</Link>
      </div>
      <div className="grid md:grid-cols-4 gap-3 text-xs">
        {PRODUCT_TYPES.map(t => (
          <div key={t.value} className="border rounded p-3">
            <div>{t.icon} <span className="font-semibold">{t.label}</span></div>
            <div className="text-[10px] text-gray-500 font-mono mt-1">{t.value}</div>
          </div>
        ))}
      </div>
      <div className="border rounded">
        <div className="p-3 font-semibold bg-gray-50 dark:bg-gray-800">My Products — polymorphic engine (same `products` table + thin extension tables)</div>
        {products.length === 0 ? <div className="p-6 text-center text-gray-500">No products yet — create your first via Unified Engine</div> : (
          <div className="divide-y">
            {products.map((p: any) => (
              <div key={p.id} className="p-3 flex justify-between items-center">
                <div><div className="font-medium">{p.name}</div><div className="text-xs text-gray-500">{p.product_type ?? 'PHYSICAL'} • {p.status} • ₦{p.price}</div></div>
                <Link href={`/vendor/products/${p.id}/edit`} className="text-sm text-blue-600">Edit →</Link>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded text-xs space-y-2">
        <div className="font-semibold">Architecture (v4.9 Unified Commerce Product Engine)</div>
        <ul className="list-disc pl-4 space-y-1 text-gray-600 dark:text-gray-400">
          <li>Single `products` table with `product_type` enum (12 values) + 6 thin 1:1 extension tables (Service/Course/Booking/Membership/Stream/Community). Existing 5 types (Physical/Digital/Event Ticket/Subscription/Bundle) re-tagged — no parallel catalog.</li>
          <li>Every extension FKs to `products`, ON DELETE CASCADE, inherits Vendor/Categories/Orders/Wallet/Ledger/Escrow/Payments/Taxes/Coupons/Affiliate/AI Search/Analytics/Notifications/Reviews/Permissions/Audit Logs.</li>
          <li>Reuses: Step 11 billing (membership/subscription), Step 20 LiveStream (streaming), Step 173 Calendar (booking), Step 167 Certificates (courses), Step 181 AI Agent OS (AI tutor), Wallet/Ledger (installments — no new ledger), Step 126 Chat (community).</li>
          <li>Enterprise catalog: brands, tags, collections, inventory (FIFO/batch/serial), media (360°/3D/AR + AI 360 Capture Assistant 6-pos + AI 3D reconstruction GLB), shipping profiles/rules, SEO (auto title/desc/schema), pricing rules (tier/qty/wholesale/VIP/member/country/currency/scheduled), discount rules, price history, status history, favorites/compare/Q&A, analytics, search index.</li>
          <li>Installment Plans: deposit + N schedules, outstanding balance, early payoff, late handling — each schedule = scheduled ledger entry via existing Wallet double-entry + Notification Center reminders.</li>
        </ul>
      </div>
    </div>
  );
}
