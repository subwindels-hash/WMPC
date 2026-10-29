import { createError } from '../../middleware/errorHandler.js';

/**
 * Temporary launch brake: none of the legacy service paths has been certified
 * per provider, product, and environment. Test mode is reserved for isolated
 * automated tests with no customer funds or production credentials. This is
 * deliberately not an admin toggle or an approval mechanism.
 */
export function legacyServiceTestMode(): boolean {
  return process.env.NODE_ENV === 'test';
}

export function requireLegacyServiceTestMode(): void {
  if (!legacyServiceTestMode()) {
    throw createError(503, 'SERVICE_NOT_LAUNCHED', 'This service is unavailable pending provider verification. Contact support about existing orders.');
  }
}
