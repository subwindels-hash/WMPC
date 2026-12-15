import { z } from 'zod';
import { licensePattern } from '../config/licenseProfile.js';
import { withFreshTenantContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { licenseLookupDigest, licenseState } from './licenseActivation.service.js';

const platformContext = {
  tenantId: null,
  userId: null,
  platformRole: 'SUPER_ADMIN' as const,
  tenantRole: null,
  serviceIdentity: 'licensing.publicVerification.lookup',
  requestId: undefined,
};
const publicResult = (status: 'NOT_VERIFIED' | 'ACTIVE' | 'PENDING_ACTIVATION' | 'INACTIVE' | 'EXPIRED' | 'SUSPENDED' | 'REVOKED', productName?: string) => ({
  verified: status === 'ACTIVE' || status === 'PENDING_ACTIVATION' || status === 'INACTIVE',
  status,
  ...(productName ? { productName } : {}),
  checkedAt: new Date().toISOString(),
});

/**
 * Publicly verify a managed license without disclosing its owner, full key,
 * activation targets, history, or contractual documents. The key is used only
 * to derive the keyed lookup digest and is never persisted or logged here.
 */
export async function verifyPublicLicense(input: unknown) {
  const parsed = z.object({ key: z.string().trim().toUpperCase().regex(licensePattern) }).strict().safeParse(input);
  if (!parsed.success) return publicResult('NOT_VERIFIED');
  const key = parsed.data.key;
  const lookup = licenseLookupDigest(key);
  const candidate = await withFreshTenantContext(platformContext, (tx) => tx.licenseKey.findUnique({
    where: { key_digest: lookup },
    select: {
      id: true,
      tenant_id: true,
      digital_product: { select: { product_id: true, product: { select: { name: true, status: true, tenant_id: true } } } },
    },
  }));
  if (!candidate?.tenant_id || candidate.digital_product.product.tenant_id !== candidate.tenant_id) return publicResult('NOT_VERIFIED');

  try {
    const tenantContext = {
      tenantId: candidate.tenant_id,
      userId: null,
      platformRole: null,
      tenantRole: null,
      serviceIdentity: 'licensing.publicVerification.state',
      requestId: undefined,
    };
    const state = await withFreshTenantContext(
      tenantContext,
      (tx) => licenseState(tx, { tenant: candidate.tenant_id!, actor: 0, scope: 'ADMIN' }, {
        unit: candidate.id,
        productId: candidate.digital_product.product_id,
      }),
    );
    const status = state.decision.status as 'ACTIVE' | 'PENDING_ACTIVATION' | 'INACTIVE' | 'EXPIRED' | 'SUSPENDED' | 'REVOKED';
    const productName = candidate.digital_product.product.status === 'ACTIVE' ? candidate.digital_product.product.name : undefined;
    if (!state.validPayment) return publicResult('SUSPENDED', productName);
    return publicResult(status, productName);
  } catch (error) {
    const statusCode = (error as { statusCode?: number }).statusCode;
    if (statusCode === 404) return publicResult('NOT_VERIFIED');
    throw createError(503, 'VERIFICATION_UNAVAILABLE', 'License verification is temporarily unavailable');
  }
}
