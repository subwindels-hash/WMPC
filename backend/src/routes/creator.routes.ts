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
router.post('/licenses/verify', creatorController.verifyLicense);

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
