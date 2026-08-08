'use client';
import ObservabilityDashboard from '@/components/observability/ObservabilityDashboard';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Observability & Monitoring — Step 149 (Batch 2 deep, AIOps)</h1>
      <ObservabilityDashboard />
    </div>
  );
}
