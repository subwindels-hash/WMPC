import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as eventService from '../services/event.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { optionalImageReferenceSchema } from '../utils/imageReference.js';

const createEventSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(5000).optional(),
  locationName: z.string().max(200).optional(),
  venueAddress: z.string().max(500).optional(),
  city: z.string().max(100).optional(),
  startTime: z.coerce.date(),
  endTime: z.coerce.date(),
  timeZone: z.string().min(1).max(100).optional(),
  capacity: z.number().int().positive().optional(),
  isVirtual: z.boolean().optional(),
  streamingUrl: z.string().url().optional(),
  // Accepts the platform's own `/uploads/...` (POST /events/media) and
  // `/images/...` paths as well as absolute http(s) URLs; normalised, and
  // `null`/"" clears the cover. `z.string().url()` used to reject uploads,
  // so covers could only ever be third-party hotlinks.
  coverImageUrl: optionalImageReferenceSchema,
  isFeatured: z.boolean().optional(),
});

/**
 * Event cover image upload. The verified image middleware has already
 * checked type, extension, magic bytes, dimensions and size before storing
 * the file; this returns the URL to save as `coverImageUrl`.
 */
export async function uploadEventCoverImage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const file = (req as { file?: { filename?: string } }).file;
    if (!file?.filename) throw createError(400, 'NO_FILE', 'Choose an image file to upload');
    successResponse(res, { url: `/uploads/${file.filename}`, kind: 'image' }, 201);
  } catch (error) {
    next(error);
  }
}

export async function createEvent(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createEventSchema.parse(req.body);
    const event = await eventService.createEvent({ ...data, vendorId: req.user.userId });
    successResponse(res, event, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateEvent(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createEventSchema.partial().extend({ status: z.enum(['DRAFT', 'PUBLISHED', 'LIVE', 'COMPLETED', 'CANCELLED']).optional() }).parse(req.body);
    const event = await eventService.updateEvent(Number(req.params.id), req.user.userId, data);
    successResponse(res, event);
  } catch (error) {
    next(error);
  }
}

export async function publishEvent(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const event = await eventService.publishEvent(Number(req.params.id), req.user.userId);
    successResponse(res, event);
  } catch (error) {
    next(error);
  }
}

export async function createTicketType(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      name: z.string().min(1).max(150),
      description: z.string().max(1000).optional(),
      price: z.number().nonnegative(),
      quantityTotal: z.number().int().positive(),
      salesStart: z.coerce.date().optional(),
      salesEnd: z.coerce.date().optional(),
    }).parse(req.body);
    const ticket = await eventService.createTicketType(Number(req.params.eventId), req.user.userId, data);
    successResponse(res, ticket, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateTicketType(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ name: z.string().optional(), price: z.number().nonnegative().optional(), quantityTotal: z.number().int().positive().optional() }).parse(req.body);
    const ticket = await eventService.updateTicketType(Number(req.params.id), req.user.userId, data);
    successResponse(res, ticket);
  } catch (error) {
    next(error);
  }
}

export async function purchaseTickets(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ ticketId: z.number().int(), quantity: z.number().int().min(1).max(10) }).parse(req.body);
    const result = await eventService.purchaseTickets(req.user.userId, Number(req.params.id), data.ticketId, data.quantity);
    successResponse(res, result, 201);
  } catch (error) {
    next(error);
  }
}

export async function myTickets(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await eventService.myTickets(req.user.userId, req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function checkIn(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ ticketCode: z.string().min(4) }).parse(req.body);
    const ticket = await eventService.checkIn(data.ticketCode, req.user.userId);
    successResponse(res, ticket);
  } catch (error) {
    next(error);
  }
}

export async function joinWaitlist(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const item = await eventService.joinWaitlist(req.user.userId, Number(req.params.id));
    successResponse(res, item, 201);
  } catch (error) {
    next(error);
  }
}

export async function leaveWaitlist(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await eventService.leaveWaitlist(req.user.userId, Number(req.params.id));
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function listEvents(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await eventService.listEvents(req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function getEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const event = await eventService.getEvent(Number(req.params.id));
    successResponse(res, event);
  } catch (error) {
    next(error);
  }
}

export async function vendorEvents(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const events = await eventService.vendorEvents(req.user.userId);
    successResponse(res, events);
  } catch (error) {
    next(error);
  }
}

export async function adminListEvents(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await eventService.adminListEvents(req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}
