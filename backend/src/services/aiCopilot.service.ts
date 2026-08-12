import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Session 15 Step 137 — AI Commerce Copilot
// Customer AI (shopping assistant, product discovery, gift finder, size/fit advisor, order/return assistant)
// Vendor AI (product writer, SEO optimizer, pricing/inventory advisor, marketing/support assistant)
// Admin AI (executive reports, fraud summaries, security insights, compliance assistant)
// Reuses AiAgent/AiModel OS (Step 181) — copilot is specialization, not new framework.
// ============================================================

export const COPILOT_ROLES = ['CUSTOMER', 'VENDOR', 'ADMIN'] as const;
export const CUSTOMER_CONTEXTS = ['shopping_assistant', 'product_discovery', 'gift_finder', 'size_fit', 'order_return'] as const;
export const VENDOR_CONTEXTS = ['product_writer', 'seo_optimizer', 'pricing_advisor', 'inventory_advisor', 'marketing_assistant', 'support_assistant'] as const;
export const ADMIN_CONTEXTS = ['executive_report', 'fraud_summary', 'security_insights', 'compliance_assistant'] as const;

export function detectIntent(message: string): { intent: string; confidence: number } {
  const msg = message.toLowerCase();
  if (/(return|refund|exchange)/.test(msg)) return { intent: 'return_request', confidence: 85 };
  if (/(buy|purchase|order|cart)/.test(msg)) return { intent: 'product_search', confidence: 80 };
  if (/(price|pricing|discount|coupon)/.test(msg)) return { intent: 'pricing_advice', confidence: 75 };
  if (/(size|fit|measurement)/.test(msg)) return { intent: 'size_fit', confidence: 80 };
  if (/(gift|present|for.*friend|birthday)/.test(msg)) return { intent: 'gift_finder', confidence: 70 };
  if (/(seo|description|title|keyword)/.test(msg)) return { intent: 'seo_optimization', confidence: 75 };
  if (/(fraud|scam|security)/.test(msg)) return { intent: 'fraud_summary', confidence: 80 };
  return { intent: 'general', confidence: 50 };
}

export function suggestedToolsForIntent(intent: string): string[] {
  const map: Record<string, string[]> = {
    product_search: ['search', 'recommendation', 'inventory'],
    return_request: ['order', 'return', 'refund'],
    pricing_advice: ['pricing', 'promotion', 'analytics'],
    size_fit: ['product', 'review', 'attribute'],
    gift_finder: ['recommendation', 'search', 'occasion'],
    seo_optimization: ['seo', 'ai_model', 'content'],
    fraud_summary: ['fraud', 'security_event', 'risk_score'],
    executive_report: ['bi_report', 'revenue_forecast', 'marketplace_health'],
  };
  return map[intent] ?? ['search'];
}

export async function createSession(userId: number, role: string, contextType: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiCopilot.service'), async (dbtx) => {
  const prisma = dbtx;

  const validRoles = ['CUSTOMER', 'VENDOR', 'ADMIN'];
  if (!validRoles.includes(role)) throw createError(400, 'INVALID_ROLE', `Role must be ${validRoles.join(', ')}`);
  return prisma.aiCopilotSession.create({ data: withTenantId({ user_id: userId, role, context_type: contextType, status: 'ACTIVE' }) });
  });}

export async function sendMessage(sessionId: number, sender: string, message: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiCopilot.service'), async (dbtx) => {
  const prisma = dbtx;

  const session = await prisma.aiCopilotSession.findUnique({ where: { id: sessionId } });
  if (!session) throw createError(404, 'NOT_FOUND', 'Session not found');
  if (session.status !== 'ACTIVE') throw createError(400, 'SESSION_CLOSED', 'Session closed');

  const intent = detectIntent(message);
  const tools = suggestedToolsForIntent(intent.intent);

  // Save user message
  await prisma.aiCopilotMessage.create({
    data: withTenantId({ session_id: sessionId, sender, message, intent: intent.intent, tools_used: tools as any }),
  });

  // Simulate AI response (in prod, calls AiModel/AiAgent OS)
  const aiResponse = `AI Copilot (${session.context_type}) — intent: ${intent.intent} (${intent.confidence}% confidence). Tools: ${tools.join(', ')}. For "${message}", I suggest: ${intent.intent === 'product_search' ? 'Check our top-rated products in relevant categories' : intent.intent === 'seo_optimization' ? 'Use auto-generated SEO title/desc + Product schema + high-converting keywords' : 'Let me analyze and provide insights.'}`;

  const aiMsg = await prisma.aiCopilotMessage.create({
    data: withTenantId({ session_id: sessionId, sender: 'ai', message: aiResponse, intent: intent.intent, tools_used: tools as any }),
  });

  return { userMessage: message, aiMessage: aiMsg, intent, tools };
  });}

export async function getSessionHistory(sessionId: number) {
  return prisma.aiCopilotMessage.findMany({ where: { session_id: sessionId }, orderBy: { created_at: 'asc' } });
}

export async function listUserSessions(userId: number) {
  return prisma.aiCopilotSession.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' }, take: 20, include: { messages: { take: 1, orderBy: { created_at: 'desc' } } } });
}
