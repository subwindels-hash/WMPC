'use client';
import IntegrationMarketplace from '@/components/integrationMarketplace/IntegrationMarketplace';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Enterprise Integration Marketplace</h1>
      <p className="text-xs text-gray-500">Step 242 — certified connectors for ERP/CRM/accounting/payment/banking/logistics/shipping/marketing/email/SMS/AI/identity/cloud-storage/analytics/government; one-click install, OAuth config, versioning, health monitoring, usage analytics, ratings, revenue sharing, partner certification, sandbox testing. Pure connectorHealth, connectorRating, oauthConfigValid, sandboxTest.</p>
      <IntegrationMarketplace />
    </div>
  );
}
