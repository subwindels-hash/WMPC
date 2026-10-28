'use client';
import PortalGuard from '@/components/auth/PortalGuard';
import WorkflowBuilder from '@/components/workflow/WorkflowBuilder';

function WorkflowsPortalContent() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <h1 className="text-2xl font-bold text-slate-900">Workflow automation</h1>
      <p className="text-sm text-slate-600">Create event-driven workflows for vendor onboarding, orders and risk operations, and review their recent runs.</p>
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

