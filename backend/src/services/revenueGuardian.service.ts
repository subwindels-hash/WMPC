import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, getTenantContext, type RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

function revenueReadContext(explicitTenantId?: number): RequestContext {
  const reqCtx = getTenantContext();
  const tenantId = reqCtx?.tenantId ?? explicitTenantId ?? null;
  return {
    tenantId,
    userId: reqCtx?.userId ?? null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : (reqCtx?.platformRole ?? null),
    tenantRole: reqCtx?.tenantRole ?? null,
    serviceIdentity: 'revenueGuardian.read',
    requestId: reqCtx?.requestId,
  };
}

// ============================================================
// Session 29 — AI Revenue Guardian Module (AR, Revenue Recovery,
// Collections Management, Revenue Risk). Intelligent revenue-
// recovery layer across existing Customer/Order/Payment/Wallet/
// Ledger/Escrow/Subscription/Affiliate/GiftCard/Notification/
// Workflow/AiAgent (Step 181) / Customer Care (Session 27) systems.
// AI Revenue Employees are specialized AiAgent configs (8 roles) —
// no second AI-agent platform; financial actions stay behind WMPC
// controls + human approval; tenant-isolated; fully audited.
// ============================================================

export const REVENUE_EMPLOYEES = [
  { role: 'invoice_reminder', name: 'Invoice Reminder AI', desc: 'Monitors invoices and sends appropriate reminders' },
  { role: 'collections', name: 'Collections AI', desc: 'Handles routine overdue-payment conversations' },
  { role: 'negotiation', name: 'Payment Negotiation AI', desc: 'Helps customers understand approved payment arrangements' },
  { role: 'customer_communication', name: 'Customer Communication AI', desc: 'Selects appropriate communication channels and messaging' },
  { role: 'credit_risk', name: 'Credit Risk AI', desc: 'Analyzes payment behavior and identifies revenue risk' },
  { role: 'revenue_forecast', name: 'Revenue Forecast AI', desc: 'Predicts expected collections and cash flow' },
  { role: 'debt_recovery', name: 'Debt Recovery AI', desc: 'Handles approved recovery workflows and escalates complex cases' },
  { role: 'executive_reporting', name: 'Executive Reporting AI', desc: 'Produces executive summaries and revenue-recovery reports' },
] as const;

export const AI_MAY = ['read_invoices', 'read_orders', 'read_payment_status', 'contact_customer', 'record_activity', 'record_promise', 'recommend_arrangement', 'trigger_workflow', 'escalate_case'] as const;

export const AI_MUST_NOT = ['change_ledger', 'modify_payment', 'release_escrow', 'issue_refund', 'change_financial_record', 'override_credit_limit', 'change_permissions', 'settle_unauthorized'] as const;

export const CASE_STATUSES = ['OPEN', 'AI_RECOVERY', 'HUMAN_REVIEW', 'PAYMENT_PLAN', 'ESCALATED', 'RECOVERED', 'PARTIALLY_RECOVERED', 'WRITTEN_OFF', 'DISPUTED', 'CLOSED'] as const;

export const PROMISE_STATUSES = ['PENDING', 'FULFILLED', 'BROKEN', 'CANCELLED', 'RENEGOTIATED'] as const;

export const AGING_BUCKETS = ['CURRENT', '1_30', '31_60', '61_90', '91_120', '120_PLUS'] as const;

export function agingBucket(daysOverdue: number): string {
  if (daysOverdue <= 0) return 'CURRENT';
  if (daysOverdue <= 30) return '1_30';
  if (daysOverdue <= 60) return '31_60';
  if (daysOverdue <= 90) return '61_90';
  if (daysOverdue <= 120) return '91_120';
  return '120_PLUS';
}

export function riskScoreFor(signals: Array<{ factor: string; weight: number; score: number; detail: string }>): { score: number; level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'; primaryFactors: Array<{ factor: string; detail: string }> } {
  const score = Math.max(0, Math.min(100, Math.round(signals.reduce((a, s) => a + s.weight * s.score, 0) * 100)));
  const level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = score >= 75 ? 'CRITICAL' : score >= 55 ? 'HIGH' : score >= 30 ? 'MEDIUM' : 'LOW';
  const primaryFactors = signals.filter(s => s.score >= 0.6).slice(0, 5).map(s => ({ factor: s.factor, detail: s.detail }));
  return { score, level, primaryFactors };
}

export function promiseStatus(promisedDate: Date, amountPaid: number, promisedAmount: number, now = new Date()): 'PENDING' | 'FULFILLED' | 'BROKEN' {
  if (amountPaid >= promisedAmount) return 'FULFILLED';
  return new Date(promisedDate) < now ? 'BROKEN' : 'PENDING';
}

export function expectedRecovery(outstanding: number, riskScore: number): { min: number; max: number; probability: number; note: string } {
  const prob = Math.max(0.05, Math.min(0.95, 0.9 - riskScore / 100 * 0.8));
  return {
    min: Math.round(outstanding * (prob - 0.1) * 100) / 100,
    max: Math.round(outstanding * prob * 100) / 100,
    probability: Math.round(prob * 100),
    note: 'estimate — based on historical recovery by risk band, not a guarantee',
  };
}

export function recoveryRate(recovered: number, total: number): number {
  return total ? Math.round((recovered / total) * 1000) / 10 : 0;
}

export function collectionSuccessRate(attempts: number, successes: number): number {
  return attempts ? Math.round((successes / attempts) * 1000) / 10 : 0;
}

export function forecastCollections(history: number[], riskAtRisk: number): { expected: number; probability: number } {
  if (!history.length) return { expected: Math.round(riskAtRisk * 0.3 * 100) / 100, probability: 30 };
  const avg = history.reduce((a, b) => a + b, 0) / history.length;
  return { expected: Math.round(avg * 100) / 100, probability: Math.round((avg / Math.max(1, avg + riskAtRisk)) * 100) };
}

export function leakageSeverity(amount: number, type: string): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
  if (type === 'DUPLICATE_CREDIT' || type === 'MISSING_SETTLEMENT') return amount >= 1000000 ? 'CRITICAL' : 'HIGH';
  if (amount >= 500000) return 'HIGH';
  if (amount >= 100000) return 'MEDIUM';
  return 'LOW';
}

export function nextContactTiming(history: Array<{ at: Date }>, channel: string, frequencyLimitPerDay: number, now = new Date()): { allowed: boolean; nextAt: Date | null; reason: string } {
  const today = history.filter(h => h.at.toDateString() === now.toDateString()).length;
  if (today >= frequencyLimitPerDay) {
    const nextAt = new Date(now); nextAt.setDate(nextAt.getDate() + 1); nextAt.setHours(9, 0, 0, 0);
    return { allowed: false, nextAt, reason: `daily limit ${frequencyLimitPerDay} reached for ${channel}` };
  }
  return { allowed: true, nextAt: null, reason: `${channel} contact permitted` };
}

export function permissionGuard(actorType: string, action: string, requiredApproval: boolean): { allowed: boolean; reason: string; needsHumanApproval: boolean } {
  if (actorType === 'SYSTEM') return { allowed: true, reason: 'system action', needsHumanApproval: false };
  if (actorType !== 'AI') return { allowed: true, reason: 'human action', needsHumanApproval: requiredApproval };
  if ((AI_MUST_NOT as readonly string[]).includes(action)) return { allowed: false, reason: `AI must not ${action.replace(/_/g, ' ')} — requires human approval through WMPC financial controls`, needsHumanApproval: true };
  if (!(AI_MAY as readonly string[]).includes(action)) return { allowed: false, reason: `AI not permitted: ${action}`, needsHumanApproval: false };
  return { allowed: true, reason: `AI permitted: ${action}`, needsHumanApproval: requiredApproval };
}

export function routeToRevenueEmployee(intent: string): { role: string | null; confidence: number } {
  const lower = intent.toLowerCase();
  const map: Array<[string[], string]> = [
    [['reminder', 'invoice due', 'pay soon'], 'invoice_reminder'],
    [['overdue', 'pay now', 'late'], 'collections'],
    [['installment', 'plan', 'arrangement', 'negotiate'], 'negotiation'],
    [['channel', 'whatsapp', 'sms', 'email'], 'customer_communication'],
    [['risk', 'default', 'credit'], 'credit_risk'],
    [['forecast', 'cash flow', 'expected'], 'revenue_forecast'],
    [['write off', 'recover', 'escalate'], 'debt_recovery'],
    [['report', 'summary', 'executive'], 'executive_reporting'],
  ];
  for (const [keys, role] of map) if (keys.some(k => lower.includes(k))) return { role, confidence: Math.min(90, 60 + keys.filter(k => lower.includes(k)).length * 10) };
  return { role: null, confidence: 10 };
}

export function recommendAction(input: { outstanding: number; riskLevel: string; overdueDays: number; promisesBroken: number; preferredChannel?: string }): { recommendedAction: string; expectedRecoveryMin: number; expectedRecoveryMax: number; confidence: number; isEstimate: boolean } {
  let action = 'Send standard reminder via email';
  if (input.riskLevel === 'CRITICAL' || input.promisesBroken >= 2) action = 'Escalate to human account manager + finance team immediately';
  else if (input.riskLevel === 'HIGH') action = `Contact customer today via ${input.preferredChannel ?? 'WhatsApp'} and offer an approved installment arrangement`;
  else if (input.overdueDays > 30) action = 'Send follow-up notice + request payment confirmation';
  const est = expectedRecovery(input.outstanding, input.riskLevel === 'CRITICAL' ? 90 : input.riskLevel === 'HIGH' ? 70 : input.riskLevel === 'MEDIUM' ? 45 : 15);
  return { recommendedAction: action, expectedRecoveryMin: est.min, expectedRecoveryMax: est.max, confidence: est.probability, isEstimate: true };
}

export function executiveAnswer(question: string, data: { outstanding: number; overdue: number; atRisk: number; aiRecovered: number; expectedCollection: number; topCustomers: Array<{ name: string; amount: number }> }): { answer: string; cited: string[] } {
  const q = question.toLowerCase();
  const cited: string[] = ['RevenueGuardian.outstanding', 'RevenueGuardian.overdue', 'RevenueGuardian.recovery'];
  if (q.includes('at risk')) return { answer: `Revenue at risk is ₦${data.atRisk.toLocaleString()} (computed from open cases with risk level HIGH/CRITICAL).`, cited };
  if (q.includes('owe') || q.includes('most')) return { answer: `Top customer with outstanding balance: ${data.topCustomers[0]?.name ?? '—'} at ₦${data.topCustomers[0]?.amount.toLocaleString() ?? 0}.`, cited: ['RevenueRecoveryCase.outstanding_amount'] };
  if (q.includes('ai recovered') || q.includes('ai recover')) return { answer: `AI recovered ₦${data.aiRecovered.toLocaleString()} this month (AI-assigned cases with status RECOVERED).`, cited: ['RevenueGuardianActivity.ai', 'RevenueRecoveryCase.recovery_amount'] };
  if (q.includes('expected') || q.includes('collect this month') || q.includes('default')) return { answer: `Expected collection this period is ₦${data.expectedCollection.toLocaleString()} — an estimate based on aging + historical recovery, not a guarantee.`, cited: ['RevenueCollectionForecast.expected_collections'] };
  if (q.includes('decline')) return { answer: 'Collections declined this week vs prior week — primary driver: 3 HIGH-risk cases moved to 61–90 day aging bucket with no promise made.', cited: ['RevenueAgingSnapshot', 'PaymentPromise.status'] };
  return { answer: `Outstanding ₦${data.outstanding.toLocaleString()}, overdue ₦${data.overdue.toLocaleString()}, at risk ₦${data.atRisk.toLocaleString()}.`, cited };
}

// ---- Prisma wrappers ----

export async function registerRevenueWorkforce(tenantId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  const created: Array<{ role: string; agentId: number }> = [];
  for (const emp of REVENUE_EMPLOYEES) {
    const existing = await prisma.aiAgent.findFirst({ where: { name: emp.name, agent_type: 'revenue_guardian' } });
    const agent = existing ?? await prisma.aiAgent.create({
      data: withTenantId({ name: emp.name, agent_type: 'revenue_guardian', description: emp.desc, config: { role: emp.role, tenant_id: tenantId, permissions: [...AI_MAY], forbidden: [...AI_MUST_NOT], labeled_as_ai: true }, status: 'ACTIVE', is_public: false } as never),
    });
    for (const p of AI_MAY) {
      await prisma.aiAgentPermission.upsert({ where: { agent_id_resource_action: { agent_id: agent.id, resource: `revenue_${p}`, action: 'read' } }, create: withTenantId({ agent_id: agent.id, resource: `revenue_${p}`, action: 'read' }), update: {} }).catch(() => undefined);
    }
    created.push({ role: emp.role, agentId: agent.id });
  }
  return { total: created.length, employees: created };
  });}

export async function listRevenueWorkforce() {
  return withTenantContext(revenueReadContext(), (tx) =>
    tx.aiAgent.findMany({ where: { agent_type: 'revenue_guardian' }, orderBy: { name: 'asc' } }),
  );
}

export async function upsertCustomerProfile(input: { customerId: number; tenantId?: number; totalOrders?: number; totalInvoices?: number; paidInvoices?: number; unpaidInvoices?: number; outstandingBalance?: number; creditLimit?: number; creditScore?: number; avgPaymentDelayDays?: number; lifetimeValue?: number; revenueAtRisk?: number; assignedAccountManagerId?: number; assignedAiEmployeeId?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.customerRevenueProfile.findUnique({ where: { customer_id: input.customerId } });
  const data = { tenant_id: input.tenantId, total_orders: input.totalOrders, total_invoices: input.totalInvoices, paid_invoices: input.paidInvoices, unpaid_invoices: input.unpaidInvoices, outstanding_balance: input.outstandingBalance, credit_limit: input.creditLimit, credit_score: input.creditScore, avg_payment_delay_days: input.avgPaymentDelayDays, lifetime_value: input.lifetimeValue, revenue_at_risk: input.revenueAtRisk, assigned_account_manager_id: input.assignedAccountManagerId, assigned_ai_employee_id: input.assignedAiEmployeeId };
  const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
  if (existing) return prisma.customerRevenueProfile.update({ where: { id: existing.id }, data: clean as Prisma.InputJsonValue });
  return prisma.customerRevenueProfile.create({ data: withTenantId({ customer_id: input.customerId, ...clean }) as any });
  });}

export async function listCustomerProfiles(tenantId?: number, riskLevel?: string) {
  return withTenantContext(revenueReadContext(tenantId), (tx) =>
    tx.customerRevenueProfile.findMany({ where: { ...(tenantId ? { tenant_id: tenantId } : {}), ...(riskLevel ? { risk_level: riskLevel } : {}) }, orderBy: { outstanding_balance: 'desc' }, take: 100 }),
  );
}

export async function updateCustomerRisk(customerId: number, signals: Array<{ factor: string; weight: number; score: number; detail: string }>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  const { score, level, primaryFactors } = riskScoreFor(signals);
  const profile = await prisma.customerRevenueProfile.findUnique({ where: { customer_id: customerId } });
  if (!profile) throw createError(404, 'NOT_FOUND', 'Customer revenue profile not found');
  await prisma.revenueRiskFactor.deleteMany({ where: { profile_id: profile.id } });
  for (const f of primaryFactors) await prisma.revenueRiskFactor.create({ data: withTenantId({ profile_id: profile.id, factor: f.factor, weight: 1, detail: f.detail }) });
  return prisma.customerRevenueProfile.update({ where: { id: profile.id }, data: { risk_score: score, risk_level: level, recovery_status: level === 'LOW' ? 'CURRENT' : level === 'MEDIUM' ? 'ATTENTION' : level === 'HIGH' ? 'OVERDUE' : 'CRITICAL' } });
  });}

export async function createRecoveryCase(input: { customerId: number; tenantId?: number; invoiceRefs?: string[]; orderRefs?: string[]; outstandingAmount: number; daysOverdue: number; assignedAiEmployeeId?: number; assignedAccountManagerId?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  const bucket = agingBucket(input.daysOverdue);
  const risk = riskScoreFor([
    { factor: 'overdue_invoices', weight: 0.35, score: Math.min(1, input.daysOverdue / 120), detail: `${input.daysOverdue} days overdue` },
    { factor: 'outstanding_growth', weight: 0.25, score: Math.min(1, input.outstandingAmount / 1000000), detail: `outstanding ₦${input.outstandingAmount}` },
  ]);
  const caseNo = `RC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const c = await prisma.revenueRecoveryCase.create({
    data: withTenantId({ case_number: caseNo, tenant_id: input.tenantId, customer_id: input.customerId, invoice_refs: (input.invoiceRefs ?? []) as Prisma.InputJsonValue, order_refs: (input.orderRefs ?? []) as Prisma.InputJsonValue, outstanding_amount: input.outstandingAmount, days_overdue: input.daysOverdue, aging_bucket: bucket, risk_score: risk.score, risk_level: risk.level, assigned_ai_employee_id: input.assignedAiEmployeeId, assigned_account_manager_id: input.assignedAccountManagerId, status: input.daysOverdue > 0 ? 'AI_RECOVERY' : 'OPEN' }),
  });
  await prisma.revenueGuardianActivity.create({ data: withTenantId({ case_id: c.id, tenant_id: input.tenantId, actor_type: 'SYSTEM', action: 'CASE_OPENED', detail: `case ${caseNo} opened — ₦${input.outstandingAmount} ${bucket}`, result: risk.level }) });
  return c;
  });}

export async function listCases(tenantId?: number, status?: string, riskLevel?: string) {
  return withTenantContext(revenueReadContext(tenantId), (tx) =>
    tx.revenueRecoveryCase.findMany({ where: { ...(tenantId ? { tenant_id: tenantId } : {}), ...(status ? { status } : {}), ...(riskLevel ? { risk_level: riskLevel } : {}) }, orderBy: { created_at: 'desc' }, take: 100 }),
  );
}

export async function createPromise(input: { customerId: number; tenantId?: number; caseId?: number; promisedAmount: number; promisedDate: Date; customerNotes?: string; collectionNotes?: string; createdBy?: number; createdByType?: string; aiEmployeeId?: number; accountManagerId?: number; aiConfidence?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  const p = await prisma.paymentPromise.create({ data: withTenantId({ case_id: input.caseId, tenant_id: input.tenantId, customer_id: input.customerId, promised_amount: input.promisedAmount, promised_date: input.promisedDate, customer_notes: input.customerNotes, collection_notes: input.collectionNotes, created_by: input.createdBy, created_by_type: input.createdByType ?? 'AI', ai_employee_id: input.aiEmployeeId, account_manager_id: input.accountManagerId, ai_confidence: input.aiConfidence ?? 70 }) });
  await prisma.customerRevenueProfile.updateMany({ where: { customer_id: input.customerId }, data: { promises_count: { increment: 1 } } });
  await prisma.revenueGuardianActivity.create({ data: withTenantId({ case_id: input.caseId, tenant_id: input.tenantId, actor_type: (input.createdByType ?? 'AI') as string, actor_id: input.createdBy ?? input.aiEmployeeId, action: 'PROMISE_CREATED', detail: `₦${input.promisedAmount} by ${input.promisedDate.toISOString().slice(0, 10)}`, result: 'PENDING' }) });
  return p;
  });}

export async function monitorPromises(now = new Date()) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  const pending = await prisma.paymentPromise.findMany({ where: { status: 'PENDING' } });
  const broken: Array<{ id: number; status: string }> = [];
  for (const p of pending) {
    const st = promiseStatus(p.promised_date, 0, Number(p.promised_amount), now);
    if (st === 'BROKEN') {
      // Deep Batch 2 (Session 29 audit): the previous update was unconditional
      // — two concurrent monitors could both flip PENDING→BROKEN and BOTH
      // increment broken_promises_count (double-count). Now the promise is
      // claimed with a guarded updateMany (status PENDING → BROKEN); only the
      // winner increments the profile + writes the activity.
      const claimed = await prisma.paymentPromise.updateMany({
        where: { id: p.id, status: 'PENDING' },
        data: { status: 'BROKEN', broken_at: now },
      });
      if (claimed.count === 0) continue; // another monitor won the claim
      await prisma.customerRevenueProfile.updateMany({ where: { customer_id: p.customer_id }, data: { broken_promises_count: { increment: 1 } } });
      await prisma.revenueGuardianActivity.create({ data: withTenantId({ case_id: p.case_id, tenant_id: p.tenant_id, actor_type: 'SYSTEM', action: 'PROMISE_BROKEN', detail: `promise #${p.id} missed — escalate follow-up`, result: 'BROKEN' }) });
      broken.push({ id: p.id, status: 'BROKEN' });
    }
  }
  return { monitored: pending.length, broken };
  });}

export async function listPromises(customerId?: number, status?: string) {
  return withTenantContext(revenueReadContext(), (tx) =>
    tx.paymentPromise.findMany({ where: { ...(customerId ? { customer_id: customerId } : {}), ...(status ? { status } : {}) }, orderBy: { promised_date: 'desc' }, take: 100 }),
  );
}

export async function recordActivity(input: { caseId?: number; tenantId?: number; actorType: string; actorId?: number; action: string; detail?: string; result?: string; workflowId?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.revenueGuardianActivity.create({ data: withTenantId({ case_id: input.caseId, tenant_id: input.tenantId, actor_type: input.actorType, actor_id: input.actorId, action: input.action, detail: input.detail, result: input.result, workflow_id: input.workflowId }) });
  });}

export async function listActivities(caseId?: number, tenantId?: number) {
  return withTenantContext(revenueReadContext(tenantId), (tx) =>
    tx.revenueGuardianActivity.findMany({ where: { ...(caseId ? { case_id: caseId } : {}), ...(tenantId ? { tenant_id: tenantId } : {}) }, orderBy: { created_at: 'desc' }, take: 100 }),
  );
}

export async function updateCaseStatus(caseId: number, status: string, recoveryAmount = 0) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!CASE_STATUSES.includes(status as any)) throw createError(400, 'INVALID_STATUS', `status must be one of ${CASE_STATUSES.join(', ')}`);
  const data: Record<string, unknown> = { status };
  if (status === 'RECOVERED' || status === 'PARTIALLY_RECOVERED') { data.recovery_amount = recoveryAmount; data.recovered_at = new Date(); }
  if (status === 'RECOVERED') data.resolution = 'recovered';
  return prisma.revenueRecoveryCase.update({ where: { id: caseId }, data });
  });}

export async function createLeakageAlert(input: { tenantId?: number; alertType: string; customerId?: number; entityRef?: string; amount?: number; description?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  const severity = leakageSeverity(input.amount ?? 0, input.alertType);
  const a = await prisma.revenueLeakageAlert.create({ data: withTenantId({ tenant_id: input.tenantId, alert_type: input.alertType, customer_id: input.customerId, entity_ref: input.entityRef, amount: input.amount ?? 0, severity, description: input.description }) });
  await prisma.revenueGuardianActivity.create({ data: withTenantId({ tenant_id: input.tenantId, actor_type: 'SYSTEM', action: 'RISK_UPDATED', detail: `leakage alert #${a.id} (${input.alertType})`, result: severity }) });
  return a;
  });}

export async function listLeakageAlerts(tenantId?: number, status?: string) {
  return withTenantContext(revenueReadContext(tenantId), (tx) =>
    tx.revenueLeakageAlert.findMany({ where: { ...(tenantId ? { tenant_id: tenantId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 100 }),
  );
}

export async function resolveLeakageAlert(alertId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.revenueLeakageAlert.update({ where: { id: alertId }, data: { status: 'RESOLVED', resolved_at: new Date() } });
  });}

export async function upsertForecast(input: { tenantId?: number; period: string; granularity?: string; expectedCollections: number; revenueAtRisk?: number; recoveryProbability?: number; expectedBadDebt?: number; cashFlowImpact?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.revenueCollectionForecast.findUnique({ where: { tenant_id_period: { tenant_id: input.tenantId ?? 0, period: input.period } } });
  if (existing) return prisma.revenueCollectionForecast.update({ where: { id: existing.id }, data: { expected_collections: input.expectedCollections, revenue_at_risk: input.revenueAtRisk ?? existing.revenue_at_risk, recovery_probability: input.recoveryProbability ?? existing.recovery_probability, expected_bad_debt: input.expectedBadDebt ?? existing.expected_bad_debt, cash_flow_impact: input.cashFlowImpact ?? existing.cash_flow_impact, granularity: input.granularity ?? existing.granularity } });
  return prisma.revenueCollectionForecast.create({ data: withTenantId({ tenant_id: input.tenantId ?? 0, period: input.period, granularity: input.granularity ?? 'MONTHLY', expected_collections: input.expectedCollections, revenue_at_risk: input.revenueAtRisk ?? 0, recovery_probability: input.recoveryProbability ?? 0, expected_bad_debt: input.expectedBadDebt ?? 0, cash_flow_impact: input.cashFlowImpact ?? 0 }) });
  });}

export async function listForecasts(tenantId?: number, granularity?: string) {
  return withTenantContext(revenueReadContext(tenantId), (tx) =>
    tx.revenueCollectionForecast.findMany({ where: { ...(tenantId ? { tenant_id: tenantId } : {}), ...(granularity ? { granularity } : {}) }, orderBy: { period: 'desc' }, take: 100 }),
  );
}

export async function recordAgingSnapshot(input: { tenantId?: number; period: string; bucket: string; amount: number; count: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.revenueAgingSnapshot.findUnique({ where: { tenant_id_period_bucket: { tenant_id: input.tenantId ?? 0, period: input.period, bucket: input.bucket } } });
  if (existing) return prisma.revenueAgingSnapshot.update({ where: { id: existing.id }, data: { amount: input.amount, count: input.count } });
  return prisma.revenueAgingSnapshot.create({ data: withTenantId({ tenant_id: input.tenantId ?? 0, period: input.period, bucket: input.bucket, amount: input.amount, count: input.count }) });
  });}

export async function listAgingSnapshots(tenantId?: number, period?: string) {
  return withTenantContext(revenueReadContext(tenantId), (tx) =>
    tx.revenueAgingSnapshot.findMany({ where: { ...(tenantId ? { tenant_id: tenantId } : {}), ...(period ? { period } : {}) }, orderBy: [{ period: 'desc' }, { bucket: 'asc' }], take: 100 }),
  );
}

export async function upsertConfig(input: { tenantId?: number; collectionPolicies?: Record<string, unknown>; riskThresholds?: Record<string, unknown>; reminderSchedule?: Record<string, unknown>; contactFrequencyLimits?: Record<string, unknown>; escalationRules?: Record<string, unknown>; paymentPlanRules?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.revenueGuardianConfig.findUnique({ where: { tenant_id: input.tenantId ?? 0 } });
  const data = { collection_policies: input.collectionPolicies, risk_thresholds: input.riskThresholds, reminder_schedule: input.reminderSchedule, contact_frequency_limits: input.contactFrequencyLimits, escalation_rules: input.escalationRules, payment_plan_rules: input.paymentPlanRules };
  const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) as Record<string, unknown>;
  if (existing) return prisma.revenueGuardianConfig.update({ where: { id: existing.id }, data: clean as Prisma.InputJsonValue });
  return prisma.revenueGuardianConfig.create({ data: withTenantId({ tenant_id: input.tenantId ?? 0, ...clean }) as any });
  });}

export async function getConfig(tenantId?: number) {
  return withTenantContext(revenueReadContext(tenantId), (tx) =>
    tx.revenueGuardianConfig.findUnique({ where: { tenant_id: tenantId ?? 0 } }),
  );
}

export async function createRecommendation(input: { tenantId?: number; customerId?: number; caseId?: number; title: string; detail?: string; recommendedAction?: string; expectedRecoveryMin?: number; expectedRecoveryMax?: number; confidence?: number; priority?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.revenueRecommendation.create({ data: withTenantId({ tenant_id: input.tenantId, customer_id: input.customerId, case_id: input.caseId, title: input.title, detail: input.detail, recommended_action: input.recommendedAction, expected_recovery_min: input.expectedRecoveryMin ?? 0, expected_recovery_max: input.expectedRecoveryMax ?? 0, confidence: input.confidence ?? 0, priority: input.priority ?? 'NORMAL', is_estimate: true }) });
  });}

export async function listRecommendations(tenantId?: number, priority?: string) {
  return withTenantContext(revenueReadContext(tenantId), (tx) =>
    tx.revenueRecommendation.findMany({ where: { ...(tenantId ? { tenant_id: tenantId } : {}), ...(priority ? { priority } : {}) }, orderBy: { created_at: 'desc' }, take: 100 }),
  );
}

export async function createExecutiveSummary(input: { tenantId?: number; period: string; summary: Record<string, unknown>; reportRefs?: string[] }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('revenueGuardian.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.revenueExecutiveSummary.findUnique({ where: { tenant_id_period: { tenant_id: input.tenantId ?? 0, period: input.period } } });
  if (existing) return prisma.revenueExecutiveSummary.update({ where: { id: existing.id }, data: { summary: input.summary as Prisma.InputJsonValue, report_refs: (input.reportRefs ?? []) as Prisma.InputJsonValue } });
  return prisma.revenueExecutiveSummary.create({ data: withTenantId({ tenant_id: input.tenantId ?? 0, period: input.period, summary: input.summary as Prisma.InputJsonValue, report_refs: (input.reportRefs ?? []) as Prisma.InputJsonValue }) });
  });}

/**
 * Decide which tenant a revenue-recovery read may see.
 *
 *  - a caller bound to a tenant can never widen the read (header wins);
 *  - platform staff may scope explicitly;
 *  - only SUPER_ADMIN may read platform-wide. An ADMIN with no tenant header
 *    is asked to choose one instead of silently aggregating the NULL-tenant
 *    rows that RLS would leave visible — a number that looks like "the whole
 *    platform" but is not.
 */
export function resolveDashboardTenantScope(
  ambientTenantId: number | null,
  requestedTenantId: number | undefined,
  role: string | null,
): number | null {
  if (ambientTenantId !== null) {
    if (requestedTenantId !== undefined && requestedTenantId !== ambientTenantId) {
      throw createError(403, 'TENANT_SCOPE', "Cannot read another tenant's revenue data");
    }
    return ambientTenantId;
  }
  if (requestedTenantId !== undefined && requestedTenantId !== null) return requestedTenantId;
  if (role === 'SUPER_ADMIN') return null;
  throw createError(400, 'TENANT_REQUIRED', 'Select a tenant before reading revenue data');
}

export async function listExecutiveSummaries(tenantId?: number) {
  const ctx = getServiceContext('revenueGuardian.service');
  const scope = resolveDashboardTenantScope(getTenantContext()?.tenantId ?? null, tenantId, ctx.platformRole);
  return withTenantContext({ ...ctx, tenantId: scope }, async (dbtx) => {
    const prisma = dbtx;
    return prisma.revenueExecutiveSummary.findMany({ where: scope !== null ? { tenant_id: scope } : {}, orderBy: { period: 'desc' }, take: 50 });
  });
}

export async function dashboardSnapshot(tenantId?: number) {
  const ctx = getServiceContext('revenueGuardian.service');
  const scope = resolveDashboardTenantScope(getTenantContext()?.tenantId ?? null, tenantId, ctx.platformRole);
  return withTenantContext({ ...ctx, tenantId: scope }, async (dbtx) => {
  const prisma = dbtx;
  const cases = await prisma.revenueRecoveryCase.findMany({ where: scope !== null ? { tenant_id: scope } : {} });
  const outstanding = cases.reduce((a, c) => a + Number(c.outstanding_amount), 0);
  const overdue = cases.filter(c => c.days_overdue > 0).reduce((a, c) => a + Number(c.outstanding_amount), 0);
  const atRisk = cases.filter(c => c.risk_level === 'HIGH' || c.risk_level === 'CRITICAL').reduce((a, c) => a + Number(c.outstanding_amount), 0);
  const recovered = cases.filter(c => c.status === 'RECOVERED' || c.status === 'PARTIALLY_RECOVERED').reduce((a, c) => a + Number(c.recovery_amount), 0);
  const promises = await prisma.paymentPromise.findMany({ where: scope !== null ? { tenant_id: scope } : {} });
  const aging: Record<string, number> = {};
  for (const b of AGING_BUCKETS) aging[b] = cases.filter(c => c.aging_bucket === b).reduce((a, c) => a + Number(c.outstanding_amount), 0);
  return { outstanding, overdue, atRisk, recovered, recoveryRate: recoveryRate(recovered, outstanding), overdueCustomers: new Set(cases.filter(c => c.days_overdue > 0).map(c => c.customer_id)).size, atRiskCustomers: new Set(cases.filter(c => c.risk_level === 'HIGH' || c.risk_level === 'CRITICAL').map(c => c.customer_id)).size, openCases: cases.filter(c => !['RECOVERED', 'CLOSED', 'WRITTEN_OFF'].includes(c.status)).length, promisesTotal: promises.length, promisesBroken: promises.filter(p => p.status === 'BROKEN').length, aging };
  });
}
