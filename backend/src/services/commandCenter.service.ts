import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 20 Step 190 — Command Center & Global Operations Console
// (also the platform's AI Command Center, v4.7 merge)
// Unified real-time dashboards for marketplace health, payment ops, wallet
// activity, escrow status, orders/fulfillment, vendor performance, customer
// activity, AI agent status, security ops, fraud monitoring, logistics, infra
// health, API performance, business KPIs, incident management, global heat
// maps, digital-twin integration, predictive alerts, executive cockpit.
// v4.7: unified natural-language command interface that routes parsed intent
// to the correct existing module via the AI Agent OS (Step 181).
// ============================================================

export const COMMAND_INTENTS: Record<string, string> = {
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
  'show fraud': 'fraud_alerts',
  'order status': 'order_status',
  'show orders': 'order_status',
  'marketplace health': 'marketplace_health',
  'payment ops': 'payment_ops',
  'wallet activity': 'wallet_activity',
  'escrow status': 'escrow_status',
  'vendor performance': 'vendor_performance',
  'infra health': 'infra_health',
  'api performance': 'api_performance',
  'incident management': 'incidents',
};

export function parseCommand(text: string): { intent: string | null; params: Record<string, unknown>; confidence: number } {
  const lower = text.toLowerCase().trim();
  for (const [phrase, intent] of Object.entries(COMMAND_INTENTS)) {
    if (lower.includes(phrase)) return { intent, params: {}, confidence: Math.min(95, 60 + phrase.length) };
  }
  // extract a number as a param (e.g. "freeze account 42")
  const numMatch = lower.match(/\b(\d{1,9})\b/);
  return { intent: null, params: numMatch ? { id: Number(numMatch[1]) } : {}, confidence: 15 };
}

export function routeIntent(intent: string | null): { module: string | null; endpoint: string | null } {
  if (!intent) return { module: null, endpoint: null };
  const map: Record<string, { module: string; endpoint: string }> = {
    show_declining_vendors: { module: 'vendor-success', endpoint: '/api/v1/vendor-success/performance' },
    freeze_account: { module: 'users', endpoint: '/api/v1/users/:id/freeze' },
    revenue_report: { module: 'bi', endpoint: '/api/v1/bi/reports' },
    create_coupon: { module: 'coupons', endpoint: '/api/v1/coupons' },
    update_inventory: { module: 'warehouse', endpoint: '/api/v1/fulfillment/inventory' },
    launch_campaign: { module: 'campaigns', endpoint: '/api/v1/campaigns' },
    schedule_workflow: { module: 'workflows', endpoint: '/api/v1/workflows' },
    agent_status: { module: 'ai-agents', endpoint: '/api/v1/commerce-os/agents' },
    fraud_alerts: { module: 'fraud', endpoint: '/api/v1/fraud/alerts' },
    order_status: { module: 'orders', endpoint: '/api/v1/orders' },
    marketplace_health: { module: 'bi', endpoint: '/api/v1/bi/marketplace-health' },
    payment_ops: { module: 'payments', endpoint: '/api/v1/payments' },
    wallet_activity: { module: 'wallet', endpoint: '/api/v1/wallet' },
    escrow_status: { module: 'escrow', endpoint: '/api/v1/escrow' },
    vendor_performance: { module: 'vendor-success', endpoint: '/api/v1/vendor-success/performance' },
    infra_health: { module: 'observability', endpoint: '/api/v1/observability/health' },
    api_performance: { module: 'observability', endpoint: '/api/v1/observability/api-performance' },
    incidents: { module: 'observability', endpoint: '/api/v1/observability/incidents' },
  };
  const hit = map[intent];
  return hit ? { module: hit.module, endpoint: hit.endpoint } : { module: 'unknown', endpoint: null };
}

export function alertSeverityScore(alerts: Array<{ severity: string; status: string }>): { score: number; criticalOpen: number; level: 'GREEN' | 'AMBER' | 'RED' } {
  const criticalOpen = alerts.filter(a => a.severity === 'CRITICAL' && a.status === 'ACTIVE').length;
  const highOpen = alerts.filter(a => a.severity === 'HIGH' && a.status === 'ACTIVE').length;
  const score = Math.max(0, 100 - criticalOpen * 25 - highOpen * 10);
  return { score, criticalOpen, level: criticalOpen > 0 ? 'RED' : highOpen > 2 ? 'AMBER' : 'GREEN' };
}

export function widgetLayout(widgets: Array<{ widget_type: string }>): Array<{ widget_type: string; colSpan: number; rowSpan: number }> {
  return widgets.map(w => {
    const span = w.widget_type === 'HEATMAP' || w.widget_type === 'MAP' ? 2 : 1;
    return { widget_type: w.widget_type, colSpan: span, rowSpan: 1 };
  });
}

export function executiveSummary(kpis: Array<{ label: string; value: number; trend: 'up' | 'down' | 'flat' }>): { headline: string; highlights: string[] } {
  const highlights = kpis.slice(0, 4).map(k => `${k.label}: ${k.value} (${k.trend})`);
  return { headline: `Exec cockpit — ${kpis.length} KPIs tracked`, highlights };
}

// ---- Prisma wrappers (existing /commerce-os dashboards/alerts reused) ----

export async function addWidget(dashboardId: number, widgetType: string, config?: Record<string, unknown>, position = 0) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commandCenter.service'), async (dbtx) => {
  const prisma = dbtx;

  const valid = ['KPI','CHART','HEATMAP','FEED','ALERT_LIST','MAP'];
  if (!valid.includes(widgetType)) throw createError(400, 'INVALID_WIDGET_TYPE', `widget_type must be one of ${valid.join(', ')}`);
  return prisma.commandCenterWidget.create({ data: withTenantId({ dashboard_id: dashboardId, widget_type: widgetType, config: (config ?? {}) as Prisma.InputJsonValue, position }) });
  });}

export async function listWidgets(dashboardId: number) {
  const { resolveAdminReadContext } = await import('./admin.service.js');
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.commandCenterWidget.findMany({ where: { dashboard_id: dashboardId, is_visible: true }, orderBy: { position: 'asc' } }),
  );
}

export function buildCommandDispatchPlan(
  intent: string | null,
  params: Record<string, unknown> = {},
): { dispatched: boolean; actionType: string; targetModule: string | null; endpoint: string | null; params: Record<string, unknown> } {
  const routed = routeIntent(intent);
  if (!intent || !routed.endpoint) {
    return { dispatched: false, actionType: 'UNROUTED', targetModule: routed.module, endpoint: null, params };
  }
  const writeIntents = new Set(['freeze_account', 'create_coupon', 'update_inventory', 'launch_campaign', 'schedule_workflow']);
  return {
    dispatched: true,
    actionType: writeIntents.has(intent) ? 'MUTATION_DISPATCH' : 'LIVE_QUERY_DISPATCH',
    targetModule: routed.module,
    endpoint: routed.endpoint,
    params,
  };
}

export async function executeCommand(userId: number, commandText: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('commandCenter.service'), async (dbtx) => {
  const prisma = dbtx;

  const parsed = parseCommand(commandText);
  const routed = routeIntent(parsed.intent);
  const dispatchPlan = buildCommandDispatchPlan(parsed.intent, parsed.params);
  let liveSnapshot: Record<string, unknown> | null = null;
  if (parsed.intent === 'agent_status') {
    const activeAgents = await prisma.aiAgent.count({ where: { status: 'ACTIVE' } }).catch(() => 0);
    liveSnapshot = { activeAgents };
  } else if (parsed.intent === 'fraud_alerts') {
    const openFraudAlerts = await prisma.fraudAlert.count({ where: { status: 'PENDING_REVIEW' } }).catch(() => 0);
    liveSnapshot = { openFraudAlerts };
  } else if (parsed.intent === 'order_status') {
    const totalOrders = await prisma.order.count().catch(() => 0);
    liveSnapshot = { totalOrders };
  } else if (parsed.intent === 'escrow_status') {
    const heldEscrows = await prisma.escrowLedger.count({ where: { status: 'HELD' } }).catch(() => 0);
    liveSnapshot = { heldEscrows };
  } else if (parsed.intent === 'incidents') {
    const activeAlerts = await prisma.operationalAlert.count({ where: { status: 'ACTIVE' } }).catch(() => 0);
    liveSnapshot = { activeAlerts };
  }
  return prisma.commandExecution.create({
    data: withTenantId({
      user_id: userId,
      command_text: commandText,
      intent: parsed.intent ?? 'unknown',
      target_module: routed.module,
      params: parsed.params as Prisma.InputJsonValue,
      status: parsed.intent ? 'ROUTED' : 'REJECTED',
      result: {
        endpoint: routed.endpoint,
        confidence: parsed.confidence,
        dispatched: dispatchPlan.dispatched,
        actionType: dispatchPlan.actionType,
        ...(liveSnapshot ? { liveSnapshot } : {}),
      } as Prisma.InputJsonValue,
    }),
  });
  });}

export async function listExecutions(userId?: number, status?: string) {
  const { resolveAdminReadContext, resolveUserReadContext } = await import('./admin.service.js');
  const ctx = userId ? await resolveUserReadContext(userId) : resolveAdminReadContext();
  return withTenantContext(ctx, (tx) =>
    tx.commandExecution.findMany({ where: { ...(userId ? { user_id: userId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 }),
  );
}
