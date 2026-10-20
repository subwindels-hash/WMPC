import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as location from '../services/location.service.js';
import * as geoIp from '../services/geoIp.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ---- Public hierarchical reads + Geo-IP ----
export async function listCountries(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await location.listCountries({ enabledForDisplay: req.query.all !== 'true' })); } catch (e) { next(e); }
}
export async function listStates(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await location.listStates(Number(req.params.countryId))); } catch (e) { next(e); }
}
export async function listCities(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await location.listCities(Number(req.params.stateId))); } catch (e) { next(e); }
}
export async function search(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await location.searchLocations(String(req.query.q || ''))); } catch (e) { next(e); }
}
export async function detect(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await geoIp.detectCountry(req.ip, req.headers as never)); } catch (e) { next(e); }
}

// ---- Vendor product locations (ownership-scoped) ----
const ruleSchema = z.object({ countryId: z.number().int(), stateId: z.number().int().nullable().optional(), cityId: z.number().int().nullable().optional(), ruleType: z.enum(['INCLUDE', 'EXCLUDE']) });
const displaySchema = z.object({ worldwide: z.boolean().optional(), rules: z.array(ruleSchema).optional() });
const shippingRuleSchema = ruleSchema.extend({ shippingRate: z.number().optional(), deliveryDaysMin: z.number().int().optional(), deliveryDaysMax: z.number().int().optional() });
const shippingSchema = z.object({ worldwide: z.boolean().optional(), rules: z.array(shippingRuleSchema).optional() });

export async function getDisplayLocations(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await location.getProductDisplayRules(Number(req.params.productId))); } catch (e) { next(e); }
}
export async function setDisplayLocations(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = displaySchema.parse(req.body);
    successResponse(res, await location.setProductDisplayLocations(req.user.userId, Number(req.params.productId), data));
  } catch (e) { next(e); }
}
export async function setShippingLocations(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = shippingSchema.parse(req.body);
    successResponse(res, await location.setProductShippingLocations(req.user.userId, Number(req.params.productId), data));
  } catch (e) { next(e); }
}

// ---- Vendor defaults ----
export async function getMyDefaults(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await location.getVendorDefaults(req.user.userId));
  } catch (e) { next(e); }
}
const vendorDefaultsSchema = z.object({
  display_countries: z.array(z.number().int()).optional(),
  display_states: z.array(z.number().int()).optional(),
  display_cities: z.array(z.number().int()).optional(),
  shipping_countries: z.array(z.number().int()).optional(),
  shipping_states: z.array(z.number().int()).optional(),
  shipping_cities: z.array(z.number().int()).optional(),
  display_worldwide: z.boolean().optional(),
  shipping_worldwide: z.boolean().optional(),
  display_rule_type: z.enum(['INCLUDE', 'EXCLUDE']).optional(),
  shipping_rule_type: z.enum(['INCLUDE', 'EXCLUDE']).optional(),
  apply_to_all_products: z.boolean().optional(),
});

export async function updateMyDefaults(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    // The raw body used to flow straight into the Prisma upsert: unknown
    // fields crashed with a 500 (the vendor location page's old payload did
    // exactly that) and known-but-privileged fields (vendor_id, tenant_id)
    // could be mass-assigned. Whitelist-validate instead.
    const data = vendorDefaultsSchema.parse(req.body);
    successResponse(res, await location.updateVendorDefaults(req.user.userId, data));
  } catch (e) { next(e); }
}

// ---- Region pricing ----
const regionSchema = z.object({ productId: z.number().int(), countryId: z.number().int(), stateId: z.number().int().optional(), cityId: z.number().int().optional(), price: z.number().positive(), comparePrice: z.number().optional(), currencyCode: z.string().length(3).optional(), validUntil: z.string().datetime().optional() });
export async function setRegionPricing(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = regionSchema.parse(req.body);
    successResponse(res, await location.setRegionPricing(req.user.userId, data.productId, { ...data, validUntil: data.validUntil ? new Date(data.validUntil) : undefined }), 201);
  } catch (e) { next(e); }
}
export async function getRegionPricing(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await location.getRegionPricing(Number(req.params.productId))); } catch (e) { next(e); }
}

// ---- Admin ----
const countrySchema = z.object({ iso2: z.string().length(2), iso3: z.string().length(3), name: z.string().min(1), phoneCode: z.string().optional(), currency: z.string().length(3).optional(), region: z.string().optional(), enabledForDisplay: z.boolean().optional(), enabledForShipping: z.boolean().optional() });
export async function adminUpsertCountry(req: Request, res: Response, next: NextFunction) {
  try { const data = countrySchema.parse(req.body); successResponse(res, await location.adminUpsertCountry(data), 201); } catch (e) { next(e); }
}
export async function adminToggleCountry(req: Request, res: Response, next: NextFunction) {
  try {
    const field = req.params.field as 'display' | 'shipping';
    if (field !== 'display' && field !== 'shipping') throw createError(400, 'INVALID_FIELD', 'field must be display or shipping');
    const enabled = req.body?.enabled === true;
    successResponse(res, await location.adminToggleCountry(req.params.iso2, field, enabled));
  } catch (e) { next(e); }
}
export async function analytics(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await location.locationAnalytics()); } catch (e) { next(e); }
}

export async function geoStatus(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await geoIp.geoIpStatus()); } catch (e) { next(e); }
}

/**
 * GET /locations/reverse?lat=&lng=
 * Reverse-geocode browser coordinates to the nearest known WMPC city.
 * Public (same posture as /detect and /resolve) — no PII is stored.
 */
export async function reverse(req: Request, res: Response, next: NextFunction) {
  try {
    const { lat, lng, maxKm } = z.object({
      lat: z.coerce.number().min(-90).max(90),
      lng: z.coerce.number().min(-180).max(180),
      maxKm: z.coerce.number().positive().max(2000).optional(),
    }).parse(req.query);
    successResponse(res, await location.reverseGeocode(lat, lng, { maxKm }));
  } catch (e) { next(e); }
}

export async function resolve(req: Request, res: Response, next: NextFunction) {
  try {
    const detected = await geoIp.detectCountry(req.ip, req.headers as never);
    let state = null;
    let city = null;
    if (detected.countryId) {
      const headerState = req.headers['x-vercel-ip-country-region'] || req.headers['cf-region'];
      const stateName = Array.isArray(headerState) ? headerState[0] : headerState;
      if (stateName && typeof stateName === 'string') {
        state = await location.findStateByName(detected.countryId, stateName);
      }
      const headerCity = req.headers['x-vercel-ip-city'] || req.headers['cf-ipcity'];
      const cityName = Array.isArray(headerCity) ? headerCity[0] : headerCity;
      if (cityName && typeof cityName === 'string' && state?.id) {
        city = await location.findCityByName(state.id, decodeURIComponent(cityName));
      }
    }
    successResponse(res, { ...detected, state, city });
  } catch (e) { next(e); }
}
