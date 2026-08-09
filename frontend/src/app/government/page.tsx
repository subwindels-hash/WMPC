'use client';
import GovernmentEditionManager from '@/components/government/GovernmentEditionManager';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Government & Regulated Industry Edition — Step 166 (Batch 2 deep)</h1>
      <p className="text-xs text-gray-500">Government procurement, public tenders, multi-agency workflows, regulatory reporting, public records retention, accessibility compliance, digital evidence preservation, regulatory audit trails, compliance profiles, public sector dashboards. Pure multiAgencyWorkflow, publicRecordsRetention, accessibilityCompliance score.</p>
      <GovernmentEditionManager />
    </div>
  );
}
