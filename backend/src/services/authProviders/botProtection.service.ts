// ============================================================
// WMPC — Bot protection enforcement middleware
//
// A widget being visible is not a security control. When the Super Admin
// enables reCAPTCHA or Turnstile for a form, the corresponding backend endpoint
// verifies the token against the provider's Siteverify API and refuses the
// request when the token is missing, invalid, expired, scored too low, scoped
// to the wrong action, issued for another hostname, or replayed.
//
// Which provider applies is decided server-side by the same precedence policy
// the browser uses to render a widget (`resolveBotProtection`), so the two can
// never disagree and two widgets can never be mounted on one form.
//
// Fail-closed behaviour: if a provider is switched on but its configuration is
// invalid, the request is rejected with 503 rather than being treated as
// "no challenge configured".
// ============================================================

import { PrismaClient } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { authIdentityContext } from '../auth.service.js';
import {
  BOT_TOKEN_BODY_FIELD,
  BOT_TOKEN_HEADER,
  BOT_TOKEN_REPLAY_TTL_MS,
  type BotProviderId,
  type ProtectedForm,
} from './authProvider.constants.js';
import { getBotRequirementForForm } from './authProviderConfig.service.js';
import { recaptchaActionFor } from './authProvider.registry.js';
import { sha256Hex } from './authProvider.crypto.js';
import { verifyBotToken, type BotVerifyResult, type FetchLike } from './botVerification.js';

const prisma = new PrismaClient(prismaClientOptions());

export interface BotCheckOutcome {
  ok: boolean;
  provider?: BotProviderId;
  reason?: string;
  errorCodes?: string[];
}

/** Extract the token from the header first, then the JSON body. */
export function extractBotToken(req: Pick<Request, 'headers' | 'body'>): string | null {
  const header = req.headers[BOT_TOKEN_HEADER] ?? req.headers[BOT_TOKEN_HEADER.toLowerCase()];
  if (typeof header === 'string' && header.trim()) return header.trim();
  const body = (req.body ?? {}) as Record<string, unknown>;
  const value = body[BOT_TOKEN_BODY_FIELD];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * Verify and consume a challenge token for a form. Returns `{ok:true}` when the
 * form is unprotected (no provider enabled) — callers only invoke this through
 * the middleware, which already checked.
 */
export async function checkBotProtection(
  form: ProtectedForm,
  token: string | null,
  options: { ipAddress?: string; fetchImpl?: FetchLike } = {},
): Promise<BotCheckOutcome> {
  // Enabled-but-broken throws here; it must never silently downgrade to
  // "unprotected", so the error is deliberately allowed to propagate.
  const requirement = await getBotRequirementForForm(form);
  if (!requirement) return { ok: true };

  if (!token) {
    return { ok: false, provider: requirement.provider, reason: 'CAPTCHA_REQUIRED', errorCodes: ['missing-token'] };
  }

  const config = requirement.config;
  const allowedHostnames = Array.isArray(config.allowedHostnames)
    ? config.allowedHostnames.map(String)
    : [];

  const verification: BotVerifyResult = await verifyBotToken(requirement.provider, {
    secret: requirement.secret,
    token,
    remoteIp: options.ipAddress,
    expectedHostnames: allowedHostnames,
    ...(requirement.provider === 'recaptcha'
      ? {
          expectedAction: config.version === 'v3' ? recaptchaActionFor(config, form) : undefined,
          minScore: config.version === 'v3' ? Number(config.minScore ?? 0.5) : undefined,
        }
      : {}),
    fetchImpl: options.fetchImpl,
  });

  if (!verification.success) {
    return {
      ok: false,
      provider: requirement.provider,
      reason: 'CAPTCHA_FAILED',
      errorCodes: verification.errorCodes,
    };
  }

  // Single-use: a valid token may be presented exactly once. A fresh insert
  // that violates the unique token hash is by definition a replay.
  const tokenHash = sha256Hex(`${requirement.provider}:${token}`);
  try {
    await withTenantContext(authIdentityContext(), async (tx) => {
      await tx.botChallengeUse.deleteMany({ where: { expires_at: { lt: new Date() } } });
      await tx.botChallengeUse.create({
        data: {
          token_hash: tokenHash,
          provider: requirement.provider,
          form,
          hostname: verification.hostname ?? null,
          score: verification.score ?? null,
          expires_at: new Date(Date.now() + BOT_TOKEN_REPLAY_TTL_MS),
        },
      });
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') {
      return { ok: false, provider: requirement.provider, reason: 'CAPTCHA_REPLAYED', errorCodes: ['token-replayed'] };
    }
    throw error;
  }

  return { ok: true, provider: requirement.provider };
}

/**
 * Express middleware factory. Attach to a public endpoint only; handlers keep
 * working untouched when no provider protects that form.
 */
export function requireBotProtection(form: ProtectedForm) {
  return async function botProtectionGuard(req: Request, _res: Response, next: NextFunction): Promise<void> {
    try {
      // First-run Super Admin bootstrap must never be blocked by bot
      // protection: a misconfigured challenge would leave a fresh install with
      // no way in. The flag cannot mint staff on an installed platform —
      // admin.service refuses unless no Super Admin exists.
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (form === 'register' && body.bootstrapFirstSuperAdmin === true) {
        next();
        return;
      }
      const token = extractBotToken(req);
      let outcome: BotCheckOutcome;
      try {
        outcome = await checkBotProtection(form, token, { ipAddress: req.ip });
      } catch (error) {
        // Enabled but unusable configuration. Registration and password
        // recovery stay closed. Sign-in continues to the credential check,
        // where only platform staff can obtain a session — a broken provider
        // must not lock administrators out of the screen that repairs it.
        if (form !== 'login' || (error as { code?: string }).code !== 'BOT_PROTECTION_MISCONFIGURED') throw error;
        (req as Request & { botProtectionMisconfigured?: boolean }).botProtectionMisconfigured = true;
        next();
        return;
      }
      if (outcome.ok) {
        next();
        return;
      }
      // Deliberately no token, no secret, no provider response body in logs.
      const statusCode = outcome.reason === 'CAPTCHA_REQUIRED' ? 400 : 403;
      next(
        createError(
          statusCode,
          outcome.reason ?? 'CAPTCHA_FAILED',
          outcome.reason === 'CAPTCHA_REQUIRED'
            ? 'Please complete the human verification challenge and try again.'
            : 'Human verification failed. Please refresh the page and try again.',
          { provider: outcome.provider, codes: outcome.errorCodes },
        ),
      );
    } catch (error) {
      next(error);
    }
  };
}
