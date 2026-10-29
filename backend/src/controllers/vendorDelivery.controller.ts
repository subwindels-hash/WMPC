// ============================================================
// WMPC Delivery Service — vendor "Orders & Delivery" API
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as fulfilment from '../services/delivery/fulfilment.service.js';
import * as lifecycle from '../services/delivery/shipmentLifecycle.service.js';
import * as returnsService from '../services/delivery/returns.service.js';
import * as trackingService from '../services/delivery/tracking.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

function actor(req: Request) {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return { actorId: req.user.userId, actorRole: req.user.roleName };
}

export async function listFulfilments(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId } = actor(req);
    const result = await fulfilment.listVendorFulfilments(actorId, {
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      overdueOnly: req.query.overdueOnly === 'true',
    });
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function performance(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId } = actor(req);
    successResponse(res, await fulfilment.vendorDeliveryPerformance(actorId));
  } catch (error) {
    next(error);
  }
}

export async function acceptOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const data = z.object({ note: z.string().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await fulfilment.acceptOrder({ groupId: Number(req.params.groupId), actorId, actorRole, note: data.note }));
  } catch (error) {
    next(error);
  }
}

export async function rejectOrder(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const data = z.object({ reason: z.string().min(5).max(500) }).parse(req.body);
    successResponse(res, await fulfilment.rejectOrder({ groupId: Number(req.params.groupId), actorId, actorRole, reason: data.reason }));
  } catch (error) {
    next(error);
  }
}

export async function markPrepared(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const data = z.object({ note: z.string().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await fulfilment.markPrepared({ groupId: Number(req.params.groupId), actorId, actorRole, note: data.note }));
  } catch (error) {
    next(error);
  }
}

export async function markReady(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const data = z.object({ note: z.string().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await fulfilment.markReadyForDispatch({ groupId: Number(req.params.groupId), actorId, actorRole, note: data.note }));
  } catch (error) {
    next(error);
  }
}

export async function dispatch(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const data = z
      .object({
        mode: z.enum(['COURIER_API', 'MANUAL_WAYBILL', 'DROP_OFF']),
        providerCode: z.string().max(40).optional().nullable(),
        handoverRef: z.string().min(4).max(120).optional().nullable(),
        pickupOn: z.coerce.date().optional().nullable(),
        note: z.string().max(500).optional().nullable(),
      })
      .parse(req.body);
    successResponse(
      res,
      await fulfilment.dispatchOrder({
        groupId: Number(req.params.groupId),
        actorId,
        actorRole,
        mode: data.mode,
        providerCode: data.providerCode ?? null,
        handoverRef: data.handoverRef ?? null,
        pickupOn: data.pickupOn ?? null,
        note: data.note ?? null,
      }),
    );
  } catch (error) {
    next(error);
  }
}

export async function recordWaybill(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const data = z
      .object({ trackingRef: z.string().min(4).max(120), providerCode: z.string().min(2).max(40), notes: z.string().max(500).optional() })
      .parse(req.body);
    successResponse(
      res,
      await lifecycle.recordManualWaybill({
        shipmentId: Number(req.params.shipmentId),
        trackingRef: data.trackingRef,
        providerCode: data.providerCode,
        actorId,
        actorRole,
        notes: data.notes ?? null,
      }),
    );
  } catch (error) {
    next(error);
  }
}

export async function label(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    successResponse(res, await lifecycle.getShipmentLabel(Number(req.params.shipmentId), actorId, actorRole));
  } catch (error) {
    next(error);
  }
}

export async function cancelShipment(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const data = z.object({ reason: z.string().min(5).max(500) }).parse(req.body);
    successResponse(res, await lifecycle.cancelShipment({ shipmentId: Number(req.params.shipmentId), actorId, actorRole, reason: data.reason }));
  } catch (error) {
    next(error);
  }
}

export async function shipmentDetail(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    successResponse(res, await lifecycle.getShipmentDetail(Number(req.params.shipmentId), actorId, actorRole));
  } catch (error) {
    next(error);
  }
}

export async function raiseException(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const data = z
      .object({
        type: z.enum([
          'CUSTOMER_UNREACHABLE',
          'ADDRESS_INVALID',
          'CUSTOMER_REFUSED',
          'COD_UNAVAILABLE',
          'DAMAGED',
          'LOST',
          'WEIGHT_DISCREPANCY',
          'PROVIDER_OUTAGE',
          'WEATHER',
          'OTHER',
        ]),
        reason: z.string().min(5).max(500),
        nextAction: z.string().max(500).optional().nullable(),
        redeliveryAt: z.coerce.date().optional().nullable(),
        evidence: z.record(z.string(), z.unknown()).optional().nullable(),
      })
      .parse(req.body);
    successResponse(
      res,
      await lifecycle.raiseDeliveryException({
        shipmentId: Number(req.params.shipmentId),
        type: data.type,
        reason: data.reason,
        nextAction: data.nextAction ?? null,
        redeliveryAt: data.redeliveryAt ?? null,
        actorId,
        actorRole,
        evidence: data.evidence ?? null,
      }),
      201,
    );
  } catch (error) {
    next(error);
  }
}

export async function resolveException(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const data = z
      .object({
        resolution: z.enum(['RESOLVED', 'REDELIVERY_SCHEDULED', 'RETURNED_TO_VENDOR', 'CANCELLED']),
        note: z.string().min(3).max(500),
      })
      .parse(req.body);
    successResponse(
      res,
      await lifecycle.resolveDeliveryException({
        exceptionId: Number(req.params.exceptionId),
        resolution: data.resolution,
        note: data.note,
        actorId,
        actorRole,
      }),
    );
  } catch (error) {
    next(error);
  }
}

export async function orderTracking(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const shipments = await lifecycle.listOrderShipments(Number(req.params.orderId), actorId, actorRole);
    successResponse(res, shipments);
  } catch (error) {
    next(error);
  }
}

export async function trackByNumber(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await trackingService.trackByTrackingNumber(req.params.trackingNumber));
  } catch (error) {
    next(error);
  }
}

export async function listReturns(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    successResponse(
      res,
      await returnsService.listReturnShipments(
        { userId: actorId, role: actorRole },
        { status: typeof req.query.status === 'string' ? req.query.status : undefined },
      ),
    );
  } catch (error) {
    next(error);
  }
}

export async function arrangeReturn(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const data = z
      .object({
        mode: z.enum(['PROVIDER', 'MANUAL', 'DROP_OFF']),
        providerCode: z.string().max(40).optional().nullable(),
        reverseTrackingRef: z.string().max(120).optional().nullable(),
        pickupScheduledAt: z.coerce.date().optional().nullable(),
        dropOffInstructions: z.string().max(1000).optional().nullable(),
        costToCustomer: z.number().min(0).optional().nullable(),
      })
      .parse(req.body);
    successResponse(
      res,
      await returnsService.approveAndArrangeReturn({
        returnShipmentId: Number(req.params.returnId),
        actorId,
        actorRole,
        ...data,
      }),
    );
  } catch (error) {
    next(error);
  }
}

export async function receiveReturn(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const data = z.object({ note: z.string().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await returnsService.markReturnReceived({ returnShipmentId: Number(req.params.returnId), actorId, actorRole, note: data.note }));
  } catch (error) {
    next(error);
  }
}

export async function inspectReturn(req: Request, res: Response, next: NextFunction) {
  try {
    const { actorId, actorRole } = actor(req);
    const data = z
      .object({
        condition: z.enum(['NEW', 'USED', 'DAMAGED', 'DEFECTIVE']),
        outcome: z.enum(['ACCEPTED', 'REJECTED']),
        notes: z.string().max(1000).optional().nullable(),
        images: z.array(z.string().url()).max(6).optional(),
        refundAmount: z.number().min(0).optional().nullable(),
      })
      .parse(req.body);
    successResponse(
      res,
      await returnsService.recordReturnInspection({
        returnShipmentId: Number(req.params.returnId),
        actorId,
        actorRole,
        ...data,
        images: data.images,
        notes: data.notes ?? null,
        refundAmount: data.refundAmount ?? null,
      }),
    );
  } catch (error) {
    next(error);
  }
}
