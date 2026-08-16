import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 49 (2026-08-12) — Data Platform / Mesh read posture.
// listNodes / listEdges / semanticSearch are AUTH admin consoles
// (GET /knowledge-graph/*). The graph spans tenants — constructed
// directly (ambient ALS always wins inside getServiceContext).
// semanticSearch moved off the ambient getServiceContext wrapper
// (census 863 → 862).
// ------------------------------------------------------------------
export function knowledgeGraphPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'knowledgeGraph.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 17 Step 159 — Knowledge Graph & Semantic Intelligence
// ============================================================

export const NODE_TYPES = ['product','vendor','customer','order','category','brand','location','warehouse','campaign','payment','security_event','ai_model','document'] as const;
export const EDGE_TYPES = ['belongs_to','purchased','viewed','related','similar','supplied_by'] as const;

export function createNodeId(entityType: string, entityId: number): string {
  return `${entityType}:${entityId}`;
}

export function semanticSearchScore(query: string, nodeProperties: Record<string, unknown>): number {
  const q = query.toLowerCase();
  const text = JSON.stringify(nodeProperties).toLowerCase();
  if (text.includes(q)) return 80;
  const qWords = q.split(/\s+/);
  const matches = qWords.filter(w => text.includes(w)).length;
  return Math.round((matches / qWords.length) * 80);
}

export function intentRecognition(query: string): { intent: string; confidence: number } {
  const lower = query.toLowerCase();
  if (/(buy|purchase|order|cart)/.test(lower)) return { intent: 'shopping', confidence: 85 };
  if (/(related|similar|like this)/.test(lower)) return { intent: 'similarity_search', confidence: 80 };
  if (/(fraud|scam|risk|anomaly)/.test(lower)) return { intent: 'fraud_pattern', confidence: 90 };
  if (/(relationship|connected|linked)/.test(lower)) return { intent: 'relationship', confidence: 75 };
  if (/(recommend|suggest|best)/.test(lower)) return { intent: 'recommendation', confidence: 80 };
  return { intent: 'general_search', confidence: 50 };
}

export function fraudPatternDiscovery(transactions: Array<{ user_id: number; amount: number; timestamp: string }>): { pattern: string; confidence: number; users: number[] } | null {
  // Simple: same user multiple high-value transactions in short time
  const byUser = new Map<number, Array<{ amount: number; timestamp: string }>>();
  for (const t of transactions) {
    const list = byUser.get(t.user_id) ?? [];
    list.push({ amount: t.amount, timestamp: t.timestamp });
    byUser.set(t.user_id, list);
  }
  for (const [userId, txs] of byUser.entries()) {
    if (txs.length >= 3 && txs.every(tx => tx.amount > 50000)) {
      return { pattern: 'High-value velocity', confidence: 85, users: [userId] };
    }
  }
  return null;
}

export function relationshipAnalysis(fromNode: { node_type: string; entity_id?: number }, toNodes: Array<{ node_type: string; edge_type: string }>): { relationships: Array<{ type: string; count: number }>; summary: string } {
  const byType = new Map<string, number>();
  for (const n of toNodes) byType.set(n.edge_type, (byType.get(n.edge_type) ?? 0) + 1);
  const relationships = Array.from(byType.entries()).map(([type, count]) => ({ type, count }));
  const summary = `${fromNode.node_type} ${fromNode.entity_id} has ${toNodes.length} relationships: ${relationships.map(r => `${r.count}x ${r.type}`).join(', ')}`;
  return { relationships, summary };
}

export function recommendationReasoning(purchased: Array<{ category: string }>, viewed: Array<{ category: string }>): { reason: string; confidence: number } {
  if (purchased.length === 0) return { reason: 'Popular in category', confidence: 50 };
  const topCategory = purchased.reduce((acc, curr) => {
    acc[curr.category] = (acc[curr.category] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const top = Object.entries(topCategory).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'general';
  return { reason: `Frequently purchased in ${top} + also viewed in similar categories`, confidence: 75 };
}

export async function createNode(nodeType: string, entityType?: string, entityId?: number, properties?: Record<string, unknown>, embeddingsId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('knowledgeGraph.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!NODE_TYPES.includes(nodeType as any)) throw createError(400, 'INVALID_NODE_TYPE', `Node type must be ${NODE_TYPES.join(', ')}`);
  return prisma.knowledgeGraphNode.create({ data: withTenantId({ node_type: nodeType, entity_type: entityType, entity_id: entityId, properties: properties as any ?? {}, embeddings_id: embeddingsId }) });
  });}

export async function createEdge(fromNodeId: number, toNodeId: number, edgeType: string, properties?: Record<string, unknown>, weight = 1.0) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('knowledgeGraph.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!EDGE_TYPES.includes(edgeType as any)) throw createError(400, 'INVALID_EDGE_TYPE', `Edge type must be ${EDGE_TYPES.join(', ')}`);
  if (fromNodeId === toNodeId) throw createError(400, 'INVALID_EDGE', 'Self-loop not allowed');
  return prisma.knowledgeGraphEdge.create({ data: withTenantId({ from_node_id: fromNodeId, to_node_id: toNodeId, edge_type: edgeType, properties: properties as any ?? {}, weight }) });
  });}

export async function semanticSearch(query: string, limit = 20) {
  // Module 49 — AUTH admin semantic search (graph spans tenants).
  // Moved off ambient getServiceContext so FORCE does not empty the desk.
  return withTenantContext(knowledgeGraphPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const nodes = await prisma.knowledgeGraphNode.findMany({ take: 100, orderBy: { created_at: 'desc' } });
  const scored = nodes.map(n => ({ node: n, score: semanticSearchScore(query, n.properties as any) }))
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  // Save search index
  await prisma.semanticSearchIndex.create({ data: withTenantId({ query, results: scored.map(s => ({ entity_type: s.node.entity_type, entity_id: s.node.entity_id, score: s.score })) as any }) }).catch(() => {});
  return scored;
  });}

export async function listNodes(nodeType?: string) {
  // Module 49 — AUTH admin knowledge-graph node catalog (spans tenants).
  return withTenantContext(knowledgeGraphPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.knowledgeGraphNode.findMany({ where: nodeType ? { node_type: nodeType } : {}, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function listEdges(fromNodeId?: number, toNodeId?: number, edgeType?: string) {
  // Module 49 — AUTH admin knowledge-graph edge catalog (spans tenants).
  return withTenantContext(knowledgeGraphPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.knowledgeGraphEdge.findMany({ where: { ...(fromNodeId ? { from_node_id: fromNodeId } : {}), ...(toNodeId ? { to_node_id: toNodeId } : {}), ...(edgeType ? { edge_type: edgeType } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function createInsight(insightType: string, description: string, nodes: number[], confidence: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('knowledgeGraph.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.knowledgeGraphInsight.create({ data: withTenantId({ insight_type: insightType, description, nodes, confidence }) });
  });}
