import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as service from '../services/professionalService.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const scheduleSchema = z.object({
  days: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  slots: z.array(z.string().regex(/^\d{2}:\d{2}$/)).max(48).optional(),
  timezone: z.string().max(60).optional(),
  weekends: z.boolean().optional(),
}).partial();

const profileSchema = z.object({
  displayName: z.string().min(2).max(120),
  headline: z.string().min(3).max(160),
  bio: z.string().max(4000).nullable().optional(),
  categories: z.array(z.string().max(60)).max(10).optional(),
  skills: z.array(z.string().max(60)).max(40).optional(),
  languages: z.array(z.string().max(40)).max(10).optional(),
  yearsExperience: z.number().int().min(0).max(60).optional(),
  hourlyRate: z.number().min(0).max(100_000_000).nullable().optional(),
  currency: z.string().length(3).optional(),
  providerKind: z.enum(['FREELANCER', 'BUSINESS', 'AGENCY']).optional(),
  deliveryModes: z.array(z.enum(['REMOTE', 'ONSITE', 'HYBRID'])).max(3).optional(),
  countryId: z.number().int().positive().nullable().optional(),
  stateId: z.number().int().positive().nullable().optional(),
  cityId: z.number().int().positive().nullable().optional(),
  countryName: z.string().max(100).nullable().optional(),
  stateName: z.string().max(100).nullable().optional(),
  cityName: z.string().max(100).nullable().optional(),
  serviceRadiusKm: z.number().int().min(0).max(500).optional(),
  credentials: z.array(z.object({ title: z.string().max(160), issuer: z.string().max(160).nullable().optional(), year: z.number().int().min(1950).max(2100).nullable().optional(), verified: z.boolean().optional() })).max(30).optional(),
  portfolio: z.array(z.object({ title: z.string().max(160).optional(), description: z.string().max(600).nullable().optional(), image: z.string().max(500).nullable().optional(), url: z.string().max(500).nullable().optional() })).max(30).optional(),
  availability: scheduleSchema.optional(),
  responseTimeHours: z.number().int().min(1).max(168).optional(),
});

const listingSchema = z.object({
  name: z.string().min(3).max(160),
  headline: z.string().max(160).nullable().optional(),
  description: z.string().max(8000).nullable().optional(),
  price: z.number().min(0).max(1_000_000_000),
  categoryId: z.number().int().positive().nullable().optional(),
  serviceCategory: z.string().max(60),
  skills: z.array(z.string().max(60)).max(40).optional(),
  languages: z.array(z.string().max(40)).max(10).optional(),
  pricingUnit: z.enum(['HOUR', 'DAY', 'WEEK', 'PROJECT', 'SESSION']).optional(),
  deliveryMode: z.enum(['REMOTE', 'ONSITE', 'HYBRID']).optional(),
  durationMinutes: z.number().int().min(15).max(1_440).optional(),
  countryId: z.number().int().positive().nullable().optional(),
  stateId: z.number().int().positive().nullable().optional(),
  cityId: z.number().int().positive().nullable().optional(),
  countryName: z.string().max(100).nullable().optional(),
  stateName: z.string().max(100).nullable().optional(),
  cityName: z.string().max(100).nullable().optional(),
  serviceRadiusKm: z.number().int().min(0).max(500).optional(),
  availability: scheduleSchema.optional(),
  credentials: z.array(z.record(z.string(), z.unknown())).max(30).optional(),
  portfolio: z.array(z.record(z.string(), z.unknown())).max(30).optional(),
  contactAction: z.enum(['MESSAGE', 'CALL', 'BOOK']).optional(),
  bookingHorizonDays: z.number().int().min(1).max(90).optional(),
  images: z.array(z.string().max(500)).max(10).optional(),
  tags: z.array(z.string().max(60)).max(20).optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE']).optional(),
});

function actor(req: Request) {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user;
}

export async function getProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = z.coerce.number().int().positive().parse(req.params.userId);
    const profile = await service.getProviderProfile(userId, { includeInactive: req.user?.roleName === 'ADMIN' || req.user?.roleName === 'SUPER_ADMIN' });
    successResponse(res, profile);
  } catch (error) { next(error); }
}

export async function myListings(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    successResponse(res, await service.listMyServiceListings(user.userId));
  } catch (error) { next(error); }
}

export async function getMyProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    successResponse(res, await service.getMyProviderProfile(user.userId));
  } catch (error) { next(error); }
}

export async function upsertProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const input = profileSchema.parse(req.body);
    successResponse(res, await service.upsertProviderProfile(user.userId, input), 200);
  } catch (error) { next(error); }
}

export async function getListing(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const includeInactive = req.user?.roleName === 'ADMIN' || req.user?.roleName === 'SUPER_ADMIN';
    successResponse(res, await service.getServiceListing(id, { includeInactive, withAvailability: true }));
  } catch (error) { next(error); }
}

export async function createListing(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const input = listingSchema.parse(req.body);
    successResponse(res, await service.createServiceListing(user.userId, input), 201);
  } catch (error) { next(error); }
}

export async function updateListing(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const input = listingSchema.partial().parse(req.body);
    successResponse(res, await service.updateServiceListing(id, user.userId, input));
  } catch (error) { next(error); }
}

export async function availability(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const days = req.query.days ? z.coerce.number().int().min(1).max(90).parse(req.query.days) : undefined;
    successResponse(res, await service.getServiceAvailability(id, { days }));
  } catch (error) { next(error); }
}

export async function book(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const data = z.object({ slotStart: z.string().datetime(), notes: z.string().max(1000).optional(), timezone: z.string().max(60).optional() }).parse(req.body);
    const booking = await service.bookServiceListing({
      customerId: user.userId,
      productId: id,
      slotStart: new Date(data.slotStart),
      notes: data.notes,
      timezone: data.timezone,
      confirmed: true,
    });
    successResponse(res, booking, 201);
  } catch (error) { next(error); }
}

export async function bookings(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    successResponse(res, await service.listProviderBookings(user.userId, user.roleName));
  } catch (error) { next(error); }
}

export async function reindex(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.reindexServiceListings());
  } catch (error) { next(error); }
}
