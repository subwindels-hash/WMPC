'use client';
import DocumentationArchitecture from '@/components/documentationArchitecture/DocumentationArchitecture';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Documentation Architecture (16-Volume Library)</h1>
      <p className="text-xs text-gray-500">Step 267 — replaces the single spec with a 16-volume structured library (Core Platform; Marketplace; Catalog & Inventory; Fintech/Wallet/Payments; AI Platform & Agent OS; Cybersecurity & SOC; Search/Analytics/BI; Developer Platform & SDKs; API & Integration Specs; Database & Data Architecture; Infrastructure & DevOps; UI/UX Design System; Operations & Support; Governance/Risk/Compliance; Deployment/DR/BC; Admin/Vendor/Customer Guides). Pure volumeForTopic, docCoverage.</p>
      <DocumentationArchitecture />
    </div>
  );
}
