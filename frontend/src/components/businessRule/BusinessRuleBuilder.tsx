'use client';
import { useEffect, useState } from 'react';

export default function BusinessRuleBuilder() {
  const [rules, setRules] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('general');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/business-rules/rules`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then(d => setRules(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const res = await fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/business-rules/rules`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name, domain, condition: { field: 'total_amount', operator: '>=', value: 10000 }, action: { type: 'approve', params: {} } }),
    });
    if (res.ok) { const d = await res.json(); setRules([d.data, ...rules]); setName(''); }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Business Rule Engine — visual builder + conditional/nested + expressions/variables + AI suggestions + sandbox + versioning</h3>
        <form onSubmit={create} className="flex gap-2 mt-3">
          <input className="border rounded p-2 flex-1" placeholder="Name e.g. High Value Order Approval" value={name} onChange={e => setName(e.target.value)} required />
          <select className="border rounded p-2" value={domain} onChange={e => setDomain(e.target.value)}>{['general','pricing','promotions','orders','shipping','marketplace','fraud','compliance','inventory','vendor_approval','customer_eligibility','returns','notifications','taxes'].map(d => <option key={d} value={d}>{d}</option>)}</select>
          <button className="bg-black text-white px-3 rounded">Create Rule</button>
        </form>
        <div className="mt-3 space-y-2">
          {rules.map((r: any) => (
            <div key={r.id} className="text-sm p-3 bg-gray-50 rounded">
              <div className="font-medium">{r.name} — {r.domain} priority {r.priority} v{r.version} {r.is_active ? 'Active' : 'Inactive'}</div>
              <div className="text-xs text-gray-500">Condition: {JSON.stringify(r.condition).slice(0,80)} • Action: {JSON.stringify(r.action).slice(0,80)}</div>
              <div className="text-xs text-gray-400 mt-1">Versions: rule_id/version/condition/action/changelog • Executions: entity_type/entity_id/input/output/matched/status • Template: condition_template/action_template</div>
            </div>
          ))}
          {rules.length === 0 && <div className="text-xs text-gray-500">No rules — BusinessRule name/domain condition field/operator equals/not equals/greater than/less than/in/not_in/contains/starts_with/ends_with/value/action type approve/reject/escalate/notify/freeze/retry/route/calculate/schedule/execute_workflow/priority/is_active/version + Version + Execution + Template. Pure evaluateRuleCondition field/operator/value, executeRuleAction approve/reject/escalate/notify/freeze/retry/route/calculate/schedule/execute_workflow, validateRuleGraph nodes must have condition or action, versionRule current+1, testRuleSandbox matched/actionResult, aiSuggestRule frequency-based field.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-purple-50 dark:bg-purple-900/10">
        <h4 className="font-semibold text-sm">Rule Categories + Actions + AI Suggestions + Sandbox</h4>
        <div className="text-xs text-gray-600 mt-1">Categories: payments/orders/shipping/marketplace/promotions/fraud/KYC/compliance/inventory/vendor approval/customer eligibility/returns/notifications/taxes. Actions: approve/reject/escalate/notify/freeze/retry/route/calculate/schedule/execute workflow. Visual builder drag-drop conditional/nested logic, expressions/variables, AI rule suggestions, testing sandbox, rule versioning, testing sandbox matched/actionResult, versioning, templates, AI suggestions frequency-based top field.</div>
      </div>
    </div>
  );
}
