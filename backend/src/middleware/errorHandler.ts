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

  // Known application errors
  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';
  // Never disclose database/driver/filesystem details, even on staging or
  // during local development. Those responses are often copied into client
  // logs and support tickets, while the redacted cause remains server-side.
  const message = statusCode >= 500 ? 'An internal error occurred' : err.message;

  // Log internal errors
  if (statusCode >= 500) {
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
