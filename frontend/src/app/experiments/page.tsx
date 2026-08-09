'use client';
import ExperimentationCenter from '@/components/experimentation/ExperimentationCenter';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Experimentation & Feature Optimization Platform — Step 179</h1>
      <p className="text-xs text-gray-500">A/B and multivariate testing, feature/AI experiments, canary releases, experiment dashboards, statistical analysis, automatic rollback, AI experiment recommendations, performance comparison. Pure assignVariant, conversionRate, liftPercent, significant, recommendRollback, trafficEligible, experimentHealth. Reuses Feature Flags Step 153 + CMS A/B Step 142 — no second traffic-split stack.</p>
      <ExperimentationCenter />
    </div>
  );
}
