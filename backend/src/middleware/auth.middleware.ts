import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/token.js';
import { createError } from './errorHandler.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext } from '../config/database.js';
import { authIdentityContext } from '../services/auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

/**
 * Verify JWT access token from Authorization header
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw createError(401, 'UNAUTHORIZED', 'No access token provided');
    }

    const token = authHeader.split(' ')[1];
    const payload = verifyAccessToken(token);

    // Module 12 — identity resolution is platform-level: the token's own
    // user row must resolve regardless of the request tenant header (a
    // header-less API client with a valid Bearer token must authenticate;
    // under a tenant/NULL GUC the tenant_isolation policy would hide the
    // row post-FORCE). Only ever reads the caller's OWN row by token userId.
    const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
      dbtx.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, account_status: true },
      }),
    );

    if (!user || user.account_status !== 'ACTIVE') {
      throw createError(401, 'ACCOUNT_INACTIVE', 'Account is not active');
    }

    req.user = payload;
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Optional authentication — doesn't fail if no token present
 */
export async function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const payload = verifyAccessToken(token);
      // Module 12 — platform identity read (see authenticate above).
      const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
        dbtx.user.findUnique({
          where: { id: payload.userId },
          select: { id: true, account_status: true },
        }),
      );
      if (user && user.account_status === 'ACTIVE') {
        req.user = payload;
      }
    }
    next();
  } catch {
    // Silently continue without authentication
    next();
  }
}
