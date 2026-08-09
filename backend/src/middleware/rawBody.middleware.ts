import { Request, Response, NextFunction } from 'express';

// ---- Raw body capture for webhook signature verification ----
// Use with express.raw() on webhook routes; stores the exact bytes so
// HMAC/signature checks can run against the unmodified payload.

export function captureRawBody(req: Request, _res: Response, next: NextFunction) {
  // Session 32: global express.json verify already stashed exact bytes — nothing to do.
  if (req.rawBody !== undefined) return next();
  const chunks: Buffer[] = [];
  req.on('data', (chunk: Buffer) => chunks.push(chunk));
  req.on('end', () => {
    req.rawBody = Buffer.concat(chunks).toString('utf8');
    next();
  });
  req.on('error', next);
}
