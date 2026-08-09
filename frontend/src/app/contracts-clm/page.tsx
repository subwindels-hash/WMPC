'use client';
import ContractLifecycleManager from '@/components/contractLifecycle/ContractLifecycleManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Contract Lifecycle Management — Step 184</h1>
      <p className="text-xs text-gray-500">Contract authoring, AI drafting, clause library, version control, approval workflow, negotiation tracking, e-signatures, renewal management, obligation tracking, compliance monitoring, contract analytics, risk scoring. Pure clauseCoverage, contractRiskScore, renewalNoticeWindow, obligationStatus. Reuses Step 165 ContractManagement + e-sign from Step 174 — isContractExpired stays in commerceOS.service.ts.</p>
      <ContractLifecycleManager />
    </div>
  );
}
