// ============================================================
// WMPC Delivery Service — provider webhook endpoint controller
//
// Deliberately unauthenticated (providers cannot hold WMPC JWTs) and
// deliberately signature-verified. The RAW body captured by the global JSON
// parser is what gets verified — a re-serialised object would break HMACs.
//
// Responses:
//   200 PROCESSED / DUPLICATE / IGNORED → the provider stops retrying
//   401 invalid signature               → provider sees a hard failure
//   404 unknown provider                → misconfiguration, not a retry loop
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { handleProviderWebhook } from '../services/delivery/webhook.service.js';

export async function receiveWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const rawBody =
      (req as Request & { rawBody?: string }).rawBody ??
      (typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));
    const result = await handleProviderWebhook({
      providerCode: String(req.params.providerCode),
      rawBody,
      headers: req.headers as Record<string, unknown>,
    });
    res.status(200).json({ received: true, ...result });
  } catch (error) {
    next(error);
  }
}
