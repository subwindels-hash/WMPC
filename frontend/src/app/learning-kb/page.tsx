'use client';
import KnowledgeLearning from '@/components/knowledgeLearning/KnowledgeLearning';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Knowledge & Learning Platform</h1>
      <p className="text-xs text-gray-500">Step 249 (extends Step 167) — LMS, knowledge base, interactive tutorials, certification programs, AI learning assistant, documentation portal, training videos, skill assessments, developer/vendor/admin academies. Pure tutorialRecommended, assessmentStats, skillGap, learningPathRecommendation.</p>
      <KnowledgeLearning />
    </div>
  );
}
