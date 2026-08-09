'use client';
import EngineeringBlueprint from '@/components/engineeringBlueprint/EngineeringBlueprint';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Engineering Blueprint & Delivery Standards</h1>
      <p className="text-xs text-gray-500">Steps 201–240 (Part XVII–XVIII) — API spec, event catalog, DB/microservice/reference architecture, IaC, CI/CD & DevSecOps, testing, security engineering, AI engineering standards, design system, docs portal, runbooks, compliance mapping, performance engineering, release governance, DX, quality gates, support ops, continuous improvement. Pure qualityGateCheck, complianceCoverage, perfBudgetStatus, releaseGateStatus. Full blueprint in ENGINEERING_STANDARDS.md.</p>
      <EngineeringBlueprint />
    </div>
  );
}
