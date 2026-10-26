import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { redactError } from '../utils/redact.js';

export interface AppError extends Error {
  statusCode?: number;
  code?: string;
  details?: unknown;
}

export function globalErrorHandler(
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction
): Response {
  // Zod validation errors
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: err.issues.map((i) => ({
          field: i.path.join('.'),
          message: i.message,
        })),
      },
    });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      success: false,
      error: { code: 'INVALID_TOKEN', message: 'Invalid or expired token' },
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      error: { code: 'TOKEN_EXPIRED', message: 'Token has expired' },
    });
  }

  // Prisma "record not found" / constraint failures thrown outside a service
  // only when a dashboard acts on a stale row (a review deleted in another tab,
  // a refund already processed, a document removed by a colleague). Left
  // unmapped they surfaced as HTTP 500 "An internal error occurred", which
  // told the operator nothing and paged the error budget for a client-side
  // race. Classify them instead of masking them: the cause is still logged at
  // the mapped status, and the body stays as redacted as before.
  const prismaMapping = mapPrismaError(err);
  if (prismaMapping) {
    return res.status(prismaMapping.statusCode).json({
      success: false,
      error: { code: prismaMapping.code, message: prismaMapping.message },
    });
  }

  // Outbound provider/gateway call failures (DNS, refused connection, TLS,
  // timeout). Providers such as the Nigerian value-added services and telecom
  // adapters call `fetch` directly, so an unreachable upstream surfaced as
  // HTTP 500 "An internal error occurred" on the admin "Test connection"
  // buttons — indistinguishable from a bug in WMPC and alarming on an error
  // budget. Classify it as an upstream problem (502) with an actionable
  // message; the redacted cause is still logged.
  const upstreamMapping = mapUpstreamError(err);
  if (upstreamMapping) {
    return res.status(upstreamMapping.statusCode).json({
      success: false,
      error: { code: upstreamMapping.code, message: upstreamMapping.message },
    });
  }

  // Known application errors
  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';
  // An error deliberately raised with its own status and code (createError)
  // carries a client-safe, curated message — "Flutterwave is not configured",
  // "gift-card trading is not enabled for this environment". Masking those
  // behind "An internal error occurred" made dashboards report phantom
  // crashes for ordinary configuration states. Only errors that were NOT
  // deliberately shaped (driver failures, programming errors — no explicit
  // status/code pair) take the redacted path below.
  const isKnownApplicationError =
    typeof err.statusCode === 'number' &&
    typeof err.code === 'string' &&
    err.code !== 'INTERNAL_ERROR';
  // Never disclose database/driver/filesystem details, even on staging or
  // during local development. Those responses are often copied into client
  // logs and support tickets, while the redacted cause remains server-side.
  const message =
    statusCode >= 500 && !isKnownApplicationError ? 'An internal error occurred' : err.message;

  // Log internal errors. A deliberate 5xx (feature gate, unconfigured
  // provider, upstream timeout) is an expected state, not a WMPC bug — like
  // the classified upstream failures above it must not page the error budget.
  // Deliberate 500s still log: they name a real misconfiguration.
  if (statusCode >= 500 && !(isKnownApplicationError && statusCode !== 500)) {
    // Every unhandled 500 lands here. The raw error frequently carries the
  // request payload that caused it — addresses, emails, card metadata — so
  // this one line could publish more personal data than all the others
  // combined.
  console.error(`[${new Date().toISOString()}] Internal Error:`, redactError(err));
  }

  const response: Record<string, unknown> = {
    success: false,
    error: {
      code,
      message,
    },
  };
  if (err.details && statusCode < 500) {
    (response.error as Record<string, unknown>).details = err.details;
  }

  return res.status(statusCode).json(response);
}

// Helper to create typed errors
export function createError(
  statusCode: number,
  code: string,
  message: string,
  details?: unknown
): AppError {
  const error: AppError = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  error.details = details;
  return error;
}

/**
 * Map an unhandled Prisma request error to an HTTP status instead of letting it
 * fall through as a 500. Only the unambiguous, client-facing cases are mapped;
 * anything else keeps the redacted 500 path (and the server-side log).
 *
 *   P2025 record not found            → 404 NOT_FOUND
 *   P2002 unique constraint violated  → 409 CONFLICT
 *   P2003 foreign key constraint      → 409 CONFLICT
 *   P2023 inconsistent column data    → 400 INVALID_REQUEST
 */
export function mapPrismaError(
  err: unknown
): { statusCode: number; code: string; message: string } | null {
  const candidate = err as { name?: string; code?: string; clientVersion?: string } | null;
  if (!candidate || typeof candidate !== 'object') return null;
  const isPrismaError =
    candidate.name === 'PrismaClientKnownRequestError' ||
    (typeof candidate.code === 'string' &&
      /^P\d{4}$/.test(candidate.code) &&
      typeof candidate.clientVersion === 'string');
  if (!isPrismaError) return null;

  switch (candidate.code) {
    case 'P2025':
      return { statusCode: 404, code: 'NOT_FOUND', message: 'The requested resource was not found' };
    case 'P2002':
      return { statusCode: 409, code: 'CONFLICT', message: 'That record already exists' };
    case 'P2003':
      return { statusCode: 409, code: 'CONFLICT', message: 'The record is still referenced by other data' };
    case 'P2023':
      return { statusCode: 400, code: 'INVALID_REQUEST', message: 'Invalid request data' };
    default:
      return null;
  }
}

/**
 * Network-level failures from an outbound provider/gateway request.
 *
 * Node's `fetch` rejects with `TypeError: fetch failed` and parks the real
 * reason on `cause.code`; `AbortSignal.timeout` rejects with an AbortError.
 * Only those shapes are mapped — a programming error still becomes a 500.
 */
export function mapUpstreamError(
  err: unknown
): { statusCode: number; code: string; message: string } | null {
  const candidate = err as
    | { name?: string; message?: string; code?: string; cause?: { code?: string; name?: string } }
    | null;
  if (!candidate || typeof candidate !== 'object') return null;

  const causeCode = candidate.cause?.code;
  const networkCodes = new Set([
    'ENOTFOUND',
    'EAI_AGAIN',
    'ECONNREFUSED',
    'ECONNRESET',
    'ETIMEDOUT',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'CERT_HAS_EXPIRED',
    'DEPTH_ZERO_SELF_SIGNED_CERT',
    'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  ]);
  const isFetchFailure =
    candidate.name === 'TypeError' &&
    typeof candidate.message === 'string' &&
    /fetch failed|terminated|socket hang up/i.test(candidate.message);
  const isTimeout =
    candidate.name === 'TimeoutError' ||
    candidate.name === 'AbortError' ||
    causeCode === 'UND_ERR_CONNECT_TIMEOUT' ||
    causeCode === 'ETIMEDOUT';

  if (isTimeout) {
    return {
      statusCode: 502,
      code: 'UPSTREAM_TIMEOUT',
      message: 'The external provider did not respond in time. Try again, then check the provider status.',
    };
  }
  if (isFetchFailure || (typeof causeCode === 'string' && networkCodes.has(causeCode))) {
    return {
      statusCode: 502,
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'The external provider could not be reached. Check the saved credentials and provider status.',
    };
  }
  return null;
}
