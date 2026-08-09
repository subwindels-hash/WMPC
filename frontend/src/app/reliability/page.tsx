'use client';
import ReliabilityPlatform from '@/components/reliabilityPlatform/ReliabilityPlatform';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Observability & Reliability Platform</h1>
      <p className="text-xs text-gray-500">Step 262 (extends Step 148/170) — centralized logging, distributed tracing, metrics, business-KPI monitoring, AI model/agent observability, RUM, synthetic monitoring, dependency mapping, SLO dashboards, error-budget tracking, root-cause analysis, alert correlation, predictive failure detection, executive ops dashboard. Pure errorBudgetStatus, budgetConsumption, rcaHypothesis, predictiveFailure.</p>
      <ReliabilityPlatform />
    </div>
  );
}
