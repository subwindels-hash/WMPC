import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as shipmentService from '../services/shipment.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function createShipment(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      orderId: z.number().int(),
      pickupAddress: z.string().max(500).optional(),
      route: z.unknown().optional(),
      notes: z.string().max(1000).optional(),
    }).parse(req.body);
    const shipment = await shipmentService.createShipment(data, req.user.userId);
    successResponse(res, shipment, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      status: z.enum(['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'CANCELLED']),
      note: z.string().max(1000).optional(),
    }).parse(req.body);
    const shipment = await shipmentService.updateShipmentStatus(Number(req.params.id), req.user.userId, data.status, data.note);
    successResponse(res, shipment);
  } catch (error) {
    next(error);
  }
}

export async function assignDriver(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ driverUserId: z.number().int() }).parse(req.body);
    const shipment = await shipmentService.assignDriver(Number(req.params.id), req.user.userId, data.driverUserId);
    successResponse(res, shipment);
  } catch (error) {
    next(error);
  }
}

export async function uploadProof(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      imageUrl: z.string().url().optional(),
      signatureUrl: z.string().url().optional(),
    }).parse(req.body);
    const shipment = await shipmentService.uploadProofOfDelivery(Number(req.params.id), req.user.userId, data);
    successResponse(res, shipment);
  } catch (error) {
    next(error);
  }
}

export async function getShipment(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const shipment = await shipmentService.getShipment(Number(req.params.id), req.user.userId);
    successResponse(res, shipment);
  } catch (error) {
    next(error);
  }
}

export async function getByOrder(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const shipment = await shipmentService.getShipmentByOrder(Number(req.params.orderId), req.user.userId);
    successResponse(res, shipment);
  } catch (error) {
    next(error);
  }
}

export async function track(req: Request, res: Response, next: NextFunction) {
  try {
    const shipment = await shipmentService.trackByNumber(req.params.trackingNumber);
    successResponse(res, shipment);
  } catch (error) {
    next(error);
  }
}

export async function deliveryJobs(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await shipmentService.deliveryJobs(req.user.userId, req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function vendorShipments(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await shipmentService.vendorShipments(req.user.userId, req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}
