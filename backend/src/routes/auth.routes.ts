import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authRateLimiter, passwordResetRateLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

// Public routes
router.post('/register', authRateLimiter, authController.register);
router.post('/login', authRateLimiter, authController.login);
router.post('/2fa/verify', authRateLimiter, authController.loginWithTwoFactor);
router.post('/refresh-token', authController.refreshToken);
router.post('/forgot-password', passwordResetRateLimiter, authController.requestPasswordReset);
router.post('/reset-password', passwordResetRateLimiter, authController.resetPassword);

// Protected routes
router.post('/logout', authenticate, authController.logout);

export { router as authRoutes };
