'use client';
import BusinessSimulation from '@/components/businessSimulation/BusinessSimulation';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Business Simulation Platform</h1>
      <p className="text-xs text-gray-500">Step 244 — simulate pricing, promotions, tax, inventory, supply chain, logistics, fraud rules, security policy, AI decisions, marketplace rules, financial forecasts before deployment; scenario comparison, impact analysis, AI recommendations, rollback planning, executive reports. Pure priceElasticity, promoImpact, fraudRuleSimulation, scenarioCompare, rollbackPlan.</p>
      <BusinessSimulation />
    </div>
  );
}
