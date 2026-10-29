// ============================================================
// WMPC Delivery Service — admin / super-admin API
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as admin from '../services/delivery/admin.service.js';
import * as pickupService from '../services/delivery/pickup.service.js';
import * as fulfilment from '../services/delivery/fulfilment.service.js';
import * as lifecycle from '../services/delivery/shipmentLifecycle.service.js';
import * as returnsService from '../services/delivery/returns.service.js';
import * as webhooks from '../services/delivery/webhook.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

function actor(req: Request) {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return { userId: req.user.userId, role: req.user.roleName };
}

// ---- Providers ----

const providerSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  kind: z.enum(['MANUAL', 'IN_HOUSE', 'AGGREGATOR', 'COURIER', 'INTERNATIONAL']).optional(),
  adapter: z.enum(['manual', 'generic_http', 'sandbox']),
  priority: z.number().int().min(1).max(999).optional(),
  isSandbox: z.boolean().optional(),
  supportsServiceability: z.boolean().optional(),
  supportsQuotation: z.boolean().optional(),
  supportsShipmentCreate: z.boolean().optional(),
  supportsPickupRequest: z.boolean().optional(),
  supportsLabel: z.boolean().optional(),
  supportsTracking: z.boolean().optional(),
  supportsCancel: z.boolean().optional(),
  supportsWebhook: z.boolean().optional(),
  supportsCod: z.boolean().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  commercialReference: z.string().max(200).optional().nullable(),
  credentials: z.record(z.string(), z.string()).optional().nullable(),
  webhookSecret: z.string().min(16).max(200).optional().nullable(),
});

export async function listProviders(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.listProviders());
  } catch (error) {
    next(error);
  }
}

export async function createProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const data = providerSchema.parse(req.body);
    successResponse(res, await admin.createProvider(data, actor(req)), 201);
  } catch (error) {
    next(error);
  }
}

export async function updateProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const data = providerSchema.partial().extend({ isEnabled: z.boolean().optional() }).parse(req.body);
    successResponse(res, await admin.updateProvider(Number(req.params.providerId), data, actor(req)));
  } catch (error) {
    next(error);
  }
}

export async function providerReadiness(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.providerReadiness(Number(req.params.providerId)));
  } catch (error) {
    next(error);
  }
}

// ---- Zones / rules / policy ----

const zoneSchema = z.object({
  id: z.number().int().positive().optional(),
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  country: z.string().length(2).optional(),
  state: z.string().max(120).optional().nullable(),
  city: z.string().max(120).optional().nullable(),
  areas: z.array(z.string().max(120)).max(200).optional(),
  isRemote: z.boolean().optional(),
  isActive: z.boolean().optional(),
  providerId: z.number().int().positive().optional().nullable(),
});

export async function upsertZone(req: Request, res: Response, next: NextFunction) {
  try {
    const data = zoneSchema.parse(req.body);
    successResponse(res, await admin.upsertZone(data, actor(req)));
  } catch (error) {
    next(error);
  }
}

export async function listZones(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.listZones());
  } catch (error) {
    next(error);
  }
}

const ruleSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().min(2).max(120),
  providerId: z.number().int().positive().optional().nullable(),
  zoneId: z.number().int().positive().optional().nullable(),
  vendorId: z.number().int().positive().optional().nullable(),
  method: z.enum(['HOME_DELIVERY', 'PICKUP_POINT', 'VENDOR_PICKUP', 'WAREHOUSE_FULFILMENT']).optional().nullable(),
  serviceLevel: z.enum(['ECONOMY', 'STANDARD', 'EXPRESS', 'SAME_DAY']).optional().nullable(),
  basis: z.enum(['FLAT', 'ZONE', 'DISTANCE', 'WEIGHT_SLAB', 'DIMENSION_SLAB', 'PROVIDER_QUOTE']),
  parcelSize: z.enum(['SMALL', 'MEDIUM', 'LARGE', 'OVERSIZE']).optional().nullable(),
  destinationState: z.string().max(120).optional().nullable(),
  destinationCity: z.string().max(120).optional().nullable(),
  minWeightGrams: z.number().int().min(0).optional().nullable(),
  maxWeightGrams: z.number().int().min(0).optional().nullable(),
  minDistanceKm: z.number().min(0).optional().nullable(),
  maxDistanceKm: z.number().min(0).optional().nullable(),
  baseAmount: z.number().min(0),
  perKgAmount: z.number().min(0).optional(),
  minCharge: z.number().min(0).optional(),
  codFee: z.number().min(0).optional(),
  subsidyAmount: z.number().min(0).optional(),
  subsidyPercent: z.number().min(0).max(100).optional(),
  isEstimate: z.boolean().optional(),
  etaMinDays: z.number().int().min(0).max(60).optional().nullable(),
  etaMaxDays: z.number().int().min(0).max(60).optional().nullable(),
  priority: z.number().int().min(1).max(999).optional(),
  isActive: z.boolean().optional(),
  effectiveFrom: z.coerce.date().optional().nullable(),
  effectiveTo: z.coerce.date().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

export async function upsertRule(req: Request, res: Response, next: NextFunction) {
  try {
    const data = ruleSchema.parse(req.body);
    successResponse(res, await admin.upsertPricingRule(data, actor(req)));
  } catch (error) {
    next(error);
  }
}

export async function listRules(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.listPricingRules());
  } catch (error) {
    next(error);
  }
}

const policySchema = z.object({
  vendorAcceptDeadlineHours: z.number().int().min(1).max(720).optional(),
  vendorDispatchDeadlineHours: z.number().int().min(1).max(1440).optional(),
  reminderLeadHours: z.number().int().min(0).max(168).optional(),
  escalationHours: z.number().int().min(1).max(720).optional(),
  autoCancelOnLate: z.boolean().optional(),
  escrowReleaseAfterDeliveryDays: z.number().int().min(0).max(60).optional(),
  deliveryOtpRequired: z.boolean().optional(),
  codEnabled: z.boolean().optional(),
  codFeeAmount: z.number().min(0).optional(),
  pickupPointsEnabled: z.boolean().optional(),
  pickupCollectionDeadlineDays: z.number().int().min(1).max(60).optional(),
  warehouseFulfilmentEnabled: z.boolean().optional(),
  warehouseFeesEnabled: z.boolean().optional(),
  minDeliveryCharge: z.number().min(0).optional(),
  freeDeliveryThreshold: z.number().min(0).optional().nullable(),
  maxQuoteAgeMinutes: z.number().int().min(5).max(1440).optional(),
});

export async function getPolicy(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.getPolicy());
  } catch (error) {
    next(error);
  }
}

export async function updatePolicy(req: Request, res: Response, next: NextFunction) {
  try {
    const data = policySchema.parse(req.body);
    successResponse(res, await admin.updatePolicy(data, actor(req)));
  } catch (error) {
    next(error);
  }
}

// ---- Pickup network ----

const pickupSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(120),
  address: z.string().min(5).max(300),
  city: z.string().min(2).max(120),
  state: z.string().min(2).max(120),
  country: z.string().length(2).optional(),
  postcode: z.string().max(20).optional().nullable(),
  phone: z.string().min(7).max(32).optional().nullable(),
  email: z.string().email().optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  operatingHours: z.record(z.string(), z.unknown()).optional(),
  capacityPerDay: z.number().int().min(1).optional().nullable(),
  collectionDeadlineDays: z.number().int().min(1).max(60).optional().nullable(),
  providerId: z.number().int().positive().optional().nullable(),
});

export async function listPickupLocations(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await pickupService.listPickupLocationsAdmin({
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function createPickupLocation(req: Request, res: Response, next: NextFunction) {
  try {
    const { code, name, address, city, state, country, postcode, phone, email, latitude, longitude, operatingHours, capacityPerDay, collectionDeadlineDays, providerId } = pickupSchema.parse(req.body);
    const a = actor(req);
    successResponse(
      res,
      await pickupService.createPickupLocation({
        code, name, address, city, state, country, postcode, phone, email, latitude, longitude,
        operatingHours, capacityPerDay, collectionDeadlineDays, providerId,
        actorId: a.userId, actorRole: a.role,
      }),
      201,
    );
  } catch (error) {
    next(error);
  }
}

export async function verifyPickupLocation(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z
      .object({
        note: z.string().min(10).max(500),
        operatingHours: z.record(z.string(), z.unknown()).optional().nullable(),
        collectionDeadlineDays: z.number().int().min(1).max(60).optional().nullable(),
      })
      .parse(req.body);
    const a = actor(req);
    successResponse(
      res,
      await pickupService.verifyPickupLocation({
        locationId: Number(req.params.locationId),
        actorId: a.userId,
        actorRole: a.role,
        note: data.note,
        operatingHours: data.operatingHours ?? null,
        collectionDeadlineDays: data.collectionDeadlineDays ?? null,
      }),
    );
  } catch (error) {
    next(error);
  }
}

export async function suspendPickupLocation(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ reason: z.string().min(5).max(500) }).parse(req.body);
    const a = actor(req);
    successResponse(
      res,
      await pickupService.suspendPickupLocation({
        locationId: Number(req.params.locationId),
        actorId: a.userId,
        actorRole: a.role,
        reason: data.reason,
      }),
    );
  } catch (error) {
    next(error);
  }
}

export async function markReadyForPickup(req: Request, res: Response, next: NextFunction) {
  try {
    const a = actor(req);
    const data = z.object({ note: z.string().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await pickupService.markReadyForPickup({ shipmentId: Number(req.params.shipmentId), actorId: a.userId, actorRole: a.role, note: data.note }));
  } catch (error) {
    next(error);
  }
}

// ---- Shipments / exceptions / sweeps ----

export async function listShipments(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await admin.listShipmentsAdmin({
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      providerCode: typeof req.query.providerCode === 'string' ? req.query.providerCode : undefined,
      orderId: req.query.orderId ? Number(req.query.orderId) : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      exceptionOnly: req.query.exceptionOnly === 'true',
    });
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function syncShipment(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await lifecycle.syncShipmentFromProvider(Number(req.params.shipmentId)));
  } catch (error) {
    next(error);
  }
}

export async function cancelShipment(req: Request, res: Response, next: NextFunction) {
  try {
    const a = actor(req);
    const data = z.object({ reason: z.string().min(5).max(500) }).parse(req.body);
    successResponse(res, await lifecycle.cancelShipment({ shipmentId: Number(req.params.shipmentId), actorId: a.userId, actorRole: a.role, reason: data.reason }));
  } catch (error) {
    next(error);
  }
}

export async function resolveException(req: Request, res: Response, next: NextFunction) {
  try {
    const a = actor(req);
    const data = z
      .object({ resolution: z.enum(['RESOLVED', 'REDELIVERY_SCHEDULED', 'RETURNED_TO_VENDOR', 'CANCELLED']), note: z.string().min(3).max(500) })
      .parse(req.body);
    successResponse(res, await lifecycle.resolveDeliveryException({ exceptionId: Number(req.params.exceptionId), actorId: a.userId, actorRole: a.role, ...data }));
  } catch (error) {
    next(error);
  }
}

export async function sweepDeadlines(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await fulfilment.sweepFulfilmentDeadlines());
  } catch (error) {
    next(error);
  }
}

export async function sweepUncollected(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await pickupService.sweepUncollectedParcels());
  } catch (error) {
    next(error);
  }
}

// ---- Billing / reconciliation ----

const invoiceSchema = z.object({
  providerId: z.number().int().positive(),
  invoiceRef: z.string().min(3).max(120),
  periodStart: z.coerce.date().optional().nullable(),
  periodEnd: z.coerce.date().optional().nullable(),
  currency: z.string().length(3).optional(),
  documentUrl: z.string().url().optional().nullable(),
  lines: z
    .array(
      z.object({
        shipmentId: z.number().int().positive().optional().nullable(),
        amount: z.number().min(0),
        customerCharge: z.number().min(0).optional().nullable(),
      }),
    )
    .min(1)
    .max(500),
});

export async function recordInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const data = invoiceSchema.parse(req.body);
    successResponse(res, await admin.recordProviderInvoice(data, actor(req)), 201);
  } catch (error) {
    next(error);
  }
}

export async function reconcileBilling(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z
      .object({ status: z.enum(['MATCHED', 'DISPUTED', 'SETTLED']), note: z.string().max(500).optional().nullable() })
      .parse(req.body);
    successResponse(res, await admin.reconcileBillingRecord({ billingId: Number(req.params.billingId), status: data.status, note: data.note ?? null }, actor(req)));
  } catch (error) {
    next(error);
  }
}

export async function listBilling(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(
      res,
      await admin.listBillingRecords({
        providerId: req.query.providerId ? Number(req.query.providerId) : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
      }),
    );
  } catch (error) {
    next(error);
  }
}

// ---- Reporting ----

export async function dashboard(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.deliveryDashboard());
  } catch (error) {
    next(error);
  }
}

export async function auditTrail(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(
      res,
      await admin.listDeliveryAudit({
        entityType: typeof req.query.entityType === 'string' ? req.query.entityType : undefined,
        entityId: req.query.entityId ? Number(req.query.entityId) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      }),
    );
  } catch (error) {
    next(error);
  }
}

export async function webhookHealth(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await webhooks.webhookHealth(typeof req.query.providerCode === 'string' ? req.query.providerCode : undefined));
  } catch (error) {
    next(error);
  }
}

export async function listReturns(req: Request, res: Response, next: NextFunction) {
  try {
    const a = actor(req);
    successResponse(
      res,
      await returnsService.listReturnShipments({ userId: a.userId, role: a.role }, { status: typeof req.query.status === 'string' ? req.query.status : undefined }),
    );
  } catch (error) {
    next(error);
  }
}
