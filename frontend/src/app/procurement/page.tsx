'use client';
import ProcurementPlatformManager from '@/components/procurement/ProcurementPlatformManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Procurement Platform — Step 165 (Batch 2 deep)</h1>
      <p className="text-xs text-gray-500">Supplier registration, RFI/RFQ/RFP, tender management, bid evaluation, purchase approvals, contract management, supplier performance, procurement dashboards. Pure evaluateBid score/passed/reasons, approvalWorkflow nextLevel/isFinal, contractStatus DRAFT/ACTIVE/EXPIRED/TERMINATED.</p>
      <ProcurementPlatformManager />
    </div>
  );
}
