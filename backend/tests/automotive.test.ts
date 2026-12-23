import { describe, expect, it } from 'vitest';
import { commissionFor, depositFor, ORDER_RULES } from '../src/services/automotive/orders.service.js';
import { buildWhere, maskVin } from '../src/services/automotive/listings.service.js';
import { searchSchema, sellerSchema, vehicleSchema } from '../src/services/automotive/validation.js';

const valid = {
  make: 'Toyota', model: 'Camry', year: 2019, price: 14_500_000, condition: 'FOREIGN_USED', body_type: 'SEDAN',
  transmission: 'AUTOMATIC', fuel_type: 'PETROL', mileage_km: 40_000, color: 'Silver', country: 'ng', city: 'Lagos',
  description: 'A clean, well maintained saloon car.', images: [{ url: '/uploads/abc.jpg', kind: 'EXTERIOR' }],
};

describe('automotive money rules', () => {
  it('computes deposit and commission to the kobo', () => {
    expect(depositFor(14_500_000, 1000)).toBe(1_450_000);
    expect(depositFor(100, 10_000)).toBe(100);
    expect(commissionFor(85_000_000, 250)).toBe(2_125_000);
    expect(commissionFor(99.99, 250)).toBe(2.5);
  });

  it('never lets a buyer or seller release funds', () => {
    expect(Object.keys(ORDER_RULES)).not.toContain('release');
    expect(ORDER_RULES.confirm).toEqual({ from: ['HANDOVER'], by: ['buyer'] });
    expect(ORDER_RULES.cancel.from).not.toContain('HANDOVER');
  });
});

describe('automotive privacy and input rules', () => {
  it('masks all but the last four VIN characters', () => {
    expect(maskVin('JTDBE32K720123456')).toBe('•••••••••••••3456');
    expect(maskVin(null)).toBeNull();
  });

  it('accepts a valid listing and normalises the country', () => {
    expect(vehicleSchema.parse(valid).country).toBe('NG');
  });

  it('rejects external images, unknown fields and self-approval', () => {
    expect(vehicleSchema.safeParse({ ...valid, images: [{ url: 'https://evil.example/x.jpg', kind: 'EXTERIOR' }] }).success).toBe(false);
    expect(vehicleSchema.safeParse({ ...valid, status: 'APPROVED' }).success).toBe(false);
    expect(vehicleSchema.safeParse({ ...valid, featured: true }).success).toBe(false);
    expect(vehicleSchema.safeParse({ ...valid, price: -1 }).success).toBe(false);
  });

  it('requires a registration number for dealerships', () => {
    const base = { display_name: 'Dealer', phone: '+2348000000000', country: 'NG', city: 'Lagos' };
    expect(sellerSchema.safeParse({ ...base, seller_type: 'DEALERSHIP' }).success).toBe(false);
    expect(sellerSchema.safeParse({ ...base, seller_type: 'INDIVIDUAL' }).success).toBe(true);
  });
});

describe('automotive search', () => {
  it('only ever exposes approved listings', () => {
    expect(buildWhere(searchSchema.parse({})).status).toBe('APPROVED');
    expect(buildWhere(searchSchema.parse({ status: 'DRAFT' })).status).toBe('APPROVED');
  });

  it('compares prices within a single currency', () => {
    expect(buildWhere(searchSchema.parse({ sort: 'price_asc' })).currency).toBe('NGN');
    expect(buildWhere(searchSchema.parse({ minPrice: '5', currency: 'USD' })).currency).toBe('USD');
    expect(buildWhere(searchSchema.parse({})).currency).toBeUndefined();
  });
});
