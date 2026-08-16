'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 190 pure helpers (mirror of backend/src/services/commandCenter.service.ts)
const INTENTS: Record<string, string> = {
  'show declining vendors': 'show_declining_vendors',
  'declining vendors': 'show_declining_vendors',
  'freeze account': 'freeze_account',
  'generate revenue report': 'revenue_report',
  'revenue report': 'revenue_report',
  'create coupons': 'create_coupon',
  'create coupon': 'create_coupon',
  'update inventory': 'update_inventory',
  'launch campaign': 'launch_campaign',
  'schedule workflow': 'schedule_workflow',
  'agent status': 'agent_status',
  'show agent status': 'agent_status',
  'fraud alert': 'fraud_alerts',
  'marketplace health': 'marketplace_health',
  'payment ops': 'payment_ops',
  'escrow status': 'escrow_status',
  'vendor performance': 'vendor_performance',
  'infra health': 'infra_health',
};
const MODULES: Record<string, { module: string; endpoint: string }> = {
  show_declining_vendors: { module: 'vendor-success', endpoint: '/api/v1/vendor-success/performance' },
  freeze_account: { module: 'users', endpoint: '/api/v1/users/:id/freeze' },
  revenue_report: { module: 'bi', endpoint: '/api/v1/bi/reports' },
  create_coupon: { module: 'coupons', endpoint: '/api/v1/coupons' },
  update_inventory: { module: 'warehouse', endpoint: '/api/v1/fulfillment/inventory' },
  launch_campaign: { module: 'campaigns', endpoint: '/api/v1/campaigns' },
  schedule_workflow: { module: 'workflows', endpoint: '/api/v1/workflows' },
  agent_status: { module: 'ai-agents', endpoint: '/api/v1/commerce-os/agents' },
  fraud_alerts: { module: 'fraud', endpoint: '/api/v1/fraud/alerts' },
  marketplace_health: { module: 'bi', endpoint: '/api/v1/bi/marketplace-health' },
  payment_ops: { module: 'payments', endpoint: '/api/v1/payments' },
  escrow_status: { module: 'escrow', endpoint: '/api/v1/escrow' },
  vendor_performance: { module: 'vendor-success', endpoint: '/api/v1/vendor-success/performance' },
  infra_health: { module: 'observability', endpoint: '/api/v1/observability/health' },
};
function parseCommand(text: string) {
  const lower = text.toLowerCase().trim();
  for (const [phrase, intent] of Object.entries(INTENTS)) {
    if (lower.includes(phrase)) return { intent, confidence: Math.min(95, 60 + phrase.length) };
  }
  return { intent: null, confidence: 15 };
}
function alertSeverityScore(alerts: Array<{ severity: string; status: string }>) {
  const criticalOpen = alerts.filter(a => a.severity === 'CRITICAL' && a.status === 'ACTIVE').length;
  const highOpen = alerts.filter(a => a.severity === 'HIGH' && a.status === 'ACTIVE').length;
  const score = Math.max(0, 100 - criticalOpen * 25 - highOpen * 10);
  return { score, criticalOpen, level: criticalOpen > 0 ? 'RED' : highOpen > 2 ? 'AMBER' : 'GREEN' };
}

export default function CommandCenter() {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [dashboards, setDashboards] = useState<any[]>([]);
  const [executions, setExecutions] = useState<any[]>([]);
  const [command, setCommand] = useState('show declining vendors');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/commerce-os/alerts`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setAlerts(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/commerce-os/dashboards`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setDashboards(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/command-center/commands`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setExecutions(d.data ?? [])).catch(() => {});
  }, []);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/command-center/commands`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ commandText: command }),
    });
    if (res.ok) { const d = await res.json(); setExecutions([d.data, ...executions]); setMsg(`Command routed → ${d.data.target_module ?? 'rejected'}`); setTimeout(() => setMsg(''), 5000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const parsed = parseCommand(command);
  const routed = parsed.intent ? MODULES[parsed.intent] : null;
  const as = alertSeverityScore(alerts.map(a => ({ severity: a.severity, status: a.status })));

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">AI Command Center (natural-language ops)</h3>
          <form onSubmit={run} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={command} onChange={e => setCommand(e.target.value)} placeholder="e.g. show declining vendors, freeze account 42, create coupons" required />
            <button className="bg-black text-white px-3 rounded">Execute</button>
          </form>
          <div className="text-xs mt-2 space-y-1">
            <div>Intent: <b>{parsed.intent ?? 'not recognized'}</b> (confidence {parsed.confidence}%)</div>
            {routed ? <div className="text-green-700 dark:text-green-400">→ routes to <b>{routed.module}</b> via {routed.endpoint} (through AI Agent OS Step 181)</div> : <div className="text-amber-600">Try: show declining vendors • freeze account 42 • generate revenue report • create coupons • update inventory • launch campaign • schedule workflow • agent status</div>}
          </div>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {executions.map((x: any) => (
              <div key={x.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>&quot;{x.command_text.slice(0, 40)}&quot; → {x.target_module ?? '—'}</span><span className="text-gray-500">{x.intent} • {x.status}</span></div>
            ))}
            {executions.length === 0 && <div className="text-gray-500">CommandExecution user_id/command_text/intent/target_module/params/status QUEUED→ROUTED→EXECUTED|FAILED|REJECTED — parseCommand + routeIntent map phrases to existing module endpoints (Vendor Success, Wallet/Fraud, BI, Promotions, Inventory, Workflow via Step 181 Agent OS).</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Operational Alerts — {alerts.length}</h3>
          <div className="mt-2 flex items-center gap-3">
            <div className={`px-3 py-1 rounded text-xs font-bold text-white ${as.level === 'RED' ? 'bg-red-600' : as.level === 'AMBER' ? 'bg-amber-500' : 'bg-emerald-500'}`}>{as.level}</div>
            <div className="text-xs">Health score <b>{as.score}/100</b> — {as.criticalOpen} critical open (alertSeverityScore)</div>
          </div>
          <div className="mt-2 text-xs space-y-1 max-h-36 overflow-auto">
            {alerts.map((a: any) => (
              <div key={a.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{a.title}</span><span className={a.severity === 'CRITICAL' ? 'text-red-600' : 'text-gray-500'}>{a.severity} • {a.status}</span></div>
            ))}
            {alerts.length === 0 && <div className="text-gray-500">OperationalAlert severity INFO|LOW|MEDIUM|HIGH|CRITICAL/source system|ai|admin|monitor/status ACTIVE|ACKNOWLEDGED|RESOLVED — acknowledge/resolve via /commerce-os/alerts. Dashboards: {dashboards.length} (CommandCenterDashboard widgets JSON + CommandCenterWidget KPI|CHART|HEATMAP|FEED|ALERT_LIST|MAP).</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Executive Cockpit</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>KPIs: marketplace health, payment ops, wallet activity, escrow status, orders/fulfillment, vendor performance, customer activity, AI agent status, security ops, fraud monitoring, logistics, infra health, API performance, business KPIs, incident management, global heat maps, digital-twin integration, predictive alerts.</div>
            <div className="text-gray-500">executiveSummary headlines the top KPIs; widgetLayout maps HEATMAP/MAP to 2-col spans.</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Realtime Sources</h4>
          <div className="text-xs mt-2">BI Step 138 KPIs, Observability Step 148 health, Fraud Step 10 alerts, AI-SOC Step 127, Digital Twin Step 160 sims, Notification Center Step 152, API performance — all aggregated here, no duplicate telemetry stack. Predictive alerts via AI anomaly detection (Step 148).</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Incident Management</h4>
          <div className="text-xs mt-2">Alerts feed incident response playbooks (Step 170), BC/DR plans (Step 148), runbooks auto-attach — severity scoring gates escalation; digital-twin integration predicts failures before they hit the cockpit.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
