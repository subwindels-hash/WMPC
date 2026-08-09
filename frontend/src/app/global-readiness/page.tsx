'use client';
import GlobalReadinessCenter from '@/components/globalReadiness/GlobalReadinessCenter';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Global Readiness Center — Session 24 (Part XX cross-cutting, Steps 261–270)</h1>
      <p className="text-xs text-gray-500">Cross-cutting completion of Enterprise Platform Governance, Global Readiness &amp; Cross-Cutting Standards: combines the ten Part XX dimension scores (data mesh 261, reliability 262, accessibility 263, i18n 264, ESG 265, decision management 266, documentation 267, certification 268, maturity 269, governance charter 270) into one global readiness score, plus multi-country coverage (languages/RTL, tax/shipping jurisdictions, payment gateways) and the weakest-link production gate. Pure globalReadinessScore overall/status READY≥90|PARTIAL≥70|NOT_READY + weakest/strongest, globalCoverage pct/supported/missing, crossCuttingGap, certificationReadiness, weakestLinkGate min 70 per dimension.</p>
      <GlobalReadinessCenter />
    </div>
  );
}
