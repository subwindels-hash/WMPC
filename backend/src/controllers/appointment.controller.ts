import { prismaClientOptions } from '../config/prismaAdapter.js';
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/appointment.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const bookSchema = z.object({
  productId: z.number(),
  slotStart: z.string(),
  slotEnd: z.string(),
  timezone: z.string().optional(),
  notes: z.string().optional(),
  meetingUrl: z.string().optional(),
});

export async function book(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const data = bookSchema.parse({ ...req.body, productId: Number(req.params.productId) });
    // product vendor is owner — fetch for vendorId
    const product = await (await import('@prisma/client')).PrismaClient ? null : null;
    // Simpler: service will look up vendor from product itself? We'll pass vendorId from product lookup inside service, but we need vendorId.
    // For now, fetch product vendor via appointment service — we will retrieve inside controller via prisma
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient(prismaClientOptions());
    const prod = await prisma.product.findUnique({ where: { id: data.productId } });
    if (!prod) throw createError(404, 'NOT_FOUND', 'Product not found');
    successResponse(res, await svc.bookAppointment({
      productId: data.productId,
      vendorId: prod.vendor_id,
      customerId: req.user.userId,
      slotStart: new Date(data.slotStart),
      slotEnd: new Date(data.slotEnd),
      timezone: data.timezone,
      notes: data.notes,
      meetingUrl: data.meetingUrl,
    }), 201);
  } catch (e) { next(e); }
}

export async function listVendor(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.listVendorAppointments(req.user.userId, req.params.productId ? Number(req.params.productId) : undefined));
  } catch (e) { next(e); }
}

export async function upcoming(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.upcomingForUser(req.user.userId));
  } catch (e) { next(e); }
}

const rescheduleSchema = z.object({ slotStart: z.string(), slotEnd: z.string() });
export async function reschedule(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const { slotStart, slotEnd } = rescheduleSchema.parse(req.body);
    successResponse(res, await svc.rescheduleAppointment(Number(req.params.id), req.user.userId, new Date(slotStart), new Date(slotEnd)));
  } catch (e) { next(e); }
}

export async function cancel(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.cancelAppointment(Number(req.params.id), req.user.userId));
  } catch (e) { next(e); }
}
