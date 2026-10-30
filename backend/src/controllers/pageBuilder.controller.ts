import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as pageBuilder from '../services/pageBuilder.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createSchema = z.object({ title: z.string().min(1).max(200), slug: z.string().max(80).optional(), template: z.string().max(40).optional() });
const blocksSchema = z.object({ blocks: z.array(z.object({ type: z.string(), config: z.record(z.string(), z.unknown()), position: z.number().int() })) });

export async function listPages(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await pageBuilder.listPages({ publishedOnly: req.query.published === 'true' })); } catch (e) { next(e); }
}
export async function getPage(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await pageBuilder.getPage(req.params.slug)); } catch (e) { next(e); }
}
export async function createPage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createSchema.parse(req.body);
    successResponse(res, await pageBuilder.createPage(req.user.userId, data), 201);
  } catch (e) { next(e); }
}
export async function setBlocks(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = blocksSchema.parse(req.body);
    successResponse(res, await pageBuilder.setBlocks(Number(req.params.id), data.blocks));
  } catch (e) { next(e); }
}
export async function publishPage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await pageBuilder.publishPage(Number(req.params.id)));
  } catch (e) { next(e); }
}
