import { verifyOwnedLicense } from './licensing.routes.js';
import { Router } from 'express';
import * as creatorController from '../controllers/creator.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();
router.use(authenticate);

// Vendor digital product management
router.post('/digital', creatorController.createDigital);
router.get('/digital', creatorController.listMyDigital);
router.post('/digital/mint-licenses', creatorController.mintLicenses);

// Customer library + download + license verify
router.get('/library', creatorController.myLibrary);
router.post('/library/:digitalProductId/download', creatorController.download);
const dispatchManaged: import('express').RequestHandler = (req,res,next) => {
  if (typeof req.body?.key === 'string' && /^WIND-/i.test(req.body.key.trim())) return verifyOwnedLicense(req,res,next);
  next();
};
router.post('/licenses/verify', dispatchManaged, creatorController.verifyLicense);

// Course progress
router.post('/progress', creatorController.upsertProgress);
router.get('/progress/:digitalProductId', creatorController.getProgress);

// Onboarding
router.get('/onboarding', creatorController.getOnboarding);
router.post('/onboarding/complete', creatorController.completeStep);
router.put('/onboarding/payment', creatorController.saveOnboardingPayment);

// Analytics + leaderboard
router.get('/stats', creatorController.myCreatorStats);
router.get('/leaderboard', creatorController.leaderboard);

export { router as creatorRoutes };
