import { verifyOwnedLicense } from './licensing.routes.js';
import { Router } from 'express';
import multer from 'multer';
import * as creatorController from '../controllers/creator.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();
const privateDigitalUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 16 * 1024 * 1024, files: 1 } });
router.use(authenticate);

// Vendor digital product management
router.post('/digital/private', privateDigitalUpload.single('file'), creatorController.createPrivateDigital);
router.post('/digital', creatorController.createDigital);
router.post('/digital/:productId/private-artifact', privateDigitalUpload.single('file'), creatorController.uploadDigitalArtifact);
router.get('/digital', creatorController.listMyDigital);
router.post('/digital/mint-licenses', creatorController.mintLicenses);

// Customer library + download + license verify
router.get('/library', creatorController.myLibrary);
router.post('/library/:digitalProductId/download', creatorController.download);
router.get('/library/:digitalProductId/content', creatorController.downloadPrivateContent);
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
