'use client';
import MaturityModel from '@/components/maturityModel/MaturityModel';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Platform Maturity Model</h1>
      <p className="text-xs text-gray-500">Step 269 — measures architecture, security, AI, data governance, observability, operations, DX, marketplace ops, customer experience, vendor success, compliance, reliability across Levels 1 (Initial) → 5 (Optimized) with measurable criteria and continuous improvement plans. Pure levelName, overallMaturity, improvementPlan, gapAnalysis.</p>
      <MaturityModel />
    </div>
  );
}
