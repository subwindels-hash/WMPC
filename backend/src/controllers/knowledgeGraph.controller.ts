
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/knowledgeGraph.service.js';
import { successResponse } from '../utils/response.js';

const nodeSchema = z.object({ nodeType:z.string(), entityType:z.string().optional(), entityId:z.number().optional(), properties:z.record(z.string(), z.unknown()).optional(), embeddingsId:z.number().optional() });
export async function createNode(req: Request, res: Response, next: NextFunction) { try { const d=nodeSchema.parse(req.body); successResponse(res, await svc.createNode(d.nodeType, d.entityType, d.entityId, d.properties, d.embeddingsId),201); } catch (e) { next(e); } }
export async function listNodes(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listNodes(req.query.nodeType as string)); } catch (e) { next(e); } }
const edgeSchema = z.object({ fromNodeId:z.number(), toNodeId:z.number(), edgeType:z.string(), properties:z.record(z.string(), z.unknown()).optional(), weight:z.number().optional() });
export async function createEdge(req: Request, res: Response, next: NextFunction) { try { const d=edgeSchema.parse(req.body); successResponse(res, await svc.createEdge(d.fromNodeId, d.toNodeId, d.edgeType, d.properties, d.weight),201); } catch (e) { next(e); } }
export async function search(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.semanticSearch(req.query.q as string, Number(req.query.limit)||20)); } catch (e) { next(e); } }
