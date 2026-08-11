import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/adr.service.js';
import { successResponse } from '../utils/response.js';

export async function createAdr(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      title: z.string(),
      context: z.string(),
      decision: z.string(),
      consequences: z.string().optional(),
      status: z.string().optional(),
      tags: z.array(z.string()).optional(),
      createdBy: z.number().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAdr(data), 201);
  } catch (e) { next(e); }
}

export async function listAdrs(req: Request, res: Response, next: NextFunction) {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined;
    successResponse(res, await svc.listAdrs(status, tag));
  } catch (e) { next(e); }
}

export async function getAdr(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAdr(id));
  } catch (e) { next(e); }
}

export async function updateAdr(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      title: z.string().optional(),
      context: z.string().optional(),
      decision: z.string().optional(),
      consequences: z.string().optional(),
      status: z.string().optional(),
      tags: z.array(z.string()).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAdr(id, data));
  } catch (e) { next(e); }
}

export async function deleteAdr(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAdr(id));
  } catch (e) { next(e); }
}

export async function searchAdrs(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.string().parse(req.query.q);
    successResponse(res, await svc.searchAdrs(query));
  } catch (e) { next(e); }
}
