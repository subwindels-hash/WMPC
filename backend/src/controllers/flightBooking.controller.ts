import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/flightBooking.service.js';
import { successResponse } from '../utils/response.js';

export async function searchFlights(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({
      origin: z.string().min(3).max(3),
      destination: z.string().min(3).max(3),
      date: z.string().min(10).max(10),
      cabin: z.string().max(12).optional(),
      adults: z.number().int().min(1).max(9).optional(),
    }).parse(req.query);
    successResponse(res, await svc.searchFlights(d));
  } catch (e) { next(e); }
}

export async function listAirlines(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAirlines()); } catch (e) { next(e); }
}

export async function createBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({
      offerRef: z.string().min(12).max(200),
      passengers: z.array(z.object({ name: z.string().min(2).max(120), type: z.enum(['ADULT', 'CHILD', 'INFANT']) })).min(1).max(9),
    }).parse(req.body);
    successResponse(res, await svc.createFlightBooking((req as any).user?.userId, d), 201);
  } catch (e) { next(e); }
}

export async function payBooking(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.payFlightBooking((req as any).user?.userId, Number(req.params.id)));
  } catch (e) { next(e); }
}

export async function confirmBooking(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.confirmFlightBooking((req as any).user?.userId, Number(req.params.id)));
  } catch (e) { next(e); }
}

export async function cancelBooking(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.cancelFlightBooking((req as any).user?.userId, Number(req.params.id)));
  } catch (e) { next(e); }
}

export async function getBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    successResponse(res, await svc.getFlightBooking(user?.userId, Number(req.params.id), user?.role ?? user?.roleName));
  } catch (e) { next(e); }
}

export async function listMyBookings(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listMyFlightBookings((req as any).user?.userId)); } catch (e) { next(e); }
}

export async function adminListBookings(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.adminListFlightBookings(typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
