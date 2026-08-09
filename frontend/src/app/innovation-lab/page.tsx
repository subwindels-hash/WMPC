'use client';
import InnovationLab from '@/components/innovationLab/InnovationLab';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Innovation Laboratory</h1>
      <p className="text-xs text-gray-500">Step 245 — AI model sandbox, feature-flag testing, prototype apps, beta programs, controlled rollouts, A/B & multivariate testing, innovation analytics, feedback collection, governance approval. Pure stageGate, betaCapacity, feedbackSentiment, governanceApprovalRequired. Reuses Feature Flags Step 153 + Experimentation Step 179.</p>
      <InnovationLab />
    </div>
  );
}
