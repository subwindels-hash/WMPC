import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as providerConfig from '../services/authProviders/authProviderConfig.service.js';
import * as oauthFlow from '../services/authProviders/oauthFlow.service.js';
import { AUTH_PROVIDER_IDS } from '../services/authProviders/authProvider.constants.js';
import { isAuthProviderId } from '../services/authProviders/authProvider.registry.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Authentication provider controllers
//
// Two surfaces, deliberately separate:
//
//  · PUBLIC — `/auth/providers` (what buttons/widgets this deployment shows),
//    `/auth/oauth/:provider/start`, `/auth/oauth/:provider/callback` and
//    `/auth/oauth/exchange`. None of them can return a secret. The start and
//    callback endpoints are browser navigations, so failures redirect to the
//    login page with a short, safe error code instead of rendering JSON.
//
//  · SUPER ADMIN — everything under `/super-admin/configuration/auth-providers`,
//    protected by the existing `requireRoles('SUPER_ADMIN')` middleware. Only
//    the overview, save, validate and enable/disable actions exist: there is no
//    endpoint that returns a credential, because secrets are write-only.
// ============================================================

function socialProviderParam(req: Request): 'google' | 'apple' {
  const value = String(req.params.provider ?? '').toLowerCase();
  if (value !== 'google' && value !== 'apple') {
    throw createError(404, 'UNKNOWN_PROVIDER', `Unknown social login provider: ${value}`);
  }
  return value;
}

function anyProviderParam(req: Request) {
  const value = String(req.params.provider ?? '').toLowerCase();
  if (!isAuthProviderId(value)) {
    throw createError(404, 'UNKNOWN_PROVIDER', `Unknown authentication provider: ${value}`);
  }
  return value;
}

// ---- Public ----

export async function publicProviderConfig(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await providerConfig.getPublicAuthProviderConfig());
  } catch (error) {
    next(error);
  }
}

/**
 * GET /auth/oauth/:provider/start
 *
 * A full-page navigation, not an API call: the browser must follow the 302 to
 * the provider so the authorization code never passes through JavaScript on a
 * different origin.
 */
export async function startOauth(req: Request, res: Response, next: NextFunction) {
  let provider: 'google' | 'apple' | null = null;
  try {
    provider = socialProviderParam(req);
    const redirectAfter = typeof req.query.redirect === 'string' ? req.query.redirect : null;
    const url = await oauthFlow.beginOauth(provider, {
      redirectAfter,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    // No-store: the authorize URL contains state/nonce material.
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(302, url);
  } catch (error) {
    if (!provider) {
      next(error);
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(302, oauthFlow.oauthErrorRedirect(provider, error));
  }
}

/**
 * GET|POST /auth/oauth/:provider/callback
 *
 * Apple posts back (response_mode=form_post); Google uses GET. Both are handled
 * identically, and every failure redirects to the login page with a safe code.
 */
export async function oauthCallback(req: Request, res: Response, next: NextFunction) {
  let provider: 'google' | 'apple' | null = null;
  try {
    provider = socialProviderParam(req);
    const params = { ...(req.query as Record<string, unknown>), ...(req.body as Record<string, unknown>) };
    const result = await oauthFlow.handleOauthCallback(provider, {
      code: typeof params.code === 'string' ? params.code : null,
      state: typeof params.state === 'string' ? params.state : null,
      error: typeof params.error === 'string' ? params.error : null,
      user: typeof params.user === 'string' ? params.user : null,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(303, result.redirectUrl);
  } catch (error) {
    if (!provider) {
      next(error);
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(303, oauthFlow.oauthErrorRedirect(provider, error));
  }
}

const exchangeSchema = z.object({ code: z.string().min(1, 'A sign-in code is required') });

/** POST /auth/oauth/exchange — trade the one-time code for real tokens. */
export async function exchangeOauthCode(req: Request, res: Response, next: NextFunction) {
  try {
    const { code } = exchangeSchema.parse(req.body ?? {});
    const result = await oauthFlow.exchangeOauthLoginCode(code, {
      deviceInfo: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    res.setHeader('Cache-Control', 'no-store');
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

/**
 * POST /auth/oauth/:provider/link/start — authenticated account linking.
 *
 * Linking is only ever initiated from an existing session, which is what keeps
 * a social identity from being attached to an account the caller does not
 * control. There is deliberately no "link by email" path.
 */
export async function startOauthLink(req: Request, res: Response, next: NextFunction) {
  try {
    const provider = socialProviderParam(req);
    const userId = req.user?.userId;
    if (!userId) throw createError(401, 'UNAUTHORIZED', 'Authentication is required to link an account');
    const url = await oauthFlow.beginOauth(provider, {
      linkUserId: userId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    res.setHeader('Cache-Control', 'no-store');
    successResponse(res, { authorizationUrl: url });
  } catch (error) {
    next(error);
  }
}

// ---- Super Admin ----

function actorId(req: Request): number {
  const id = req.user?.userId;
  if (!id) throw createError(401, 'UNAUTHORIZED', 'Authentication is required');
  return id;
}

export async function providerOverview(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await providerConfig.getAuthProviderOverview());
  } catch (error) {
    next(error);
  }
}

const saveSchema = z.object({
  config: z.record(z.string(), z.unknown()).optional(),
  credentials: z.record(z.string(), z.string()).optional(),
});

export async function saveProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const provider = anyProviderParam(req);
    const body = saveSchema.parse(req.body ?? {});
    const result = await providerConfig.saveAuthProviderConfig(actorId(req), provider, {
      config: body.config as Record<string, unknown> | undefined,
      credentials: body.credentials,
    });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function validateProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const provider = anyProviderParam(req);
    const result = await providerConfig.validateAuthProvider(actorId(req), provider);
    successResponse(res, {
      validation: result,
      provider: await providerConfig.getProviderStatus(provider),
    });
  } catch (error) {
    next(error);
  }
}

const stateSchema = z.object({ enabled: z.boolean() });

export async function setProviderState(req: Request, res: Response, next: NextFunction) {
  try {
    const provider = anyProviderParam(req);
    const { enabled } = stateSchema.parse(req.body ?? {});
    successResponse(res, await providerConfig.setAuthProviderEnabled(actorId(req), provider, enabled));
  } catch (error) {
    next(error);
  }
}

/** Exported for the OpenAPI generator's route introspection. */
export const AUTH_PROVIDER_ROUTE_IDS = AUTH_PROVIDER_IDS;
