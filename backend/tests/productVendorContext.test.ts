import { describe, expect, it } from 'vitest';
import { productVendorContext } from '../src/services/product.service.js';

describe('product vendor tenant context', () => {
  it('uses the persisted tenant without granting platform privileges', () => {
    expect(productVendorContext(73, 401)).toMatchObject({
      tenantId: 73,
      userId: 401,
      platformRole: null,
      tenantRole: null,
      serviceIdentity: 'product.vendor',
    });
  });

  it.each([null, 0, -1])('fails closed for a missing/invalid tenant (%s)', (tenantId) => {
    let caught: unknown;
    try {
      productVendorContext(tenantId, 401);
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({ code: 'VENDOR_TENANT_REQUIRED', statusCode: 403 });
  });

  it.each([0, -1])('rejects an invalid vendor identity (%s)', (vendorId) => {
    let caught: unknown;
    try {
      productVendorContext(73, vendorId);
    } catch (error) {
      caught = error;
    }
    expect(caught).toMatchObject({ code: 'NOT_VENDOR', statusCode: 403 });
  });
});
