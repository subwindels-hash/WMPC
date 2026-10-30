import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/customerCareWorkforce.service.js';
import { successResponse } from '../utils/response.js';

export async function assignIdentities(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ roster: z.array(z.object({ name: z.string(), department: z.string(), specialization: z.string(), languages: z.array(z.string()), escalation: z.string() })) }).parse(req.body);
    successResponse(res, await svc.assignIdentities(d.roster), 201);
  } catch (e) { next(e); }
}
export async function listProfiles(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listProfiles(typeof req.query.department === 'string' ? req.query.department : undefined)); } catch (e) { next(e); }
}
export async function createConversation(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ sessionKey: z.string(), customerUserId: z.number().optional(), agentId: z.number().optional(), department: z.string().optional(), language: z.string().optional(), region: z.string().optional(), priority: z.string().optional(), greeting: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createCareConversation(d), 201);
  } catch (e) { next(e); }
}
export async function listConversations(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCareConversations(req.query.customerUserId ? Number(req.query.customerUserId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function appendMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ from: z.string(), agentId: z.number().optional(), text: z.string(), intent: z.string().optional(), attachments: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.appendCareMessage(Number(req.params.id), d), 201);
  } catch (e) { next(e); }
}

/**
 * Session 20 Deep Batch 2 (v4.8): the conversational visual-discovery helper
 * existed with zero callers. This route runs natural-language-filtered
 * lookalike/cheaper/premium discovery inside the customer-care surface.
 */
export async function visualDiscoveryConversational(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({
      embedding: z.array(z.number()),
      candidates: z.array(z.object({
        product_id: z.number(), name: z.string(), embedding: z.array(z.number()), price: z.number(),
        color: z.string().optional(), vendor: z.string().optional(), location: z.string().optional(),
        rating: z.number().optional(), availability: z.boolean().optional(),
      })).optional(),
      message: z.string(),
    }).parse(req.body);
    const candidates = d.candidates ?? [];
    const filters = svc.parseNaturalFilters(d.message);
    const result = svc.visualDiscoveryConversational(d.embedding, candidates, filters);
    successResponse(res, result);
  } catch (e) { next(e); }
}
export async function updateConversation(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ status: z.string().optional(), currentAgentId: z.number().optional(), satisfaction: z.number().optional(), contextSummary: z.string().optional(), department: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.updateCareConversation(Number(req.params.id), d));
  } catch (e) { next(e); }
}
export async function createEscalation(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ conversationId: z.number().optional(), reason: z.string(), history: z.array(z.object({ from: z.string(), text: z.string() })), customer: z.record(z.string(), z.unknown()).optional(), references: z.record(z.string(), z.unknown()).optional(), aiAnalysis: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.createEscalation(d), 201);
  } catch (e) { next(e); }
}
export async function listEscalations(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listEscalations(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function resolveEscalation(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.resolveEscalation(Number(req.params.id), (req as any).user?.userId)); } catch (e) { next(e); }
}
export async function upsertAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ agentId: z.number(), period: z.string(), conversations: z.number().optional(), resolutionRate: z.number().optional(), escalationRate: z.number().optional(), csat: z.number().optional(), avgResponseMs: z.number().optional(), recommendationConversion: z.number().optional(), clickThrough: z.number().optional(), purchaseConversion: z.number().optional(), refundResolution: z.number().optional(), accuracy: z.number().optional() }).parse(req.body);
    const m: Record<string, unknown> = {};
    if (d.conversations != null) m.conversations = d.conversations;
    if (d.resolutionRate != null) m.resolution_rate = d.resolutionRate;
    if (d.escalationRate != null) m.escalation_rate = d.escalationRate;
    if (d.csat != null) m.csat = d.csat;
    if (d.avgResponseMs != null) m.avg_response_ms = d.avgResponseMs;
    if (d.recommendationConversion != null) m.recommendation_conversion = d.recommendationConversion;
    if (d.clickThrough != null) m.click_through = d.clickThrough;
    if (d.purchaseConversion != null) m.purchase_conversion = d.purchaseConversion;
    if (d.refundResolution != null) m.refund_resolution = d.refundResolution;
    if (d.accuracy != null) m.accuracy = d.accuracy;
    successResponse(res, await svc.upsertAnalytics(d.agentId, d.period, m as any), 201);
  } catch (e) { next(e); }
}
export async function listAnalytics(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAnalytics(typeof req.query.period === 'string' ? req.query.period : undefined)); } catch (e) { next(e); }
}
export async function createSupervisionEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ agentId: z.number().optional(), event: z.string(), detail: z.string(), severity: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createSupervisionEvent(d.agentId, d.event, d.detail, d.severity), 201);
  } catch (e) { next(e); }
}
export async function listSupervisionEvents(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listSupervisionEvents(typeof req.query.event === 'string' ? req.query.event : undefined, typeof req.query.severity === 'string' ? req.query.severity : undefined)); } catch (e) { next(e); }
}
