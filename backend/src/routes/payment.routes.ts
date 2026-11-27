import express, { Router } from 'express';
import * as paymentController from '../controllers/payment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { captureRawBody } from '../middleware/rawBody.middleware.js';

const router = Router();

// Public: gateway availability
router.get('/gateways', paymentController.listConfiguredGateways);

// Webhooks (gateway → us; signature verified inside the service)
// express.raw keeps the exact byte payload for HMAC/signature checks.
router.post(
  '/webhook/:gateway',
  express.raw({ type: '*/*', limit: '2mb' }),
  captureRawBody,
  paymentController.webhook
);
// Blockonomics' raw-payment callback is an HTTP GET with query parameters.
router.get('/webhook/:gateway', paymentController.webhook);

// Customer
router.post('/initialize', authenticate, paymentController.initializePayment);
router.get('/verify', authenticate, paymentController.verifyPayment);
router.get('/transactions', authenticate, paymentController.myTransactions);

export { router as paymentRoutes };
