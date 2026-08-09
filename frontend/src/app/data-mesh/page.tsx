'use client';
import DataMesh from '@/components/dataMesh/DataMesh';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Data Governance & Data Mesh Platform</h1>
      <p className="text-xs text-gray-500">Step 261 (extends Steps 169/147) — domain-based data ownership, data mesh architecture, data products, enterprise data catalog, business glossary, metadata repository, data lineage, data stewardship, quality monitoring, PII tagging, retention/archiving, data contracts, cross-service sharing, AI + regulatory governance. Pure dataProductQuality, contractCompliance, piiClassification, domainOwnership.</p>
      <DataMesh />
    </div>
  );
}
