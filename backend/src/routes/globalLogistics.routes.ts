import { Router, type Request } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { successResponse } from '../utils/response.js';
import * as registry from '../services/delivery/global/registry.service.js';
import { isValidCountryCode, isValidCurrencyCode } from '../services/delivery/global/isoReference.js';

const router = Router();
router.use(authenticate, requireRoles('LOGISTICS_COUNTRY_ADMIN', 'SUPER_ADMIN'));
const country = z.string().refine(isValidCountryCode, 'Unknown ISO 3166-1 alpha-2 country code');
const positiveInt = z.number().int().positive().max(2147483647);
const level = z.enum(['LOCAL', 'NATIONAL', 'CROSS_BORDER', 'INTERNATIONAL']);
const textId = z.string().trim().min(1).max(120);
const actor = (req: Request): registry.Actor => ({ userId: req.user!.userId, role: req.user!.roleName });
const afterId = (req: Request) => z.coerce.number().int().min(0).max(2147483647).parse(req.query.afterId ?? 0);
const routeCountry = (req: Request) => country.parse(req.params.country);
const grantBody = z.object({ userId: positiveInt, active: z.boolean() }).strict();
const agentBody = z.object({ userId: positiveInt, regionIds: z.array(textId).min(1).max(100), supportedLevels: z.array(level).min(1).max(4), vehicleType: z.string().trim().min(1).max(80), capacityGrams: positiveInt, maxActiveDeliveries: positiveInt }).strict();
const rateBody = z.object({ cityId: textId.nullable(), level, currency: z.string().refine(isValidCurrencyCode, 'Unknown ISO 4217 currency code'), minDistanceMeters: z.number().int().min(0).max(2147483647), maxDistanceMeters: positiveInt.nullable(), amountMinor: z.number().int().min(0).max(2147483647), priority: z.number().int().min(0).max(2147483647), effectiveFrom: z.iso.datetime({ offset: true }), effectiveTo: z.iso.datetime({ offset: true }).nullable() }).strict().refine((r) => r.maxDistanceMeters === null || r.maxDistanceMeters > r.minDistanceMeters, { message: 'Maximum distance must exceed minimum distance' }).refine((r) => r.effectiveTo === null || Date.parse(r.effectiveTo) > Date.parse(r.effectiveFrom), { message: 'End must be after start' });

router.get('/:country/grants', async (req, res, next) => { try { successResponse(res, await registry.listCountryGrants(actor(req), routeCountry(req))); } catch (e) { next(e); } });
router.put('/:country/grants', requireRoles('SUPER_ADMIN'), async (req, res, next) => { try { const body = grantBody.parse(req.body); successResponse(res, await registry.setCountryGrant(actor(req), routeCountry(req), body.userId, body.active)); } catch (e) { next(e); } });
router.get('/:country/agents', async (req, res, next) => { try { successResponse(res, await registry.listAgents(actor(req), routeCountry(req), afterId(req))); } catch (e) { next(e); } });
router.post('/:country/agents', async (req, res, next) => { try { successResponse(res, await registry.registerAgent(actor(req), routeCountry(req), agentBody.parse(req.body)), 201); } catch (e) { next(e); } });
router.get('/:country/rates', async (req, res, next) => { try { successResponse(res, await registry.listRates(actor(req), routeCountry(req), afterId(req))); } catch (e) { next(e); } });
router.post('/:country/rates', async (req, res, next) => { try { const body = rateBody.parse(req.body); successResponse(res, await registry.createRate(actor(req), routeCountry(req), { ...body, effectiveFrom: new Date(body.effectiveFrom), effectiveTo: body.effectiveTo ? new Date(body.effectiveTo) : null }), 201); } catch (e) { next(e); } });
router.post('/:country/rates/:id/deactivate', async (req, res, next) => { try { const id = z.coerce.number().int().positive().max(2147483647).parse(req.params.id); successResponse(res, await registry.deactivateRate(actor(req), routeCountry(req), id)); } catch (e) { next(e); } });
export { router as globalLogisticsRoutes };
