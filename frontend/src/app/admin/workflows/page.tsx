'use client';
import PortalGuard from '@/components/auth/PortalGuard';
import WorkflowBuilder from '@/components/workflow/WorkflowBuilder';

function WorkflowsPortalContent() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Workflow automation</h1>
      <p className="text-sm text-slate-600">Design, run and audit approval and event-driven workflows across vendor onboarding, orders and risk operations.</p>
      <p className="text-xs text-gray-500">Build multi-step approvals with conditional logic, timers and human review. Every run is versioned and audited end to end.</p>
      <WorkflowBuilder />
    </div>
  );
}

export default function WorkflowsPage() {
  return (
    <PortalGuard requiredRole="ADMIN" fallbackRoute="/admin/login">
      <WorkflowsPortalContent />
    </PortalGuard>
  );
}

