import { Request, Response, NextFunction } from 'express';
import * as fraudService from '../services/fraud.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function listFraudAlerts(req: Request, res: Response, next: NextFunction) {
  try {
    const page = parseInt(String(req.query.page)) || 1;
    const limit = parseInt(String(req.query.limit)) || 20;
    const status = req.query.status as string | undefined;
    const alertType = req.query.alertType as string | undefined;
    const result = await fraudService.listFraudAlerts(page, limit, status, alertType);
    successResponse(res, result.alerts, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

export async function getFraudStats(req: Request, res: Response, next: NextFunction) {
  try {
    const stats = await fraudService.getFraudStats();
    successResponse(res, stats);
  } catch (error) {
    next(error);
  }
}

export async function resolveFraudAlert(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const alertId = parseInt(req.params.id);
    if (isNaN(alertId)) throw createError(400, 'INVALID_INPUT', 'Invalid alert ID');

    const { status, note } = req.body;
    if (!['APPROVED', 'REJECTED', 'ESCALATED', 'RESOLVED'].includes(status)) {
      throw createError(400, 'INVALID_STATUS', 'Status must be APPROVED, REJECTED, ESCALATED, or RESOLVED');
    }

    const result = await fraudService.resolveFraudAlert(
      alertId,
      req.user.userId,
      status,
      note
    );
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function scoreFraud(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId, ipAddress, deviceFingerprint, amount } = req.body;
    if (!userId) throw createError(400, 'MISSING_USER_ID', 'userId is required');

    const result = await fraudService.evaluateAndAlert({
      userId,
      ipAddress,
      deviceFingerprint,
      amount,
    });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}
