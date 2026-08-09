'use client';
import GovernanceRepository from '@/components/governanceRepository/GovernanceRepository';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Metadata, Governance & Architecture Repository — Step 180</h1>
      <p className="text-xs text-gray-500">Configurable metadata for products/categories/vendors/customers/orders/wallets/payments/shipments/warehouses/documents/AI agents/workflows/notifications/reports; architecture governance (ADRs, DDD domain map, bounded contexts, glossary, standards, technology radar, approved framework registry); enterprise governance (policy mgmt, SOPs, compliance checklists, risk register, CAB workflows). Pure riskScore/riskLevel, checklistProgress, policyVersion, validateMetadata, radarRingApproval, complianceSummary. ADRs already live at /intelligence/adr (ArchitectureDecision).</p>
      <GovernanceRepository />
    </div>
  );
}
