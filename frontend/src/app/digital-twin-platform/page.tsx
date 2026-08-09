'use client';
import DigitalTwinPlatform from '@/components/digitalTwinPlatform/DigitalTwinPlatform';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Digital Twin Platform</h1>
      <p className="text-xs text-gray-500">Step 243 (extends Step 160) — twins for marketplace/warehouse/logistics/infrastructure/financial/customer-journey/vendor-ops/security-ops/ai-ops/network; real-time sync, predictive analytics, capacity modeling, failure simulation, AI recommendations, historical replay, operational dashboards. Pure networkHealth, replayWindow, aiTwinRecommendation, failureProbability.</p>
      <DigitalTwinPlatform />
    </div>
  );
}
