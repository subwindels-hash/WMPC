'use client';
import { useEffect, useState } from 'react';
import PortalGuard from '@/components/auth/PortalGuard';

function WorkflowsPortalContent() {
  const [workflows, setWorkflows] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '')}/api/v1/workflows`, { headers: { Authorization:`Bearer ${token}` } }).then(r=>r.json()).then(d=>setWorkflows(d.data??[])).catch(()=>{});
  }, []);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Workflow automation</h1>
      <p className="text-sm text-slate-600">Design, run and audit approval and event-driven workflows across vendor onboarding, orders and risk operations.</p>
      <p className="text-xs text-gray-500">Build multi-step approvals with conditional logic, timers and human review. Every run is versioned and audited end to end.</p>
      <div className="border rounded p-4">
        <h3 className="font-semibold">Workflows — {workflows.length}</h3>
        <div className="mt-3 grid md:grid-cols-2 gap-3">
          {workflows.map((w:any)=><div key={w.id} className="border rounded p-3"><div className="font-medium">{w.name} — trigger {w.trigger} v{w.version}</div><div className="text-xs text-gray-500 mt-1">Nodes: {(w.nodes??[]).map((n:any)=>n.type).join(' → ')} • Status: {w.is_active?'Active':'Inactive'}</div></div>)}
          {workflows.length===0 && <div className="text-xs text-gray-500 col-span-2">No workflows yet. Create one to automate vendor onboarding, order operations or fraud review.</div>}
        </div>
      </div>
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
