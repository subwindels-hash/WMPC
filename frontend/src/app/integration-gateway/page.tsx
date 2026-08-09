'use client';
import IntegrationGatewayManager from '@/components/integrationGateway/IntegrationGatewayManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Integration Gateway & Operational Governance — Step 170 (Batch 2 deep)</h1>
      <p className="text-xs text-gray-500">API gateway, lifecycle mgmt, marketplace/analytics/monetization, webhooks, event streaming, service mesh, message brokers, integration designer, partner portal, future cryptography post-quantum readiness/key-rotation/algorithm migration, operational governance ADRs/SDL/threat modeling/change/release mgmt/incident playbooks/BC plans/DR procedures/capacity planning/SLOs/SLIs/SLAs/runbooks/production readiness reviews. Pure apiGatewayRouting, lifecycleStage, marketplacePricing, cryptoAgility, adrStatus, sdlChecklist.</p>
      <IntegrationGatewayManager />
    </div>
  );
}
