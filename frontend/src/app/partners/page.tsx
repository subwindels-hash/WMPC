'use client';
import PartnerEcosystem from '@/components/partnerEcosystem/PartnerEcosystem';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Ecosystem & Partner Platform</h1>
      <p className="text-xs text-gray-500">Step 246 (extends Step 170 PartnerPortal) — partner types (technology/payment/logistics/government/financial/AI/marketplace sellers/enterprise/dev/SI); partner portal, certification, revenue sharing, analytics, joint solutions, marketplace listings, partner APIs. Pure partnerTier, revenueShareDue, certificationStatus, partnerHealth.</p>
      <PartnerEcosystem />
    </div>
  );
}
