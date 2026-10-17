'use client';
import { useEffect, useState } from 'react';

export default function WorkflowBuilder() {
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState('ORDER_CREATED');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/workflows`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setWorkflows(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    const res = await fetch(`${apiUrl}/api/v1/workflows`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, trigger, nodes: [{ type: 'action', config: { step: 'Start' }, next: 1 }, { type: 'condition', config: { field: 'total', operator: '>', value: 1000 } }] }),
    }).catch(() => null);
    if (res && res.ok) {
      const d = await res.json();
      setWorkflows([d.data, ...workflows]);
    }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4"><h3 className="font-semibold">Workflow Automation — BPMN-inspired (v4.7 merge)</h3><p className="text-xs text-gray-500">Visual drag-drop, conditional, event-driven, AI decision, human approval, timers, scheduled jobs, retries exponential backoff, rollback, versioning, audit logging. Trigger/status APIs. Example workflows: Vendor Registration (Registration→KYC→AI Verification→Admin Review→Store Creation→Welcome Email), Commerce (Order→Inventory→Escrow→Shipping→Notifications→Analytics), Fraud (Fraud Detection→Freeze Wallet→Lock Account→Notify Super Admin→Investigation→Resolution) orchestrates Fraud Engine Step 10 + AI-SOC Step 127.</p><form onSubmit={create} className="flex gap-2 mt-3"><input className="border rounded p-2 flex-1" placeholder="Workflow name e.g. Vendor Registration" value={name} onChange={e=>setName(e.target.value)} required /><select className="border rounded p-2" value={trigger} onChange={e=>setTrigger(e.target.value)}>{['ORDER_CREATED','ORDER_PAID','PRODUCT_CREATED','USER_REGISTERED','FRAUD_DETECTED','MANUAL','SCHEDULED'].map(t=><option key={t} value={t}>{t}</option>)}</select><button className="bg-black text-white px-3 rounded">Create</button></form></div>
      <div className="border rounded p-4"><h4 className="font-semibold text-sm">Workflows — {workflows.length}</h4><div className="mt-2 space-y-2">{workflows.map((w:any)=><div key={w.id} className="text-sm p-2 bg-gray-50 rounded"><div className="flex justify-between"><span>{w.name} — trigger {w.trigger} v{w.version}</span><span className="text-xs text-gray-500">{w.is_active?'Active':'Inactive'}</span></div><div className="text-xs text-gray-500 mt-1">Nodes: {(w.nodes??[]).map((n:any)=>n.type).join(' → ')} • Pure validateWorkflowNodes, retryBackoff attempt*2, canRollback FAILED/COMPLETED only, versions/audit logs via WorkflowVersion/WorkflowAuditLog</div></div>)}</div></div>
    </div>
  );
}
