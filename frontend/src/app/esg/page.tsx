'use client';
import EsgIntelligence from '@/components/esgIntelligence/EsgIntelligence';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Sustainability & ESG Intelligence</h1>
      <p className="text-xs text-gray-500">Step 265 (extends Step 153 sustainability models) — carbon footprint tracking, energy monitoring, infra efficiency, cloud sustainability, green hosting, vendor sustainability scores, supplier ESG evaluation, dashboards, carbon-reduction goals, ESG reports, regulatory reporting, benchmarking. Pure carbonTrend, goalStatus, esgScore, supplierEsg.</p>
      <EsgIntelligence />
    </div>
  );
}
