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
