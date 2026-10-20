/**
 * WMPC WINDELS Integration Gateway — standardized error contract.
 *
 * Maps WMPC failures to the WINDELS error vocabulary so the Stage 1 connector
 * can turn them into safe AI responses. Every error carries a code, message,
 * status and (optionally) details — never raw DB structures or secrets.
 */
import { createError } from '../../middleware/errorHandler.js';
import { WINDELS_ERROR_CODES } from './windels.constants.js';

/** Map an arbitrary caught error to a standardized WINDELS error. */
export function toWindelsError(err: unknown): { statusCode: number; code: string; message: string; details?: unknown } {
  const e = err as { statusCode?: number; code?: string; message?: string };
  const statusCode = e?.statusCode ?? 500;
  const originalCode = e?.code ?? '';
  const message = e?.message ?? 'An internal error occurred';

  // This gateway has its own error middleware and does not pass through the
  // global Express handler. Redact by status before translating known codes so
  // a mismatched code can never turn an internal 5xx into a detailed 4xx.
  if (statusCode >= 500) {
    return { statusCode, code: WINDELS_ERROR_CODES.WMPC_INTERNAL_ERROR, message: 'WMPC internal error' };
  }

  // Translate known WMPC errors to the WINDELS contract.
  switch (originalCode) {
    case 'UNAUTHORIZED':
    case 'INVALID_TOKEN':
    case 'TOKEN_EXPIRED':
      return { statusCode: 401, code: WINDELS_ERROR_CODES.UNAUTHORIZED, message };
    case 'FORBIDDEN':
    case 'ACCOUNT_INACTIVE':
    case 'WHATSAPP_VERIFICATION_REQUIRED':
      return { statusCode: 403, code: WINDELS_ERROR_CODES.FORBIDDEN, message };
    case 'NOT_FOUND':
    case 'ORDER_NOT_FOUND':
    case 'PRODUCT_NOT_FOUND':
      return { statusCode: 404, code: originalCode === 'ORDER_NOT_FOUND' ? WINDELS_ERROR_CODES.ORDER_NOT_FOUND : WINDELS_ERROR_CODES.RESOURCE_NOT_FOUND, message };
    case 'OUT_OF_STOCK':
      return { statusCode: 409, code: WINDELS_ERROR_CODES.OUT_OF_STOCK, message };
    case 'EMPTY_CART':
    case 'INVALID_CART':
      return { statusCode: 400, code: WINDELS_ERROR_CODES.INVALID_CART, message };
    case 'NO_BALANCE':
    case 'INSUFFICIENT_BALANCE':
      return { statusCode: 400, code: WINDELS_ERROR_CODES.GIFT_CARD_INSUFFICIENT_BALANCE, message };
    case 'GIFT_CARD_INVALID':
      return { statusCode: 400, code: WINDELS_ERROR_CODES.GIFT_CARD_INVALID, message };
    case 'INVALID_STATUS_TRANSITION':
      return { statusCode: 409, code: WINDELS_ERROR_CODES.INVALID_REQUEST, message };
    case 'REFUND_EXISTS':
      return { statusCode: 409, code: WINDELS_ERROR_CODES.IDEMPOTENCY_CONFLICT, message };
    case 'PAYMENT_FAILED':
      return { statusCode: 402, code: WINDELS_ERROR_CODES.PAYMENT_FAILED, message };
    case 'PAYMENT_PENDING':
      return { statusCode: 202, code: WINDELS_ERROR_CODES.PAYMENT_PENDING, message };
    case 'DUPLICATE_WEBHOOK':
    case 'IDEMPOTENCY_CONFLICT':
      return { statusCode: 409, code: WINDELS_ERROR_CODES.IDEMPOTENCY_CONFLICT, message };
    default:
      if (statusCode === 429) return { statusCode: 429, code: WINDELS_ERROR_CODES.RATE_LIMITED, message };
      return { statusCode, code: originalCode || WINDELS_ERROR_CODES.INVALID_REQUEST, message };
  }
}

/** Throw a standardized WINDELS error for a known failure. */
export function windelsError(statusCode: number, code: string, message: string, details?: unknown): never {
  throw createError(statusCode, code, message, details);
}

/** Throw an idempotency conflict. */
export function windelsIdempotencyConflict(message: string): never {
  throw createError(409, WINDELS_ERROR_CODES.IDEMPOTENCY_CONFLICT, message);
}
