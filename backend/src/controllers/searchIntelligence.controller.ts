import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/searchIntelligence.service.js';
import { successResponse } from '../utils/response.js';

export async function createIndex(req: Request, res: Response, next: NextFunction) {
  try {
    const { entityType, entityId, content, title, locale } = z.object({ entityType: z.string(), entityId: z.number(), content: z.string(), title: z.string().optional(), locale: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.indexEntity(entityType, entityId, content, title, locale), 201);
  } catch (e) { next(e); }
}
export async function listIndexes(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listSearchIndexes(typeof req.query.entityType === 'string' ? req.query.entityType : undefined)); } catch (e) { next(e); }
}
export async function createSynonym(req: Request, res: Response, next: NextFunction) {
  try {
    const { term, synonyms, locale } = z.object({ term: z.string(), synonyms: z.array(z.string()), locale: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createSynonym(term, synonyms, locale), 201);
  } catch (e) { next(e); }
}
export async function createSuggestion(req: Request, res: Response, next: NextFunction) {
  try {
    const { query, suggestion, weight, locale } = z.object({ query: z.string(), suggestion: z.string(), weight: z.number().optional(), locale: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createSuggestion(query, suggestion, weight, locale), 201);
  } catch (e) { next(e); }
}
export async function saveSearch(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, query, filters } = z.object({ name: z.string(), query: z.string(), filters: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.saveSearch((req as any).user?.userId ?? 0, name, query, filters), 201);
  } catch (e) { next(e); }
}
export async function recordAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ query: z.string(), userId: z.number().optional(), resultsCount: z.number().optional(), clickCount: z.number().optional(), conversion: z.boolean().optional(), sessionId: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.recordSearchAnalytics(d), 201);
  } catch (e) { next(e); }
}
