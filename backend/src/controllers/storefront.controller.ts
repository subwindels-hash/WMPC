import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import * as storefrontService from '../services/storefront.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 4 — Storefront controller (Steps 27/29-30)
// ============================================================

export async function getActiveHomepage(_req: Request, res: Response, next: NextFunction) {
  try {
    const homepage = await storefrontService.getActiveHomepage();
    successResponse(res, homepage);
  } catch (error) {
    next(error);
  }
}

export async function listHomepages(req: Request, res: Response, next: NextFunction) {
  try {
    const includeArchived = req.query.archived === 'true';
    const homepages = await storefrontService.listHomepages(includeArchived);
    successResponse(res, homepages);
  } catch (error) {
    next(error);
  }
}

export async function getStorefrontFeed(req: Request, res: Response, next: NextFunction) {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : undefined;
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : undefined;
    const template = typeof req.query.template === 'string' ? req.query.template : undefined;
    if (limit !== undefined && (!Number.isFinite(limit) || limit < 1)) {
      throw createError(400, 'INVALID_INPUT', 'limit must be a positive number');
    }
    const { items, shuffled } = await storefrontService.getStorefrontFeed({ limit, categoryId, template });
    successResponse(res, items, 200, { shuffled });
  } catch (error) {
    next(error);
  }
}

export async function getRecommendations(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = Number(req.params.id);
    if (!Number.isFinite(productId) || productId < 1) {
      throw createError(400, 'INVALID_INPUT', 'Invalid product ID');
    }
    const limit = req.query.limit ? Number(req.query.limit) : 6;
    const items = await storefrontService.getRecommendations(productId, limit);
    successResponse(res, items);
  } catch (error) {
    next(error);
  }
}

// Admin-only template switching
export async function activateHomepage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const homepageId = Number(req.params.id);
    if (!Number.isFinite(homepageId) || homepageId < 1) {
      throw createError(400, 'INVALID_INPUT', 'Invalid homepage ID');
    }
    const homepage = await storefrontService.activateHomepage(homepageId, req.user.userId);

    // Audit trail (unified audit_logs table, per Section 16)
    await prisma.auditLog.create({
      data: {
        user_id: req.user.userId,
        role: req.user.roleName,
        action_type: 'activate_homepage',
        entity_type: 'homepage',
        entity_id: homepageId,
        metadata: { template: (homepage as { template?: string }).template, name: (homepage as { name?: string }).name },
        ip_address: req.ip,
      },
    });

    successResponse(res, homepage);
  } catch (error) {
    next(error);
  }
}
