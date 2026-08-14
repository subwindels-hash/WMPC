import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 46 (2026-08-12) — AI Agent OS read posture.
// Departments / memories / tools are AUTH workforce catalogs
// (by-agent-id or unscoped). Writers stay ambient (phase 4).
// ------------------------------------------------------------------
export function aiAgentOsPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'aiAgentOs.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 20 Step 181 — AI Agent Operating System (AI Agent OS)
// Dynamic agent registry/discovery/lifecycle/scheduling/orchestration,
// agent-to-agent comms, multi-agent collaboration, short/long-term memory,
// shared context, permissions, health monitoring, cost tracking, versioning,
// prompt versioning, tool registry, human-in-the-loop approval, safety
// guardrails, explainability/audit logs.
// v4.8 specialization: 200 AI Customer Care Agents & Visual Product Discovery
// (a concrete customer-support workforce on THIS OS — not a new framework).
// ============================================================

export const AGENT_TYPES = ['marketplace_ops','customer_support','sales','marketing','seo','product_photography','inventory','fraud','accounting','hr','procurement','legal','compliance','cybersecurity','infrastructure','bi','content_moderation','vendor_success','logistics','finance','customer_care'] as const;

export const CUSTOMER_CARE_DEPARTMENTS = [
  { name: 'Marketplace Support', slug: 'marketplace-support', intents: ['how to sell','marketplace','listing','fee','commission','category'] },
  { name: 'Product Specialists', slug: 'product-specialists', intents: ['product','specs','size','color','warranty','compatibility','ingredient'] },
  { name: 'Order Support', slug: 'order-support', intents: ['order status','my order','tracking','cancel order','delivery'] },
  { name: 'Payment Support', slug: 'payment-support', intents: ['payment','card failed','bank transfer','refund','invoice'] },
  { name: 'Vendor Support', slug: 'vendor-support', intents: ['vendor','seller','payout','withdrawal','store','analytics'] },
  { name: 'Affiliate Support', slug: 'affiliate-support', intents: ['affiliate','commission','referral','link','earnings'] },
  { name: 'Event & Ticket Support', slug: 'event-ticket-support', intents: ['ticket','event','refund ticket','reschedule','seat'] },
  { name: 'Travel & Service Support', slug: 'travel-service-support', intents: ['flight','hotel','booking','travel','service'] },
  { name: 'Dispute & Escalation', slug: 'dispute-escalation', intents: ['dispute','complaint','escalate','manager','refund dispute'] },
] as const;

export const CUSTOMER_CARE_NAMES = [
  'Maya Johnson','Daniel Okafor','Amina Bello','Tunde Adeyemi','Chioma Eze','Kwame Mensah','Fatima Suleiman','Emeka Nwosu','Ngozi Obi','Segun Alabi',
  'Zainab Ibrahim','Chidi Okonkwo','Yewande Adebayo','Ibrahim Musa','Adaeze Nnamdi','Femi Ogunleye','Halima Yusuf','Ifeanyi Uche','Kemi Oyelaran','Musa Abdullahi',
  'Nkechi Okafor','Rotimi Ajayi','Sade Bakare','Uche Nwankwo','Blessing Etim','Dapo Adeleke','Ebere Onyeka','Funke Akintola','Garba Shehu','Hauwa Mohammed',
  'Ikenna Obi','Jumoke Fashola','Kola Adewale','Lami Danjuma','Mobolaji Osho','Nnamdi Okeke','Omotola Ogun','Peter Obiagba','Queen Umeh','Rashidat Bello',
  'Seyi Makinde','Tobi Alabi','Umar Farouk','Vera Nwachukwu','Wale Oladipo','Yakubu Gowon','Zara Ndubuisi','Adeola Adeyemi','Bisi Ogunleye','Chuka Eze',
  'Damilola Ojo','Efe Uwanaka','Fola Adebisi','Gloria Nwafor','Habiba Garba','Ijeoma Udeh','Jide Kosoko','Kemi Adeyemi','Lola Ogun','Maryam Abubakar',
  'Nadia Sani','Obinna Ude','Patience Nduka','Quanitah Musa','Remi Alabi','Sola Ogunlana','Temiloluwa Ade','Ugochi Nwosu','Vivian Okoro','Wumi Adeyemi',
  'Xavier Okafor','Yetunde Bello','Zainab Danjuma','Abiodun Ade','Bolanle Ojo','Chiamaka Nwosu','Dare Olu','Ekaette Bassey','Fidelis Okon','Gbenga Akin',
  'Hajara Bello','Ireti Ogun','Jelili Adebayo','Kafayat Musa','Loveth Eze','Mfon Udo','Nnenna Okafor','Oluwaseun Ade','Peace Nwosu','Qudus Adio',
  'Ronke Adeyemi','Sikiru Ogun','Titilayo Ade','Uzoma Nwosu','Victoria Eze','Wasiu Adebayo','Xenia Okafor','Yemi Adeyemi','Zubairu Bello','Chinedu Okoro',
] as const;

export function buildCustomerCareRoster(): Array<{ name: string; department: string; specialization: string; languages: string[]; escalation: string }> {
  const roster: Array<{ name: string; department: string; specialization: string; languages: string[]; escalation: string }> = [];
  const deps = CUSTOMER_CARE_DEPARTMENTS;
  const names = [...CUSTOMER_CARE_NAMES];
  const usedNames = new Set<string>();
  let idx = 0;
  for (let round = 0; round < 2 && roster.length < 200; round++) {
    for (const dept of deps) {
      for (let i = 0; i < 12; i++) {
        if (roster.length >= 200) break;
        const base = names[idx % names.length];
        idx++;
        // Deep Batch 2 (Session 27 audit): the previous dedup only suffixed
        // ` ${round+1}` when the base name was ALREADY in the roster at push
        // time — round 1 pushed the same first-8 names before the check ever
        // saw them, yielding 200 rows but only 192 unique identities. The
        // v4.8 invariant is "200 specialized (not identical) agents with a
        // fixed name — identity never changes"; enforce uniqueness here.
        let name: string = base;
        let suffix = 2;
        while (usedNames.has(name)) name = `${base} ${suffix++}`;
        usedNames.add(name);
        const langs = i % 4 === 0 ? ['en','ha'] : i % 4 === 1 ? ['en','yo'] : i % 4 === 2 ? ['en','ig'] : ['en'];
        roster.push({
          name,
          department: dept.name,
          specialization: dept.intents[0] ?? 'general',
          languages: langs,
          escalation: dept.slug === 'dispute-escalation' ? 'human_supervisor' : 'dispute-escalation',
        });
      }
    }
  }
  return roster.slice(0, 200);
}

export function routeToAgent(intent: string, departments: Array<{ slug: string; routing_intents: string[] }>): { departmentSlug: string | null; confidence: number } {
  const lower = intent.toLowerCase();
  let best: { slug: string; hits: number } | null = null;
  for (const d of departments) {
    const hits = (d.routing_intents ?? []).filter(k => lower.includes(k.toLowerCase())).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { slug: d.slug, hits };
  }
  return best ? { departmentSlug: best.slug, confidence: Math.min(95, 50 + best.hits * 15) } : { departmentSlug: null, confidence: 10 };
}

export function agentHealthScore(metrics: Array<{ success_rate?: number | null; avg_latency_ms?: number | null; tasks: number }>): { score: number; status: 'HEALTHY' | 'DEGRADED' | 'UNHEALTHY' } {
  if (!metrics.length) return { score: 90, status: 'HEALTHY' };
  let score = 100;
  const avgSuccess = metrics.reduce((a, m) => a + (m.success_rate != null ? Number(m.success_rate) : 90), 0) / metrics.length;
  const avgLatency = metrics.reduce((a, m) => a + (m.avg_latency_ms ?? 500), 0) / metrics.length;
  if (avgSuccess < 90) score -= (90 - avgSuccess) * 2;
  if (avgLatency > 5000) score -= 15;
  else if (avgLatency > 2000) score -= 8;
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, status: score >= 85 ? 'HEALTHY' : score >= 60 ? 'DEGRADED' : 'UNHEALTHY' };
}

export function memoryRecall(memories: Array<{ key: string; value: string; importance: number }>, query: string): Array<{ key: string; value: string; score: number }> {
  const q = query.toLowerCase();
  return memories
    .map(m => ({ key: m.key, value: m.value, score: Math.min(100, (m.key.toLowerCase().includes(q) ? 60 : 0) + m.importance * 4) }))
    .filter(m => m.score > 20)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

export function validateAgentPermission(permissions: Array<{ resource: string; action: string }>, resource: string, action: string): boolean {
  return permissions.some(p => p.resource === resource && (p.action === action || p.action === '*'));
}

export function taskCost(units: number, unitPrice: number): number {
  return Math.round(units * unitPrice * 100) / 100;
}

export function supervisorReview(task: { output?: unknown; input: unknown }, policy: { maxOutputLength?: number; bannedTerms?: string[] }): { pass: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const output = typeof task.output === 'string' ? task.output : JSON.stringify(task.output ?? '');
  if (policy.maxOutputLength && output.length > policy.maxOutputLength) reasons.push(`output exceeds max length ${policy.maxOutputLength}`);
  for (const term of policy.bannedTerms ?? []) {
    if (output.toLowerCase().includes(term.toLowerCase())) reasons.push(`output contains banned term "${term}"`);
  }
  return { pass: reasons.length === 0, reasons };
}

// Visual Product Discovery (v4.8) — cosine similarity over existing embedding vectors
export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

export function visualProductDiscovery(imageEmbedding: number[], candidates: Array<{ product_id: number; embedding: number[]; price: number; name: string; color?: string }>, opts: { maxPrice?: number; minPrice?: number; color?: string; location?: string; limit?: number } = {}): Array<{ product_id: number; name: string; score: number; matchType: 'lookalike' | 'cheaper' | 'premium' | 'different_color' }> {
  const basePrice = candidates[0]?.price ?? 0;
  const ranked = candidates
    .map(c => {
      const sim = cosineSimilarity(imageEmbedding, c.embedding);
      let matchType: 'lookalike' | 'cheaper' | 'premium' | 'different_color' = 'lookalike';
      if (opts.color && c.color && c.color.toLowerCase() !== opts.color.toLowerCase()) matchType = 'different_color';
      else if (c.price < basePrice * 0.9) matchType = 'cheaper';
      else if (c.price > basePrice * 1.1) matchType = 'premium';
      const priceOk = (opts.maxPrice == null || c.price <= opts.maxPrice) && (opts.minPrice == null || c.price >= opts.minPrice);
      const colorOk = !opts.color || (c.color ?? '').toLowerCase() === opts.color.toLowerCase() || matchType === 'different_color';
      return { ...c, sim, matchType, score: Math.round(sim * 100 * (priceOk && colorOk ? 1 : 0.2) * 100) / 100 };
    })
    .sort((a, b) => b.score - a.score);
  return ranked.slice(0, opts.limit ?? 5).map(c => ({ product_id: c.product_id, name: c.name, score: c.score, matchType: c.matchType }));
}

// ---- Prisma wrappers (existing /commerce-os registerAgent/dispatchTask/completeTask reused) ----

export async function createDepartment(name: string, slug: string, routingIntents: string[], description?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentOs.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiAgentDepartment.create({ data: withTenantId({ name, slug, routing_intents: routingIntents, description }) });
  });}

export async function listDepartments() {
  // Module 46 — AUTH admin department catalog (spans tenants).
  return withTenantContext(aiAgentOsPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.aiAgentDepartment.findMany({ orderBy: { name: 'asc' } });
  });
}

export async function addMemory(agentId: number, key: string, value: string, memoryType = 'SHORT', importance = 5, expiresAt?: Date) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentOs.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiAgentMemory.create({ data: withTenantId({ agent_id: agentId, key, value, memory_type: memoryType, importance, expires_at: expiresAt }) });
  });}

export async function listMemories(agentId: number, memoryType?: string) {
  // Module 46 — AUTH by-agent-id memory list (agent id is the credential).
  return withTenantContext(aiAgentOsPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.aiAgentMemory.findMany({ where: { agent_id: agentId, ...(memoryType ? { memory_type: memoryType } : {}) }, orderBy: { importance: 'desc' }, take: 50 });
  });
}

export async function addTool(agentId: number, toolName: string, description?: string, permissions?: string[]) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentOs.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiAgentTool.create({ data: withTenantId({ agent_id: agentId, tool_name: toolName, description, permissions: (permissions ?? []) as Prisma.InputJsonValue }) });
  });}

export async function listTools(agentId: number) {
  // Module 46 — AUTH by-agent-id tool list (agent id is the credential).
  return withTenantContext(aiAgentOsPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.aiAgentTool.findMany({ where: { agent_id: agentId, is_enabled: true } });
  });
}

export async function openSession(agentId: number, sessionKey: string, participants: number[], context?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentOs.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiAgentSession.create({ data: withTenantId({ agent_id: agentId, session_key: sessionKey, participants, context: (context ?? {}) as Prisma.InputJsonValue }) });
  });}

export async function handoffSession(sessionId: number, toAgentId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentOs.service'), async (dbtx) => {
  const prisma = dbtx;

  const session = await prisma.aiAgentSession.update({
    where: { id: sessionId },
    data: { status: 'HANDED_OFF', ended_at: new Date(), participants: { push: toAgentId } },
  });
  return prisma.aiAgentSession.create({ data: withTenantId({ agent_id: toAgentId, session_key: `${session.session_key}-h${Date.now()}`, context: session.context as Prisma.InputJsonValue, participants: session.participants }) });
  });}

export async function addPromptVersion(agentId: number, version: number, prompt: string, config?: Record<string, unknown>, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentOs.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.aiAgentPromptVersion.updateMany({ where: { agent_id: agentId, is_active: true }, data: { is_active: false } });
  return prisma.aiAgentPromptVersion.create({ data: withTenantId({ agent_id: agentId, version, prompt, config: (config ?? {}) as Prisma.InputJsonValue, is_active: true, created_by: createdBy }) });
  });}

export async function grantPermission(agentId: number, resource: string, action: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentOs.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiAgentPermission.upsert({
    where: { agent_id_resource_action: { agent_id: agentId, resource, action } },
    create: withTenantId({ agent_id: agentId, resource, action }),
    update: {},
  });
  });}

export async function recordMetric(agentId: number, period: string, tasks: number, avgLatencyMs: number, successRate: number, costUnits: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentOs.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiAgentMetric.create({ data: withTenantId({ agent_id: agentId, period, tasks, avg_latency_ms: avgLatencyMs, success_rate: successRate, cost_units: costUnits }) });
  });}

export async function registerCustomerCareWorkforce() {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentOs.service'), async (dbtx) => {
  const prisma = dbtx;

  const roster = buildCustomerCareRoster();
  const created: Array<{ name: string; department: string; agentId: number }> = [];
  for (const agent of roster) {
    const existing = await prisma.aiAgent.findFirst({ where: { name: agent.name, agent_type: 'customer_care' } });
    const record = existing ?? await prisma.aiAgent.create({
      data: withTenantId({
        name: agent.name,
        agent_type: 'customer_care',
        description: `AI Customer Care Specialist — ${agent.specialization}`,
        config: {
          department: agent.department,
          specialization: agent.specialization,
          languages: agent.languages,
          escalation: agent.escalation,
          labeled_as_ai: true,
          identity_fixed: true,
        },
        status: 'ACTIVE',
        is_public: false,
      }),
    });
    created.push({ name: record.name, department: agent.department, agentId: record.id });
  }
  return { total: created.length, departments: CUSTOMER_CARE_DEPARTMENTS.length, roster: created };
  });}
