import { afterEach, describe, expect, it, vi } from 'vitest';
import { globalErrorHandler, type AppError } from '../src/middleware/errorHandler.js';

function invoke(error: AppError) {
  const response: { statusCode?: number; body?: unknown } = {};
  const res = {
    status(code: number) { response.statusCode = code; return this; },
    json(body: unknown) { response.body = body; return body; },
  };
  globalErrorHandler(error, {} as never, res as never, (() => undefined) as never);
  return response;
}

afterEach(() => vi.restoreAllMocks());

describe('global error handler disclosure policy', () => {
  it.each([
    { environment: 'development', statusCode: 500 },
    { environment: 'development', statusCode: undefined },
    { environment: 'staging', statusCode: 502 },
    { environment: 'test', statusCode: 503 },
    { environment: 'production', statusCode: 500 },
  ])('redacts 5xx response details in $environment', ({ environment, statusCode }) => {
    const previousEnvironment = process.env.NODE_ENV;
    process.env.NODE_ENV = environment;
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new Error('relation users_private_email does not exist') as AppError;
    if (statusCode !== undefined) error.statusCode = statusCode;
    error.code = 'INTERNAL_ERROR';
    error.details = { query: 'SELECT email FROM users' };

    try {
      const response = invoke(error);
      expect(response.statusCode).toBe(statusCode ?? 500);
      expect(response.body).toEqual({
        success: false,
        error: { code: 'INTERNAL_ERROR', message: 'An internal error occurred' },
      });
      expect(log).toHaveBeenCalledOnce();
    } finally {
      if (previousEnvironment === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousEnvironment;
    }
  });

  it('preserves actionable safe client errors and their validation details', () => {
    const error = new Error('Only vendors can manage this setting') as AppError;
    error.statusCode = 403;
    error.code = 'FORBIDDEN';
    error.details = { requiredRole: 'VENDOR' };

    expect(invoke(error)).toEqual({
      statusCode: 403,
      body: {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only vendors can manage this setting', details: { requiredRole: 'VENDOR' } },
      },
    });
  });
});

describe('Prisma request errors are classified, never reported as 500', () => {
  class PrismaLikeError extends Error {
    clientVersion = '6.19.3';
    constructor(readonly code: string, message = 'prisma failure') {
      super(message);
      this.name = 'PrismaClientKnownRequestError';
    }
  }

  it.each([
    ['P2025', 404, 'NOT_FOUND'],
    ['P2002', 409, 'CONFLICT'],
    ['P2003', 409, 'CONFLICT'],
    ['P2023', 400, 'INVALID_REQUEST'],
  ])('%s maps to %i %s', (code, statusCode, expectedCode) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = invoke(new PrismaLikeError(code) as unknown as AppError);
    expect(response.statusCode).toBe(statusCode);
    expect((response.body as { error: { code: string } }).error.code).toBe(expectedCode);
    // A client-side race must not burn the 5xx error budget or log as internal.
    expect(log).not.toHaveBeenCalled();
  });

  it('leaves every other Prisma failure on the redacted 500 path', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = invoke(new PrismaLikeError('P1001', 'database is unreachable') as unknown as AppError);
    expect(response.statusCode).toBe(500);
    expect((response.body as { error: { message: string } }).error.message).toBe('An internal error occurred');
    expect(log).toHaveBeenCalled();
  });

  it('still classifies plain application errors by their own status', () => {
    const error = new Error('Refund not found') as AppError;
    error.statusCode = 404;
    error.code = 'REFUND_NOT_FOUND';
    const response = invoke(error);
    expect(response.statusCode).toBe(404);
    expect((response.body as { error: { code: string } }).error.code).toBe('REFUND_NOT_FOUND');
  });

  it('keeps the curated message of a deliberate 5xx application error', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new Error('Gift-card trading is not enabled for this environment') as AppError;
    error.statusCode = 503;
    error.code = 'GIFT_CARD_TRADING_DISABLED';
    const response = invoke(error);
    expect(response.statusCode).toBe(503);
    const body = response.body as { error: { code: string; message: string } };
    expect(body.error.code).toBe('GIFT_CARD_TRADING_DISABLED');
    expect(body.error.message).toBe('Gift-card trading is not enabled for this environment');
    // An expected release-gate state must not page as an internal error.
    expect(log).not.toHaveBeenCalled();
  });

  it('still masks a 5xx that carries only a generic INTERNAL_ERROR code', () => {
    const error = new Error('connection string password=secret') as AppError;
    error.statusCode = 500;
    error.code = 'INTERNAL_ERROR';
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = invoke(error);
    expect((response.body as { error: { message: string } }).error.message).toBe('An internal error occurred');
  });
});

describe('outbound provider failures are classified as upstream errors', () => {
  function fetchFailure(causeCode: string) {
    const error = new TypeError('fetch failed') as TypeError & { cause?: { code?: string } };
    error.cause = { code: causeCode };
    return error as unknown as AppError;
  }

  it.each(['ENOTFOUND', 'ECONNREFUSED', 'EAI_AGAIN'])(
    'maps %s to 502 UPSTREAM_UNAVAILABLE',
    (code) => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const response = invoke(fetchFailure(code));
      expect(response.statusCode).toBe(502);
      expect((response.body as { error: { code: string } }).error.code).toBe('UPSTREAM_UNAVAILABLE');
      // A provider outage is not a WMPC bug: it must not page as an internal error.
      expect(log).not.toHaveBeenCalled();
    },
  );

  it.each(['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT'])('maps socket timeout %s to UPSTREAM_TIMEOUT', (code) => {
    const response = invoke(fetchFailure(code));
    expect(response.statusCode).toBe(502);
    expect((response.body as { error: { code: string } }).error.code).toBe('UPSTREAM_TIMEOUT');
  });

  it('maps an aborted/timed-out provider request to 502 UPSTREAM_TIMEOUT', () => {
    const abort = new Error('The operation was aborted') as AppError;
    abort.name = 'AbortError';
    const response = invoke(abort);
    expect(response.statusCode).toBe(502);
    expect((response.body as { error: { code: string } }).error.code).toBe('UPSTREAM_TIMEOUT');
  });

  it('leaves an unrelated TypeError on the redacted 500 path', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = invoke(new TypeError("Cannot read properties of undefined (reading 'id')") as AppError);
    expect(response.statusCode).toBe(500);
    expect((response.body as { error: { message: string } }).error.message).toBe('An internal error occurred');
    expect(log).toHaveBeenCalled();
  });
});
