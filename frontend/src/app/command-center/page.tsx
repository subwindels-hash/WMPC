'use client';
import CommandCenter from '@/components/commandCenter/CommandCenter';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Command Center & Global Operations Console — Step 190 (AI Command Center, v4.7 merge)</h1>
      <p className="text-xs text-gray-500">Unified real-time dashboards for marketplace health, payment ops, wallet activity, escrow status, orders/fulfillment, vendor performance, customer activity, AI agent status, security ops, fraud monitoring, logistics, infra health, API performance, business KPIs, incident management, global heat maps, digital-twin integration, predictive alerts, executive cockpit. v4.7: unified natural-language command interface routes parsed intent to existing modules via the AI Agent OS (Step 181). Pure parseCommand, routeIntent, alertSeverityScore, widgetLayout, executiveSummary.</p>
      <CommandCenter />
    </div>
  );
}
