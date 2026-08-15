import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 197 — Commerce Automation Engine (Part XVI)
// Extends the existing workflow system (Workflow/WorkflowRun)
// with commerce-specific triggers, conditions, actions, delays,
// branching, retry logic, failure handling, and execution logs.
// 
// Do NOT duplicate the existing workflow engine — EXTEND it.
// ============================================================

export function automationPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'commerceAutomation.service',
    requestId: undefined,
  };
}

// ---- Commerce automation triggers ----

export const COMMERCE_TRIGGERS = {
  'order.created': { label: 'Order Created', description: 'When a new order is created', entityType: 'order' },
  'order.paid': { label: 'Order Paid', description: 'When an order payment is confirmed', entityType: 'order' },
  'order.cancelled': { label: 'Order Cancelled', description: 'When an order is cancelled', entityType: 'order' },
  'order.completed': { label: 'Order Completed', description: 'When an order is delivered and completed', entityType: 'order' },
  'payment.success': { label: 'Payment Successful', description: 'When a payment is successfully processed', entityType: 'payment' },
  'payment.failed': { label: 'Payment Failed', description: 'When a payment fails', entityType: 'payment' },
  'payment.refunded': { label: 'Payment Refunded', description: 'When a payment is refunded', entityType: 'payment' },
  'cart.abandoned': { label: 'Cart Abandoned', description: 'When a cart session has been inactive for the configured period', entityType: 'cart' },
  'refund.created': { label: 'Refund Created', description: 'When a refund request is created', entityType: 'refund' },
  'refund.completed': { label: 'Refund Completed', description: 'When a refund is completed', entityType: 'refund' },
  'review.created': { label: 'Review Created', description: 'When a new review is submitted', entityType: 'review' },
  'inventory.low': { label: 'Inventory Low', description: 'When a product stock falls below threshold', entityType: 'inventory' },
  'inventory.out_of_stock': { label: 'Out of Stock', description: 'When a product runs out of stock', entityType: 'inventory' },
  'promotion.started': { label: 'Promotion Started', description: 'When a scheduled promotion activates', entityType: 'promotion' },
  'promotion.ended': { label: 'Promotion Ended', description: 'When a scheduled promotion expires', entityType: 'promotion' },
  'subscription.created': { label: 'Subscription Created', description: 'When a new subscription is created', entityType: 'subscription' },
  'subscription.renewed': { label: 'Subscription Renewed', description: 'When a subscription is renewed', entityType: 'subscription' },
  'subscription.cancelled': { label: 'Subscription Cancelled', description: 'When a subscription is cancelled', entityType: 'subscription' },
  'subscription.payment_failed': { label: 'Subscription Payment Failed', description: 'When a subscription payment fails', entityType: 'subscription' },
  'gift_card.issued': { label: 'Gift Card Issued', description: 'When a gift card is issued', entityType: 'gift_card' },
  'gift_card.redeemed': { label: 'Gift Card Redeemed', description: 'When a gift card is redeemed', entityType: 'gift_card' },
  'affiliate.conversion': { label: 'Affiliate Conversion', description: 'When an affiliate referral converts to a sale', entityType: 'affiliate' },
} as const;

export type CommerceTrigger = keyof typeof COMMERCE_TRIGGERS;

// ---- Pre-built action templates ----

export const COMMERCE_ACTIONS = {
  'send_notification': { label: 'Send Notification', description: 'Send in-app notification', params: ['type', 'title', 'body'] },
  'send_email': { label: 'Send Email', description: 'Send transactional email', params: ['template', 'subject', 'recipient'] },
  'notify_vendor': { label: 'Notify Vendor', description: 'Send notification to the vendor', params: ['message'] },
  'notify_customer': { label: 'Notify Customer', description: 'Send notification to the customer', params: ['message'] },
  'update_order_status': { label: 'Update Order Status', description: 'Change the order status', params: ['status'] },
  'trigger_fulfillment': { label: 'Trigger Fulfillment', description: 'Begin order fulfillment process', params: [] },
  'apply_refund': { label: 'Apply Refund', description: 'Automatically apply a refund', params: ['reason'] },
  'add_to_campaign': { label: 'Add to Campaign', description: 'Add customer to a marketing campaign', params: ['campaign_id'] },
  'send_promotion_coupon': { label: 'Send Promotion Coupon', description: 'Send a coupon code to the customer', params: ['coupon_type', 'value'] },
  'restock_alert': { label: 'Restock Alert', description: 'Alert vendor to restock a product', params: ['product_id'] },
  'flag_for_review': { label: 'Flag for Review', description: 'Flag entity for manual review', params: ['reason'] },
  'log_event': { label: 'Log Event', description: 'Record an audit log entry', params: ['event_type', 'detail'] },
} as const;

export type CommerceAction = keyof typeof COMMERCE_ACTIONS;

// ---- Create an automation rule ----

export interface AutomationRuleInput {
  name: string;
  trigger: CommerceTrigger;
  conditions?: Array<{
    field: string;      // e.g. "order.total", "payment.status"
    operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'in';
    value: unknown;
  }>;
  actions: Array<{
    type: CommerceAction;
    params: Record<string, unknown>;
    delayMinutes?: number;     // delay before executing this action
    retryCount?: number;       // max retry attempts on failure
    retryDelayMs?: number;     // ms between retries
  }>;
  isActive?: boolean;
  createdBy?: number;
}

export async function createAutomationRule(input: AutomationRuleInput) {
  // Convert to workflow nodes
  const nodes: any[] = [];

  // Condition node
  const conditions = input.conditions ?? [];
  if (conditions.length > 0) {
    nodes.push({
      type: 'condition',
      config: { conditions },
      next: 1,
    });
  }

  // Action nodes
  for (let i = 0; i < input.actions.length; i++) {
    const action = input.actions[i];
    nodes.push({
      type: 'action',
      config: {
        actionType: action.type,
        params: action.params,
        delayMinutes: action.delayMinutes ?? 0,
        retryCount: action.retryCount ?? 3,
        retryDelayMs: action.retryDelayMs ?? 5000,
      },
      next: i < input.actions.length - 1 ? i + (conditions.length > 0 ? 2 : 1) : -1,
    });
  }

  // Store the automation metadata in the workflow record
  return withTenantContext(getServiceContext('commerceAutomation.service'), async (dbtx) => {
    // Use the existing workflow engine
    const { createWorkflow } = await import('./workflow.service.js');
    return createWorkflow(input.createdBy ?? 0, {
      name: input.name,
      trigger: input.trigger,
      nodes,
    });
  });
}

// ---- List automation rules ----

export async function listAutomationRules(activeOnly = false) {
  return withTenantContext(automationPlatformContext(), async (dbtx) => {
    const where: any = {};
    if (activeOnly) where.is_active = true;

    return dbtx.workflow.findMany({
      where,
      include: { _count: { select: { runs: true } } },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
  });
}

// ---- Trigger an automation event ----

export async function triggerAutomationEvent(trigger: CommerceTrigger, context: Record<string, unknown>) {
  const { triggerWorkflow } = await import('./workflow.service.js');
  return triggerWorkflow(trigger, context);
}

// ---- List execution runs ----

export async function listAutomationRuns(workflowId?: number, limit = 20) {
  return withTenantContext(automationPlatformContext(), async (dbtx) => {
    const where: any = {};
    if (workflowId) where.workflow_id = workflowId;

    return dbtx.workflowRun.findMany({
      where,
      include: { workflow: { select: { id: true, name: true, trigger: true } } },
      orderBy: { started_at: 'desc' },
      take: limit,
    });
  });
}

// ---- Retry a failed automation run ----

export async function retryAutomationRun(runId: number) {
  const { rollbackRun, triggerWorkflow } = await import('./workflow.service.js');
  const run = await withTenantContext(automationPlatformContext(), async (dbtx) => {
    return dbtx.workflowRun.findUnique({
      where: { id: runId },
      include: { workflow: true },
    });
  });
  if (!run) throw createError(404, 'RUN_NOT_FOUND', 'Run not found');
  if (run.status !== 'FAILED') throw createError(400, 'NOT_FAILED', 'Only failed runs can be retried');

  await rollbackRun(runId, 'system');
  return triggerWorkflow(run.workflow.trigger as CommerceTrigger, run.context as Record<string, unknown>);
}

// ---- Automation logs ----

export async function getAutomationLogs(workflowId: number) {
  return withTenantContext(automationPlatformContext(), async (dbtx) => {
    return dbtx.workflowAuditLog.findMany({
      where: { workflow_id: workflowId },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
  });
}

// ---- Commerce event handler ----
// Called by order/payment/cart/subscription services to trigger automations.

export async function handleCommerceEvent(trigger: CommerceTrigger, entityId: number, context?: Record<string, unknown>) {
  try {
    const { triggerWorkflow } = await import('./workflow.service.js');
    await triggerWorkflow(trigger, {
      trigger,
      entityId,
      timestamp: new Date().toISOString(),
      ...(context ?? {}),
    });
  } catch {
    // Event handling must never fail the primary operation
  }
}

// ---- Get available triggers and actions (for frontend rule builder) ----

export function getAvailableTriggers() {
  return Object.entries(COMMERCE_TRIGGERS).map(([key, val]) => ({
    key,
    ...val,
  }));
}

export function getAvailableActions() {
  return Object.entries(COMMERCE_ACTIONS).map(([key, val]) => ({
    key,
    ...val,
  }));
}

// ---- Condition evaluator ----

export function evaluateCondition(
  condition: { field: string; operator: string; value: unknown },
  context: Record<string, unknown>
): boolean {
  const actual = getNestedValue(context, condition.field);
  if (actual === undefined) return false;

  switch (condition.operator) {
    case 'eq': return actual === condition.value;
    case 'neq': return actual !== condition.value;
    case 'gt': return Number(actual) > Number(condition.value);
    case 'gte': return Number(actual) >= Number(condition.value);
    case 'lt': return Number(actual) < Number(condition.value);
    case 'lte': return Number(actual) <= Number(condition.value);
    case 'contains': return String(actual).toLowerCase().includes(String(condition.value).toLowerCase());
    case 'in': return Array.isArray(condition.value) && condition.value.includes(actual);
    default: return false;
  }
}

function getNestedValue(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce((acc: any, part) => acc?.[part], obj);
}

// ---- Suggested automation templates ----

export const AUTOMATION_TEMPLATES = [
  {
    name: 'Order Confirmation',
    trigger: 'order.paid',
    conditions: [],
    actions: [
      { type: 'notify_customer', params: { message: 'Your order #{{order.order_number}} has been paid and is being processed.' } },
      { type: 'notify_vendor', params: { message: 'New paid order #{{order.order_number}} from {{order.customer_name}}.' } },
      { type: 'trigger_fulfillment', params: {} },
    ],
  },
  {
    name: 'Abandoned Cart Reminder',
    trigger: 'cart.abandoned',
    conditions: [{ field: 'cart.total', operator: 'gt', value: 0 }],
    actions: [
      { type: 'notify_customer', params: { message: 'You left items in your cart! Complete your order now.' }, delayMinutes: 60 },
    ],
  },
  {
    name: 'Low Stock Alert',
    trigger: 'inventory.low',
    conditions: [],
    actions: [
      { type: 'notify_vendor', params: { message: 'Product {{inventory.product_name}} is running low on stock ({{inventory.stock}} remaining).' } },
      { type: 'log_event', params: { event_type: 'low_stock_alert', detail: 'Vendor notified of low stock' } },
    ],
  },
  {
    name: 'Subscription Renewal Reminder',
    trigger: 'subscription.renewed',
    conditions: [],
    actions: [
      { type: 'notify_customer', params: { message: 'Your subscription has been renewed successfully.' } },
      { type: 'log_event', params: { event_type: 'subscription_renewed', detail: 'Subscription renewed' } },
    ],
  },
  {
    name: 'New Review Notification',
    trigger: 'review.created',
    conditions: [],
    actions: [
      { type: 'notify_vendor', params: { message: 'You received a new {{review.rating}}★ review on {{review.product_name}}.' } },
    ],
  },
  {
    name: 'Refund Processing',
    trigger: 'refund.created',
    conditions: [{ field: 'refund.amount', operator: 'gt', value: 0 }],
    actions: [
      { type: 'notify_customer', params: { message: 'Your refund request #{{refund.id}} is being processed.' } },
      { type: 'notify_vendor', params: { message: 'Refund #{{refund.id}} of {{refund.amount}} has been requested.' } },
    ],
  },
  {
    name: 'Gift Card Issued Notification',
    trigger: 'gift_card.issued',
    conditions: [],
    actions: [
      { type: 'notify_customer', params: { message: 'Your gift card has been issued! Check your email for the code.' } },
    ],
  },
];