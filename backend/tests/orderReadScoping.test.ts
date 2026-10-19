import { describe, it, expect } from 'vitest';
import {
  buildOrderListWhere,
  canReadOrder,
  isOrderPlatformViewer,
} from '../src/services/order.service.js';

// Regression: roles other than CUSTOMER/VENDOR/ADMIN/SUPER_ADMIN used to fall
// through the order read checks — a DELIVERY account could list every order
// in its tenant and read any single order (with contact details) by id.
describe('order list scoping', () => {
  it('scopes customers and vendors to their own orders', () => {
    expect(buildOrderListWhere('CUSTOMER', 7)).toEqual({ customer_id: 7 });
    expect(buildOrderListWhere('VENDOR', 9)).toEqual({ vendor_id: 9 });
  });

  it('gives platform staff (incl. read-only CONTROL_ADMIN) the full list', () => {
    for (const role of ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN']) {
      expect(isOrderPlatformViewer(role)).toBe(true);
      expect(buildOrderListWhere(role, 1)).toEqual({});
    }
  });

  it('matches no orders for DELIVERY or unknown roles', () => {
    expect(buildOrderListWhere('DELIVERY', 5)).toEqual({ id: -1 });
    expect(buildOrderListWhere('WHATEVER', 5)).toEqual({ id: -1 });
    expect(isOrderPlatformViewer('DELIVERY')).toBe(false);
  });
});

describe('single-order read authorization', () => {
  const base = { userId: 42, customerId: 42, vendorId: 7, isAssignedDriver: false };

  it('allows owners and platform staff', () => {
    expect(canReadOrder({ ...base, userRole: 'CUSTOMER' })).toBe(true);
    expect(canReadOrder({ ...base, userRole: 'VENDOR', userId: 7 })).toBe(true);
    expect(canReadOrder({ ...base, userRole: 'ADMIN', userId: 1 })).toBe(true);
    expect(canReadOrder({ ...base, userRole: 'CONTROL_ADMIN', userId: 1 })).toBe(true);
  });

  it('denies other customers/vendors', () => {
    expect(canReadOrder({ ...base, userRole: 'CUSTOMER', userId: 99 })).toBe(false);
    expect(canReadOrder({ ...base, userRole: 'VENDOR', userId: 99 })).toBe(false);
  });

  it('allows a delivery user only while assigned to the shipment', () => {
    expect(canReadOrder({ ...base, userRole: 'DELIVERY', userId: 3, isAssignedDriver: true })).toBe(true);
    expect(canReadOrder({ ...base, userRole: 'DELIVERY', userId: 3, isAssignedDriver: false })).toBe(false);
  });

  it('denies unknown roles outright', () => {
    expect(canReadOrder({ ...base, userRole: 'GUEST' })).toBe(false);
  });
});
