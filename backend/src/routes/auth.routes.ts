import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authRateLimiter, passwordResetRateLimiter } from '../middleware/rateLimit.middleware.js';
import * as authProviderController from '../controllers/authProvider.controller.js';
import { requireBotProtection } from '../services/authProviders/botProtection.service.js';

const router = Router();

// Public routes
//
// Bot protection is enforced server-side on the forms an administrator has
// protected. The middleware is a no-op when no provider is enabled for that
// form, so default-disabled installs behave exactly as before.
router.post('/register', authRateLimiter, requireBotProtection('register'), authController.register);
router.post('/login', authRateLimiter, requireBotProtection('login'), authController.login);
router.post('/2fa/verify', authRateLimiter, authController.loginWithTwoFactor);
router.post('/refresh-token', authController.refreshToken);
router.post('/forgot-password', passwordResetRateLimiter, requireBotProtection('password_reset'), authController.requestPasswordReset);
router.post('/reset-password', passwordResetRateLimiter, authController.resetPassword);
// Email verification (2026-12-11). Redeem is anonymous (the link is the
// credential) and shares the token-flow rate limiter; resend requires a session
// so a link can only be re-issued to the caller's own address.
router.post('/verify-email', passwordResetRateLimiter, authController.verifyEmail);
router.post('/verify-email/resend', authenticate, authRateLimiter, authController.resendVerification);
router.post('/verify-email/change-email', authenticate, authRateLimiter, authController.changeVerificationEmail);

// Configurable social login (Google / Apple). Both are off by default; the
// start endpoint redirects to the login page with a safe error code when a
// provider is disabled or misconfigured.
router.get('/providers', authProviderController.publicProviderConfig);
router.get('/oauth/:provider/start', authRateLimiter, authProviderController.startOauth);
router.get('/oauth/:provider/callback', authProviderController.oauthCallback);
router.post('/oauth/:provider/callback', authProviderController.oauthCallback);
router.post('/oauth/exchange', authRateLimiter, authProviderController.exchangeOauthCode);
router.post('/oauth/:provider/link/start', authenticate, authProviderController.startOauthLink);

// Protected routes
router.post('/logout', authenticate, authController.logout);

export { router as authRoutes };
