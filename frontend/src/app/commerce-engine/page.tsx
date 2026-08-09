'use client';
import UnifiedCommerceEngine from '@/components/unifiedCommerceEngine/UnifiedCommerceEngine';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Unified Commerce Product Engine — Session 28 (Step 129 / v4.9 deep polish)</h1>
      <p className="text-xs text-gray-500">A single extensible commerce architecture where vendors can sell virtually any product or service from one product management system. All 12 product types (Physical, Digital, Event Tickets &amp; Masterclasses, Professional Services, Subscriptions, Hosted Courses &amp; Learning, Appointment Bookings, Bundles, Memberships, Streaming, Flexible/Installment, Communities) share the existing platform foundation — Vendor Management, Product Catalog, Categories, Orders, Wallet, Double-Entry Ledger, Escrow, Payments, Taxes, Coupons, Affiliate System, AI Search, Analytics, Notifications, Reviews, Permissions, Audit Logs — and each adds only its specialized capability. No duplicate commerce systems: every type is a thin extension on the single Product table (ProductType enum + extension tables shipped in Session 14), and every financial operation reuses the core Payments/Wallet/Ledger/Escrow/Settlement/Refund/Chargeback infrastructure. AI commerce features (search, recommendations, pricing insights, descriptions, translation, customer-care/sales/marketing agents, fraud detection, BI, visual similarity search) apply automatically to every type. Vendors enable/disable affiliate marketing per type with commission config. Pure capabilityMatrix (shared + specialized + AI + affiliate eligibility per type), affiliateEligible (INSTALLMENT/COMMUNITY excluded), commerceTypeValid, productTypeDistribution, sharedFoundationCoverage (17 services), gmvShare.</p>
      <UnifiedCommerceEngine />
    </div>
  );
}
