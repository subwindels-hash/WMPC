import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as contactService from '../services/contact.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const submitSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email().max(200),
  phone: z.string().max(40).optional(),
  message: z.string().min(10).max(5000),
  category: z.enum(contactService.CONTACT_CATEGORIES).optional(),
  orderNumber: z.string().max(60).optional(),
});

export async function submit(req: Request, res: Response, next: NextFunction) {
  try {
    const data = submitSchema.parse(req.body);
    const result = await contactService.submitContactMessage({
      ...data,
      // Identity comes from the session when present; a body-supplied userId
      // is ignored so nobody can file a message as another customer.
      userId: req.user?.userId,
    });
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

export async function listMine(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await contactService.listOwnContactMessages(req.user.userId));
  } catch (e) { next(e); }
}

export async function adminList(req: Request, res: Response, next: NextFunction) {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(
      res,
      await contactService.listContactMessages(
        { status, category },
        { userId: req.user.userId, roleName: req.user.roleName }
      )
    );
  } catch (e) { next(e); }
}

export async function adminUpdateStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const status = z.object({ status: z.enum(contactService.CONTACT_STATUSES) }).parse(req.body).status;
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(
      res,
      await contactService.updateContactStatus(Number(req.params.id), status, {
        userId: req.user.userId,
        roleName: req.user.roleName,
      })
    );
  } catch (e) { next(e); }
}
