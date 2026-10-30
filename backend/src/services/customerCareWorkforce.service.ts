import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 46 (2026-08-12) — Customer Care workforce read posture.
// Agent profiles / escalations / analytics / supervision are AUTH
// admin consoles (not user-filtered). listCareConversations splits
// customer-owned (record-derived) vs admin platform.
// ------------------------------------------------------------------
export function customerCarePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'customerCareWorkforce.admin',
    requestId: undefined,
  };
}

export function customerCareUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'customerCareWorkforce.user',
    requestId: undefined,
  };
}

export async function resolveCustomerCareUserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ============================================================
// Session 27 — 200 AI Customer Care Agent Workforce & Visual
// Product Recommendation System (v4.8 Step 181 specialization).
// Structured identity profiles, multi-signal routing (intent +
// language + region + priority + load), conversational visual
// product discovery (image embedding → vector similarity →
// ranked lookalike/cheaper/premium/different-color), natural
// language filter refinement, memory + context continuity,
// intelligent handoff, human escalation, supervisory layer,
// performance analytics. Reuses the AiAgent OS registry/memory/
// sessions (Step 181), Conversation/ChatMessage for human
// handoff, Search hybrid scoring (Step 171), Recommendation
// Engine, ProductMedia — no duplicate stacks.
// ============================================================

export const CARE_DEPARTMENTS = [
  { name: 'Marketplace Support', slug: 'marketplace-support', intents: ['how to sell', 'marketplace', 'listing', 'fee', 'commission', 'category', 'store', 'navigate'] },
  { name: 'Product Specialists', slug: 'product-specialists', intents: ['product', 'specs', 'size', 'color', 'warranty', 'compatibility', 'fashion', 'beauty', 'electronics', 'food', 'home', 'automotive', 'digital', 'service', 'like this', 'similar', 'cheaper', 'premium'] },
  { name: 'Order Support', slug: 'order-support', intents: ['order status', 'my order', 'tracking', 'cancel order', 'delivery', 'return'] },
  { name: 'Payment Support', slug: 'payment-support', intents: ['payment', 'card failed', 'bank transfer', 'refund', 'invoice', 'wallet', 'gift card'] },
  { name: 'Vendor Support', slug: 'vendor-support', intents: ['vendor', 'seller', 'payout', 'withdrawal', 'kyc', 'store management', 'listing', 'affiliate'] },
  { name: 'Affiliate Support', slug: 'affiliate-support', intents: ['affiliate', 'commission', 'referral', 'link', 'earnings', 'promote'] },
  { name: 'Event & Ticket Support', slug: 'event-ticket-support', intents: ['ticket', 'event', 'refund ticket', 'reschedule', 'seat', 'venue'] },
  { name: 'Travel & Service Support', slug: 'travel-service-support', intents: ['flight', 'hotel', 'booking', 'travel', 'service provider'] },
  { name: 'Dispute & Escalation Support', slug: 'dispute-escalation', intents: ['dispute', 'complaint', 'escalate', 'manager', 'fraud', 'refund dispute'] },
] as const;

export const PERSONALITIES = ['Friendly, warm, helpful', 'Professional, precise, calm', 'Energetic, upbeat, encouraging', 'Empathetic, patient, reassuring', 'Direct, efficient, confident', 'Playful, approachable, witty', 'Detail-oriented, thorough, methodical', 'Warm, knowledgeable, reassuring'] as const;

export const STYLES = ['Conversational and concise', 'Professional and structured', 'Warm and expressive', 'Clear and direct', 'Friendly and informal', 'Calm and methodical', 'Helpful and engaging', 'Succinct and precise'] as const;

export const GENDERS = ['feminine', 'masculine', 'neutral'] as const;

export const GREETINGS = [
  "Hi! I'm {name}. I can help you find products, track your order, or answer questions about your purchase.",
  "Hello! I'm {name}. I can help you with payments, vendors, orders, and marketplace services.",
  "Hi there! I'm {name}. How can I assist you today?",
  "Welcome! I'm {name}, your {department} specialist. What can I do for you?",
] as const;

export function buildAgentIdentities(roster: Array<{ name: string; department: string; specialization: string; languages: string[]; escalation: string }>): Array<{
  display_name: string; avatar_seed: string; gender_presentation: string; personality: string; communication_style: string;
  languages: string[]; expertise: string; greeting: string; department: string;
}> {
  return roster.map((a, i) => {
    const gender = GENDERS[i % 3] as string;
    const personality = PERSONALITIES[i % PERSONALITIES.length] as string;
    const style = STYLES[(i + 1) % STYLES.length] as string;
    const seed = crypto.createHash('sha256').update(`wmpc-care-${a.name}-${i}`).digest('hex').slice(0, 16);
    const greeting = GREETINGS[i % GREETINGS.length].replace('{name}', a.name.split(' ')[0]).replace('{department}', a.department);
    return { display_name: a.name, avatar_seed: seed, gender_presentation: gender, personality, communication_style: style, languages: a.languages, expertise: `${a.specialization} (${a.department})`, greeting, department: a.department };
  });
}

export function avatarHue(seed: string): number {
  return parseInt(seed.slice(0, 2), 16) % 360;
}

export function routeCustomerMessage(input: { message: string; language: string; region: string; priority: string; agentLoads: Record<string, number>; profiles: Array<{ agent_id: number; department: string; languages: string[] }> }): { agentId: number | null; department: string; confidence: number; reasons: string[] } {
  const lower = input.message.toLowerCase();
  const reasons: string[] = [];
  let bestDept: { slug: string; hits: number } | null = null;
  for (const d of CARE_DEPARTMENTS) {
    const hits = d.intents.filter(k => lower.includes(k)).length;
    if (hits > 0 && (!bestDept || hits > bestDept.hits)) bestDept = { slug: d.slug, hits };
  }
  if (!bestDept) return { agentId: null, department: 'general', confidence: 15, reasons: ['no intent match'] };
  const deptName = CARE_DEPARTMENTS.find(d => d.slug === bestDept!.slug)!.name;
  reasons.push(`intent matched "${bestDept.slug}" (${bestDept.hits} keywords)`);
  // candidate agents in department, filter by language, then load-balance
  let candidates = input.profiles.filter(p => p.department === deptName);
  const langMatch = candidates.filter(p => p.languages.includes(input.language));
  if (langMatch.length) { candidates = langMatch; reasons.push(`language ${input.language} matched`); }
  if (input.region) reasons.push(`region ${input.region} considered`);
  if (input.priority === 'URGENT') reasons.push('priority URGENT — fastest qualified agent');
  if (!candidates.length) return { agentId: null, department: deptName, confidence: 20, reasons: ['no qualified agent available'] };
  const loaded = candidates.map(c => ({ agentId: c.agent_id, load: input.agentLoads[c.agent_id] ?? 0 }));
  loaded.sort((a, b) => a.load - b.load);
  const confidence = Math.min(95, 50 + bestDept.hits * 12 + (langMatch.length ? 15 : 0));
  return { agentId: loaded[0].agentId, department: deptName, confidence, reasons };
}

export function parseNaturalFilters(message: string): { maxPrice?: number; minPrice?: number; color?: string; location?: string; premium?: boolean; cheaper?: boolean; sameVendor?: boolean; minRating?: number } {
  const filters: { maxPrice?: number; minPrice?: number; color?: string; location?: string; premium?: boolean; cheaper?: boolean; sameVendor?: boolean; minRating?: number } = {};
  const lower = message.toLowerCase();
  const priceMatch = lower.match(/under\s*₦?\s*([\d,]+)/) ?? lower.match(/₦\s*([\d,]+)/) ?? lower.match(/([\d,]+)\s*naira/);
  if (priceMatch) filters.maxPrice = parseInt(priceMatch[1].replace(/,/g, ''), 10);
  if (lower.includes('cheaper') || lower.includes('affordable') || lower.includes('low price')) filters.cheaper = true;
  if (lower.includes('premium') || lower.includes('expensive')) filters.premium = true;
  if (lower.includes('same color') || lower.includes('in black') || lower.includes('in white') || lower.includes('in red') || lower.includes('in blue')) {
    for (const c of ['black', 'white', 'red', 'blue', 'green', 'gold', 'silver', 'brown', 'pink']) if (lower.includes(`in ${c}`) || lower.includes(`${c} color`)) filters.color = c;
  }
  const locMatch = lower.match(/in\s+([a-z\s]+)/);
  const CITY = ['lagos', 'abuja', 'ibadan', 'kano', 'port harcourt', 'enugu'];
  if (locMatch) {
    const city = CITY.find(c => locMatch[1].includes(c));
    if (city) filters.location = city;
  }
  if (lower.includes('different vendor')) filters.sameVendor = false;
  const rating = lower.match(/(\d)\s*stars?/);
  if (rating) filters.minRating = parseInt(rating[1], 10);
  return filters;
}

export function visualDiscoveryConversational(imageEmbedding: number[], candidates: Array<{ product_id: number; name: string; embedding: number[]; price: number; color?: string; vendor?: string; location?: string; rating?: number; availability?: boolean }>, filters: { maxPrice?: number; minPrice?: number; color?: string; location?: string; premium?: boolean; cheaper?: boolean; minRating?: number } = {}): { ranked: Array<{ product_id: number; name: string; score: number; matchType: string; price: number; vendor?: string; location?: string; rating?: number }>; narration: string } {
  const basePrice = candidates[0]?.price ?? 0;
  const ranked = candidates
    .map(c => {
      const sim = cosine(imageEmbedding, c.embedding);
      let matchType = 'lookalike';
      if (filters.color && c.color && c.color.toLowerCase() !== filters.color.toLowerCase()) matchType = 'different_color';
      else if (filters.premium ? c.price >= basePrice * 1.05 : c.price > basePrice * 1.1) matchType = 'premium';
      else if (filters.cheaper ? c.price < basePrice : c.price < basePrice * 0.9) matchType = 'cheaper';
      const priceOk = (filters.maxPrice == null || c.price <= filters.maxPrice) && (filters.minPrice == null || c.price >= filters.minPrice);
      const colorOk = !filters.color || (c.color ?? '').toLowerCase() === filters.color.toLowerCase() || matchType === 'different_color';
      const locOk = !filters.location || (c.location ?? '').toLowerCase().includes(filters.location.toLowerCase());
      const ratingOk = filters.minRating == null || (c.rating ?? 0) >= filters.minRating;
      const availOk = c.availability !== false;
      const score = Math.round(sim * 100 * (priceOk && colorOk && locOk && ratingOk && availOk ? 1 : 0.15) * 100) / 100;
      return { product_id: c.product_id, name: c.name, score, matchType, price: c.price, vendor: c.vendor, location: c.location, rating: c.rating };
    })
    .sort((a, b) => b.score - a.score);
  const top = ranked.slice(0, 5);
  const narration = top.length
    ? `I found ${top.length} options that look similar to your photo. ${top[0] ? `The first, "${top[0].name}", is the closest visual match${top[0].matchType !== 'lookalike' ? ` (${top[0].matchType.replace('_', ' ')})` : ''}.` : ''} ${top[1] ? `The second is more ${top[1].matchType === 'cheaper' ? 'affordable' : top[1].matchType === 'premium' ? 'premium' : 'similar'}.` : ''} ${top[2] ? `The third has a similar style${(candidates.find(c => c.product_id === top[2].product_id)?.color) ? ` in ${candidates.find(c => c.product_id === top[2].product_id)!.color}` : ''}.` : ''}`
    : 'I couldn\'t find close matches — try a different photo or refine your filters.';
  return { ranked: top, narration };
}

function cosine(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

export function buildEscalationCase(input: { reason: string; messages: Array<{ from: string; text: string }>; customer?: Record<string, unknown>; references?: Record<string, unknown>; aiAnalysis?: Record<string, unknown> }): { reason: string; conversation_history: Array<{ from: string; text: string }>; customer_info: Record<string, unknown>; references: Record<string, unknown>; ai_analysis: Record<string, unknown>; recommended_action: string } {
  const recommended: Record<string, string> = {
    HUMAN_REQUESTED: 'Assign to human support agent with full transcript',
    LOW_CONFIDENCE: 'Re-route to senior specialist agent for review',
    FINANCIAL_DISPUTE: 'Route to Dispute & Escalation Support, then human dispute team',
    FRAUD_SUSPECTED: 'Create fraud investigation case (Fraud Engine Step 10)',
    LEGAL_COMPLIANCE: 'Route to legal/compliance review (Step 186)',
    SENSITIVE_ACTION: 'Require human authorization before proceeding',
    HIGH_DISSATISFACTION: 'Assign to senior agent + offer compensation review',
  };
  return {
    reason: input.reason,
    conversation_history: input.messages.slice(-50),
    customer_info: input.customer ?? {},
    references: input.references ?? {},
    ai_analysis: input.aiAnalysis ?? { confidence: 'low' },
    recommended_action: recommended[input.reason] ?? 'Review by human supervisor',
  };
}

export function supervisorMonitor(output: string, policy: { bannedTerms?: string[]; humanClaims?: string[]; maxLength?: number }, repeatedFailures: number): { pass: boolean; events: Array<{ event: string; detail: string; severity: string }> } {
  const events: Array<{ event: string; detail: string; severity: string }> = [];
  const lower = output.toLowerCase();
  for (const term of policy.bannedTerms ?? []) if (lower.includes(term.toLowerCase())) events.push({ event: 'QUALITY_VIOLATION', detail: `banned term "${term}"`, severity: 'MEDIUM' });
  for (const claim of policy.humanClaims ?? ['i am a real human', 'i am human', 'i personally packed', 'i personally spoke to the vendor', 'i am physically located']) {
    if (lower.includes(claim)) events.push({ event: 'HALLUCINATION', detail: `false human claim "${claim}"`, severity: 'HIGH' });
  }
  if (policy.maxLength && output.length > policy.maxLength) events.push({ event: 'QUALITY_VIOLATION', detail: 'output too long', severity: 'LOW' });
  if (repeatedFailures >= 3) events.push({ event: 'REPEATED_FAILURE', detail: `${repeatedFailures} consecutive failures`, severity: 'HIGH' });
  return { pass: events.length === 0, events };
}

export function loadBalancing(agentLoads: Array<{ agentId: number; load: number }>, qualified: number[], capacityPerAgent = 10): { agentId: number | null; overflow: boolean } {
  const avail = agentLoads.filter(a => qualified.includes(a.agentId) && a.load < capacityPerAgent).sort((a, b) => a.load - b.load);
  if (!avail.length) return { agentId: qualified[0] ?? null, overflow: true };
  return { agentId: avail[0].agentId, overflow: false };
}

export function performanceMetrics(records: Array<{ conversations: number; resolution_rate: number; escalation_rate: number; csat: number; avg_response_ms?: number | null; recommendation_conversion: number; click_through: number; purchase_conversion: number; refund_resolution: number; accuracy: number }>): { avgResolution: number; avgEscalation: number; avgCsat: number; avgResponseMs: number; overall: number } {
  if (!records.length) return { avgResolution: 0, avgEscalation: 0, avgCsat: 0, avgResponseMs: 0, overall: 0 };
  const avg = (f: (r: typeof records[number]) => number) => Math.round(records.reduce((a, r) => a + f(r), 0) / records.length * 100) / 100;
  const avgResolution = avg(r => Number(r.resolution_rate));
  const avgEscalation = avg(r => Number(r.escalation_rate));
  const avgCsat = avg(r => Number(r.csat));
  const avgResponseMs = Math.round(records.reduce((a, r) => a + (r.avg_response_ms ?? 0), 0) / records.length);
  const overall = Math.round((avgResolution * 0.4 + (100 - avgEscalation) * 0.2 + avgCsat * 0.2 + avg(r => Number(r.accuracy)) * 0.2) * 10) / 10;
  return { avgResolution, avgEscalation, avgCsat, avgResponseMs, overall };
}

export function conversationContinuity(messages: Array<{ text: string }>): { summary: string; topics: string[]; intentHints: string[] } {
  const all = messages.map(m => m.text.toLowerCase()).join(' ');
  const topics = CARE_DEPARTMENTS.filter(d => d.intents.some(k => all.includes(k))).map(d => d.name);
  const hints = ['order', 'product', 'payment', 'refund', 'delivery', 'gift card', 'dispute', 'vendor', 'ticket', 'travel'].filter(k => all.includes(k));
  return { summary: `${messages.length} message(s) — topics: ${topics.join(', ') || 'general'}`, topics, intentHints: hints.slice(0, 5) };
}

// ---- Prisma wrappers ----

export async function assignIdentities(roster: Array<{ name: string; department: string; specialization: string; languages: string[]; escalation: string }>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customerCareWorkforce.service'), async (dbtx) => {
  const prisma = dbtx;

  const identities = buildAgentIdentities(roster);
  const assigned: Array<{ display_name: string; avatar_seed: string; agent_id: number }> = [];
  for (const id of identities) {
    const agent = await prisma.aiAgent.findFirst({ where: { name: id.display_name, agent_type: 'customer_care' } });
    if (!agent) continue;
    const existing = await prisma.aiAgentProfile.findUnique({ where: { agent_id: agent.id } });
    if (existing) continue;
    await prisma.aiAgentProfile.create({ data: withTenantId({ agent_id: agent.id, display_name: id.display_name, avatar_seed: id.avatar_seed, gender_presentation: id.gender_presentation, personality: id.personality, communication_style: id.communication_style, languages: id.languages, expertise: id.expertise, greeting: id.greeting, is_ai_labeled: true, model_config: { model: 'wmpc-care-v1', temperature: 0.7 } }) });
    assigned.push({ display_name: id.display_name, avatar_seed: id.avatar_seed, agent_id: agent.id });
  }
  return { assigned: assigned.length, total: identities.length };
  });}

export async function listProfiles(department?: string) {
  // Module 46 — AUTH admin care-agent catalog (spans tenants).
  return withTenantContext(customerCarePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const agents = await prisma.aiAgent.findMany({ where: department ? { agent_type: 'customer_care', config: { path: ['department'], equals: department } as any } : { agent_type: 'customer_care' }, orderBy: { name: 'asc' } });
  const profiles = await prisma.aiAgentProfile.findMany({ where: { agent_id: { in: agents.map(a => a.id) } } });
  return profiles.map(p => ({ ...p, department: agents.find(a => a.id === p.agent_id)?.config ? (agents.find(a => a.id === p.agent_id)!.config as any).department : '—' }));
  });
}

export async function createCareConversation(input: { sessionKey: string; customerUserId?: number; agentId?: number; department?: string; language?: string; region?: string; priority?: string; greeting?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customerCareWorkforce.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.customerCareConversation.create({
    data: withTenantId({ session_key: input.sessionKey, customer_user_id: input.customerUserId, current_agent_id: input.agentId, department: input.department, language: input.language ?? 'en', region: input.region, priority: input.priority ?? 'NORMAL', context_summary: input.greeting, messages: [] }),
  });
  });}

export async function appendCareMessage(conversationId: number, message: { from: string; agentId?: number; text: string; intent?: string; attachments?: Array<Record<string, unknown>> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customerCareWorkforce.service'), async (dbtx) => {
  const prisma = dbtx;

  const conv = await prisma.customerCareConversation.findUnique({ where: { id: conversationId } });
  if (!conv) throw createError(404, 'NOT_FOUND', 'Conversation not found');
  const messages = [...(conv.messages as unknown as Array<Record<string, unknown>>), { ...message, ts: new Date().toISOString() }];
  return prisma.customerCareConversation.update({ where: { id: conversationId }, data: { messages: messages as Prisma.InputJsonValue } });
  });}

export async function listCareConversations(customerUserId?: number, status?: string) {
  // Module 46 — customer-filtered lists are the USER's OWN desk;
  // unscoped lists are the admin console.
  const ctx = customerUserId
    ? customerCareUserContext(await resolveCustomerCareUserTenant(customerUserId))
    : customerCarePlatformContext();
  return withTenantContext(ctx, async (dbtx) => {
  const prisma = dbtx;
  return prisma.customerCareConversation.findMany({ where: { ...(customerUserId ? { customer_user_id: customerUserId } : {}), ...(status ? { status } : {}) }, orderBy: { updated_at: 'desc' }, take: 50 });
  });
}

export async function updateCareConversation(conversationId: number, data: { status?: string; currentAgentId?: number; satisfaction?: number; contextSummary?: string; department?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customerCareWorkforce.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.customerCareConversation.update({ where: { id: conversationId }, data: { ...(data.status ? { status: data.status } : {}), ...(data.currentAgentId ? { current_agent_id: data.currentAgentId } : {}), ...(data.satisfaction != null ? { satisfaction: data.satisfaction } : {}), ...(data.contextSummary ? { context_summary: data.contextSummary } : {}), ...(data.department ? { department: data.department } : {}) } });
  });}

export async function createEscalation(input: { conversationId?: number; reason: string; history: Array<{ from: string; text: string }>; customer?: Record<string, unknown>; references?: Record<string, unknown>; aiAnalysis?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customerCareWorkforce.service'), async (dbtx) => {
  const prisma = dbtx;

  const built = buildEscalationCase({ reason: input.reason, messages: input.history, customer: input.customer, references: input.references, aiAnalysis: input.aiAnalysis });
  if (input.conversationId) await prisma.customerCareConversation.update({ where: { id: input.conversationId }, data: { status: 'ESCALATED' } });
  return prisma.escalationCase.create({ data: withTenantId({ conversation_id: input.conversationId, reason: built.reason, conversation_history: built.conversation_history as Prisma.InputJsonValue, customer_info: built.customer_info as Prisma.InputJsonValue, references: built.references as Prisma.InputJsonValue, ai_analysis: built.ai_analysis as Prisma.InputJsonValue, recommended_action: built.recommended_action }) });
  });}

export async function listEscalations(status?: string) {
  // Module 46 — AUTH admin escalation console (spans tenants).
  return withTenantContext(customerCarePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.escalationCase.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function resolveEscalation(caseId: number, resolvedBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customerCareWorkforce.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.escalationCase.update({ where: { id: caseId }, data: { status: 'RESOLVED', assigned_to: resolvedBy, resolved_at: new Date() } });
  });}

export async function upsertAnalytics(agentId: number, period: string, data: Partial<{ conversations: number; resolution_rate: number; escalation_rate: number; csat: number; avg_response_ms: number; recommendation_conversion: number; click_through: number; purchase_conversion: number; refund_resolution: number; accuracy: number }>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customerCareWorkforce.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.customerCareAnalytics.findUnique({ where: { agent_id_period: { agent_id: agentId, period } } });
  if (existing) return prisma.customerCareAnalytics.update({ where: { id: existing.id }, data: data as Prisma.InputJsonValue });
  return prisma.customerCareAnalytics.create({ data: withTenantId({ agent_id: agentId, period, ...data } as any) });
  });}

export async function listAnalytics(period?: string) {
  // Module 46 — AUTH admin care-analytics console (spans tenants).
  return withTenantContext(customerCarePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.customerCareAnalytics.findMany({ where: period ? { period } : {}, orderBy: [{ period: 'desc' }, { agent_id: 'asc' }], take: 200 });
  });
}

export async function recordSupervisionEvent(input: { agentId?: number; event: string; detail?: string; severity?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customerCareWorkforce.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.agentSupervisionEvent.create({ data: withTenantId({ agent_id: input.agentId, event: input.event, detail: input.detail, severity: input.severity ?? 'LOW' }) });
  });}

export async function createSupervisionEvent(agentId: number | undefined, event: string, detail: string, severity = 'LOW') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customerCareWorkforce.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.agentSupervisionEvent.create({ data: withTenantId({ agent_id: agentId, event, detail, severity }) });
  });}

export async function listSupervisionEvents(event?: string, severity?: string) {
  // Module 46 — AUTH admin supervision console (spans tenants).
  return withTenantContext(customerCarePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.agentSupervisionEvent.findMany({ where: { ...(event ? { event } : {}), ...(severity ? { severity } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}
