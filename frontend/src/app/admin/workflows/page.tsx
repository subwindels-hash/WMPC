'use client';
import { useEffect, useState } from 'react';

export default function WorkflowsPage() {
  const [workflows, setWorkflows] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/workflows`, { headers: { Authorization:`Bearer ${token}` } }).then(r=>r.json()).then(d=>setWorkflows(d.data??[]));
  }, []);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Workflow Automation Platform — Step 139 (BPMN-inspired, v4.7 merge)</h1>
      <p className="text-xs text-gray-500">Visual drag-drop, conditional logic, event-driven, AI decision nodes, human approval nodes, timers, scheduled jobs, retries exponential backoff, rollback, versioning, audit logging. Workflow-trigger/status APIs. Example workflows: Vendor Registration (Registration→KYC→AI Verification→Admin Review→Store Creation→Welcome Email), Commerce (Order→Inventory→Escrow→Shipping→Notifications→Analytics), Fraud (Fraud Detection→Freeze Wallet→Lock Account→Notify Super Admin→Investigation→Resolution) — orchestrates existing Fraud Engine Step 10 + AI-SOC Step 127, not replace.</p>
      <div className="border rounded p-4">
        <h3 className="font-semibold">Workflows — {workflows.length}</h3>
        <div className="mt-3 grid md:grid-cols-2 gap-3">
          {workflows.map((w:any)=><div key={w.id} className="border rounded p-3"><div className="font-medium">{w.name} — trigger {w.trigger} v{w.version}</div><div className="text-xs text-gray-500 mt-1">Nodes: {(w.nodes??[]).map((n:any)=>n.type).join(' → ')} • Status: {w.is_active?'Active':'Inactive'}</div></div>)}
          {workflows.length===0 && <div className="text-xs text-gray-500 col-span-2">No workflows — seed example workflows via API (Vendor Registration, Commerce, Fraud). Pure helpers: `validateWorkflowNodes`, `retryBackoff(attempt) exponential`, `canRollback(status)`, versioning, audit logs `WorkflowVersion` + `WorkflowAuditLog`.</div>}
        </div>
      </div>
    </div>
  );
}
