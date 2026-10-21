import type { NextFunction, Request, Response } from 'express';

/**
 * API responses must not be reused from a browser's HTTP cache by default.
 *
 * Express answers conditional GETs with 304 and, without an explicit policy,
 * browsers are free to reuse a stored 200 heuristically. A dashboard list can
 * therefore lag behind a write that has already committed, and a stale 304
 * hides fields added by a later deploy.
 *
 * Handlers that deliberately allow caching (the public gift-card catalogue
 * answers `private, max-age=300`) set the header afterwards, and static files
 * and uploads live outside /api, so they keep their long-lived caching.
 *
 * Scoped to /api only: uploaded files keep their long-lived immutable caching.
 */
export function noStoreApiResponses(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}
