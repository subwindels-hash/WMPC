import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiAgentOs.service.js';
import { catalogPlatformContext } from '../services/storefront.service.js';
import { withTenantContext } from '../config/database.js';
import { successResponse } from '../utils/response.js';

export async function createDepartment(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, slug, routingIntents, description } = z.object({ name: z.string(), slug: z.string(), routingIntents: z.array(z.string()), description: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createDepartment(name, slug, routingIntents, description), 201);
  } catch (e) { next(e); }
}
export async function listDepartments(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listDepartments()); } catch (e) { next(e); }
}
export async function addMemory(req: Request, res: Response, next: NextFunction) {
  try {
    const { agentId, key, value, memoryType, importance, expiresAt } = z.object({ agentId: z.number(), key: z.string(), value: z.string(), memoryType: z.string().optional(), importance: z.number().optional(), expiresAt: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.addMemory(agentId, key, value, memoryType, importance, expiresAt ? new Date(expiresAt) : undefined), 201);
  } catch (e) { next(e); }
}
export async function listMemories(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listMemories(Number(req.params.agentId), typeof req.query.memoryType === 'string' ? req.query.memoryType : undefined)); } catch (e) { next(e); }
}
export async function addTool(req: Request, res: Response, next: NextFunction) {
  try {
    const { agentId, toolName, description, permissions } = z.object({ agentId: z.number(), toolName: z.string(), description: z.string().optional(), permissions: z.array(z.string()).optional() }).parse(req.body);
    successResponse(res, await svc.addTool(agentId, toolName, description, permissions), 201);
  } catch (e) { next(e); }
}
export async function openSession(req: Request, res: Response, next: NextFunction) {
  try {
    const { agentId, sessionKey, participants, context } = z.object({ agentId: z.number(), sessionKey: z.string(), participants: z.array(z.number()), context: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.openSession(agentId, sessionKey, participants, context), 201);
  } catch (e) { next(e); }
}

/**
 * Session 20 Deep Batch 2 (v4.8 Visual Product Discovery): the pure
 * `visualProductDiscovery`/`cosineSimilarity` helpers existed with zero
 * callers — the feature was dead. This route exposes image-embedding →
 * ranked lookalike/cheaper/premium/different-color discovery over the
 * existing product embedding/media pipeline (the caller supplies the image
 * embedding from the Step 171 vector search / Step 129 media pipeline).
 */
export async function visualDiscovery(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({
      embedding: z.array(z.number()),
      candidates: z.array(z.object({
        product_id: z.number(),
        name: z.string(),
        embedding: z.array(z.number()),
        price: z.number(),
        color: z.string().optional(),
      })).optional(),
      maxPrice: z.number().optional(),
      minPrice: z.number().optional(),
      color: z.string().optional(),
      location: z.string().optional(),
      limit: z.number().int().optional(),
    }).parse(req.body);
    const candidates = data.candidates ?? await loadProductEmbeddingCandidates();
    successResponse(res, svc.visualProductDiscovery(data.embedding, candidates, {
      maxPrice: data.maxPrice, minPrice: data.minPrice, color: data.color, location: data.location, limit: data.limit,
    }));
  } catch (e) { next(e); }
}

/** Load candidate product embeddings from the existing SearchIndex (Step 171). */
async function loadProductEmbeddingCandidates() {
  const { rows, products } = await withTenantContext(catalogPlatformContext(), async (tx) => {
    const r = await tx.searchIndex.findMany({
      where: { entity_type: 'product' },
      select: { entity_id: true, content: true, embedding: true },
      take: 200,
    });
    const p = await tx.product.findMany({
      where: { id: { in: r.map((row) => row.entity_id) }, status: 'ACTIVE' },
      select: { id: true, name: true, price: true },
      take: 200,
    });
    return { rows: r, products: p };
  });
  return rows.map((r) => {
    const p = products.find((pr) => pr.id === r.entity_id);
    return {
      product_id: r.entity_id,
      name: p?.name ?? `Product #${r.entity_id}`,
      embedding: (r.embedding as number[] | null) ?? [],
      price: Number(p?.price ?? 0),
    };
  }).filter((c) => c.embedding.length > 0);
}
export async function handoff(req: Request, res: Response, next: NextFunction) {
  try {
    const { toAgentId } = z.object({ toAgentId: z.number() }).parse(req.body);
    successResponse(res, await svc.handoffSession(Number(req.params.id), toAgentId), 201);
  } catch (e) { next(e); }
}
export async function addPromptVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const { agentId, version, prompt, config } = z.object({ agentId: z.number(), version: z.number(), prompt: z.string(), config: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.addPromptVersion(agentId, version, prompt, config, (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}
export async function grantPermission(req: Request, res: Response, next: NextFunction) {
  try {
    const { agentId, resource, action } = z.object({ agentId: z.number(), resource: z.string(), action: z.string() }).parse(req.body);
    successResponse(res, await svc.grantPermission(agentId, resource, action), 201);
  } catch (e) { next(e); }
}
export async function recordMetric(req: Request, res: Response, next: NextFunction) {
  try {
    const { agentId, period, tasks, avgLatencyMs, successRate, costUnits } = z.object({ agentId: z.number(), period: z.string(), tasks: z.number(), avgLatencyMs: z.number(), successRate: z.number(), costUnits: z.number() }).parse(req.body);
    successResponse(res, await svc.recordMetric(agentId, period, tasks, avgLatencyMs, successRate, costUnits), 201);
  } catch (e) { next(e); }
}
export async function registerWorkforce(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.registerCustomerCareWorkforce(), 201); } catch (e) { next(e); }
}
