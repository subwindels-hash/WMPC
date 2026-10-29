// ============================================================
// WMPC Delivery Service — customer & public API
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as quoteService from '../services/delivery/quote.service.js';
import * as trackingService from '../services/delivery/tracking.service.js';
import * as pickupService from '../services/delivery/pickup.service.js';
import * as returnsService from '../services/delivery/returns.service.js';
import * as addressService from '../services/delivery/address.service.js';
import * as lifecycle from '../services/delivery/shipmentLifecycle.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const addressSchema = z.object({
  label: z.string().max(40).optional(),
  recipientName: z.string().min(2).max(120),
  phone: z.string().min(7).max(32),
  line1: z.string().min(3).max(240),
  line2: z.string().max(240).optional().nullable(),
  landmark: z.string().max(240).optional().nullable(),
  city: z.string().min(2).max(120),
  state: z.string().min(2).max(120),
  postcode: z.string().max(20).optional().nullable(),
  country: z.string().length(2).optional(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  deliveryNotes: z.string().max(500).optional().nullable(),
  isDefault: z.boolean().optional(),
});

const itemSchema = z.object({ productId: z.number().int().positive(), quantity: z.number().int().positive() });

const parcelSchema = z.object({
  weightGrams: z.number().int().min(0).max(200_000).optional().nullable(),
  lengthCm: z.number().min(0).max(400).optional().nullable(),
  widthCm: z.number().min(0).max(400).optional().nullable(),
  heightCm: z.number().min(0).max(400).optional().nullable(),
  quantity: z.number().int().positive().max(100).optional().nullable(),
});

const quoteRequestSchema = z.object({
  vendorId: z.number().int().positive(),
  addressId: z.number().int().positive().optional(),
  address: addressSchema.partial({ recipientName: true, phone: true, line1: true }).optional(),
  items: z.array(itemSchema).max(100).optional(),
  parcels: z.array(parcelSchema).max(50).optional(),
  method: z.enum(['HOME_DELIVERY', 'PICKUP_POINT', 'VENDOR_PICKUP', 'WAREHOUSE_FULFILMENT']).optional(),
  serviceLevel: z.enum(['ECONOMY', 'STANDARD', 'EXPRESS', 'SAME_DAY']).optional().nullable(),
  providerCode: z.string().max(40).optional().nullable(),
  cashOnDelivery: z.boolean().optional(),
  orderSubtotal: z.number().min(0).optional().nullable(),
  distanceKm: z.number().min(0).max(5000).optional().nullable(),
  idempotencyKey: z.string().min(8).max(120).optional().nullable(),
});

async function resolveAddressInput(req: Request, parsed: z.infer<typeof quoteRequestSchema>) {
  if (parsed.addressId) {
    const rows = await addressService.listAddresses(req.user!.userId);
    const address = rows.find((row) => row.id === parsed.addressId);
    if (!address) throw createError(404, 'ADDRESS_NOT_FOUND', 'Delivery address not found');
    return {
      recipientName: address.recipient_name,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2,
      landmark: address.landmark,
      city: address.city,
      state: address.state,
      postcode: address.postcode,
      country: address.country,
      latitude: address.latitude == null ? null : Number(address.latitude),
      longitude: address.longitude == null ? null : Number(address.longitude),
      deliveryNotes: address.delivery_notes,
      addressId: address.id,
    };
  }
  if (!parsed.address) throw createError(400, 'DELIVERY_ADDRESS_REQUIRED', 'A delivery address is required');
  return { ...parsed.address, line1: parsed.address.line1 ?? null } as never;
}

export async function createQuote(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const parsed = quoteRequestSchema.parse(req.body);
    const address = await resolveAddressInput(req, parsed);
    const quote = await quoteService.createDeliveryQuote({
      customerId: req.user.userId,
      vendorId: parsed.vendorId,
      items: parsed.items,
      parcels: parsed.parcels as never,
      address: address as never,
      method: parsed.method,
      serviceLevel: parsed.serviceLevel ?? null,
      providerCode: parsed.providerCode ?? null,
      cashOnDelivery: parsed.cashOnDelivery,
      orderSubtotal: parsed.orderSubtotal ?? null,
      distanceKm: parsed.distanceKm ?? null,
      idempotencyKey: parsed.idempotencyKey ?? null,
    });
    successResponse(res, quoteService.quoteView(quote as never), 201);
  } catch (error) {
    next(error);
  }
}

export async function listOptions(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const parsed = quoteRequestSchema.parse(req.body);
    const address = await resolveAddressInput(req, parsed);
    const result = await quoteService.listDeliveryOptions({
      customerId: req.user.userId,
      vendorId: parsed.vendorId,
      items: parsed.items,
      parcels: parsed.parcels as never,
      address: address as never,
      cashOnDelivery: parsed.cashOnDelivery,
      orderSubtotal: parsed.orderSubtotal ?? null,
      distanceKm: parsed.distanceKm ?? null,
      providerCode: parsed.providerCode ?? null,
    });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function getQuote(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const quote = await quoteService.getQuoteForCustomer(req.params.quoteRef, req.user.userId);
    successResponse(res, quoteService.quoteView(quote as never));
  } catch (error) {
    next(error);
  }
}

export async function trackShipment(req: Request, res: Response, next: NextFunction) {
  try {
    const view = await trackingService.trackByTrackingNumber(req.params.trackingNumber);
    successResponse(res, view);
  } catch (error) {
    next(error);
  }
}

export async function trackOrder(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const view = await trackingService.trackOrderForCustomer(Number(req.params.orderId), req.user.userId);
    successResponse(res, view);
  } catch (error) {
    next(error);
  }
}

export async function orderShipments(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const shipments = await lifecycle.listOrderShipments(Number(req.params.orderId), req.user.userId, req.user.roleName);
    successResponse(res, shipments);
  } catch (error) {
    next(error);
  }
}

export async function pickupPoints(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await pickupService.listPickupLocations({
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      city: typeof req.query.city === 'string' ? req.query.city : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function myPickupParcels(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const parcels = await pickupService.listMyPickupParcels(req.user.userId);
    successResponse(res, parcels);
  } catch (error) {
    next(error);
  }
}

/**
 * Request the delivery verification code for the caller's own shipment.
 * The code is returned to the authenticated owner (in production it is also
 * delivered by SMS); only its hash is stored server-side.
 */
export async function requestDeliveryCode(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const shipment = await lifecycle.getShipmentDetail(Number(req.params.shipmentId), req.user.userId, req.user.roleName);
    if (shipment.order.customer_id !== req.user.userId) {
      throw createError(403, 'FORBIDDEN', 'Only the customer on this order can request a delivery code');
    }
    const result = await lifecycle.issueDeliveryOtp(shipment.id, req.user.userId);
    successResponse(res, result, 201);
  } catch (error) {
    next(error);
  }
}

/**
 * Confirm a delivery with the recipient's code.
 *
 * The code is the credential, so the bearer needs no extra role to submit it —
 * but it is rate-limited by the service (five wrong attempts lock it) and every
 * attempt is audited. Only a correct code moves the shipment to DELIVERED, and
 * settlement follows that transition, not the caller's request.
 */
export async function confirmDelivery(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z
      .object({
        otp: z.string().regex(/^\d{6}$/, 'A 6-digit delivery code is required'),
        recipientName: z.string().min(2).max(120).optional().nullable(),
      })
      .parse(req.body);
    const applied = await lifecycle.confirmDeliveryWithOtp({
      shipmentId: Number(req.params.shipmentId),
      otp: data.otp,
      actorId: req.user.userId,
      actorRole: req.user.roleName,
      recipientName: data.recipientName ?? null,
    });
    successResponse(res, applied);
  } catch (error) {
    next(error);
  }
}

/**
 * Courier/operator handover evidence: a recipient signature or a delivery photo.
 * Vendors are refused by the service — the evidence path exists so a delivery
 * can be closed truthfully, not so a seller can close it early.
 */
export async function confirmDeliveryWithEvidence(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z
      .object({
        method: z.enum(['SIGNATURE', 'PHOTO']),
        evidenceUrl: z.string().url().max(600),
        recipientName: z.string().min(2).max(120).optional().nullable(),
        note: z.string().max(300).optional().nullable(),
      })
      .parse(req.body);
    const applied = await lifecycle.confirmDeliveryWithEvidence({
      shipmentId: Number(req.params.shipmentId),
      method: data.method,
      evidenceUrl: data.evidenceUrl,
      recipientName: data.recipientName ?? null,
      actorId: req.user.userId,
      actorRole: req.user.roleName,
      note: data.note ?? null,
    });
    successResponse(res, applied);
  } catch (error) {
    next(error);
  }
}

// ---- Address book ----

export async function listAddresses(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await addressService.listAddresses(req.user.userId));
  } catch (error) {
    next(error);
  }
}

export async function createAddress(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = addressSchema.parse(req.body);
    successResponse(res, await addressService.createAddress(req.user.userId, data), 201);
  } catch (error) {
    next(error);
  }
}

export async function updateAddress(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = addressSchema.partial().parse(req.body);
    successResponse(res, await addressService.updateAddress(req.user.userId, Number(req.params.id), data));
  } catch (error) {
    next(error);
  }
}

export async function deleteAddress(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await addressService.archiveAddress(req.user.userId, Number(req.params.id)));
  } catch (error) {
    next(error);
  }
}

// ---- Returns ----

export async function returnEligibility(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await returnsService.checkReturnEligibility(Number(req.params.orderId), req.user.userId);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

const returnSchema = z.object({
  orderId: z.number().int().positive(),
  reason: z.string().min(10).max(1000),
  items: z
    .array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().positive(), orderItemId: z.number().int().positive().optional(), reason: z.string().max(500).optional() }))
    .min(1)
    .max(50),
  method: z.enum(['HOME_DELIVERY', 'VENDOR_PICKUP', 'PICKUP_POINT']).optional(),
  evidenceImages: z.array(z.string().url()).max(6).optional(),
});

export async function requestReturn(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = returnSchema.parse(req.body);
    const result = await returnsService.requestReturnShipment({ ...data, customerId: req.user.userId });
    successResponse(res, result, 201);
  } catch (error) {
    next(error);
  }
}

export async function listReturns(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const rows = await returnsService.listReturnShipments(
      { userId: req.user.userId, role: req.user.roleName },
      { status: typeof req.query.status === 'string' ? req.query.status : undefined },
    );
    successResponse(res, rows);
  } catch (error) {
    next(error);
  }
}

export async function getReturn(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await returnsService.getReturnForCustomer(Number(req.params.id), req.user.userId));
  } catch (error) {
    next(error);
  }
}
