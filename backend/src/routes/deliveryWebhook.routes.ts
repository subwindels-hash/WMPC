import { Router } from 'express';
import * as deliveryWebhookController from '../controllers/deliveryWebhook.controller.js';
import { rateLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

// Public provider callback endpoint. Authentication is the HMAC signature
// verified inside the service — the handler never trusts the caller.
router.post('/:providerCode', rateLimiter, deliveryWebhookController.receiveWebhook);

export { router as deliveryWebhookRoutes };
