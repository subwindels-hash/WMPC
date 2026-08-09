'use client';
import LowCodeBuilder from '@/components/lowCode/LowCodeBuilder';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Low-Code / No-Code Development Platform</h1>
      <p className="text-xs text-gray-500">Step 241 — app builder (page/screen builder, AI UI generator), business logic builder (visual workflows, decision tables), data builder (custom objects), API builder (REST/GraphQL generators, webhooks), report builder. Pure validateLowCodeApp, aiGenerateUi, pageBlockCount, endpointMethodValid.</p>
      <LowCodeBuilder />
    </div>
  );
}
