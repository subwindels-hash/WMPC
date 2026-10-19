import { describe, it, expect } from 'vitest';
import {
  ANIMAL_CATEGORIES,
  ageToMonths,
  evaluateAnimalPolicy,
  normalizeAnimalCategory,
  animalVendorContext,
} from '../src/services/animalMarketplace.service.js';

describe('Animal & Livestock commerce policy', () => {
  it('normalizes configurable category names', () => {
    expect(normalizeAnimalCategory('Fish/Aquaculture')).toBe('FISH_AQUACULTURE');
    expect(normalizeAnimalCategory('goats')).toBe('GOATS');
    expect(ANIMAL_CATEGORIES).toContain('CATTLE');
  });

  it('scopes vendor animal writes to the recorded tenant and fails closed without one', () => {
    expect(animalVendorContext(42, 9)).toMatchObject({ tenantId: 42, userId: 9, platformRole: null, serviceIdentity: 'animalMarketplace.vendor' });
    expect(() => animalVendorContext(null, 9)).toThrowError('Vendor account is not associated with a tenant');
  });

  it('converts age units to months', () => {
    expect(ageToMonths(2, 'YEARS')).toBe(24);
    expect(ageToMonths(6, 'WEEKS')).toBeCloseTo(1.38, 2);
    expect(ageToMonths(null, 'MONTHS')).toBeNull();
  });

  it('blocks prohibited categories and unverified sellers', () => {
    const decision = evaluateAnimalPolicy({
      category: 'CATTLE',
      sellerStatus: 'PENDING',
      policy: {
        require_seller_verification: true,
        prohibited_categories: ['CATTLE'],
        require_approval: true,
        allowed_categories: [],
        restricted_categories: [],
      },
    });
    expect(decision.allowed).toBe(false);
    expect(decision.status).toBe('DRAFT');
    expect(decision.reasons).toEqual(expect.arrayContaining(['CATEGORY_PROHIBITED', 'SELLER_NOT_ANIMAL_APPROVED']));
  });

  it('routes restricted categories to mandatory pending review', () => {
    const decision = evaluateAnimalPolicy({
      category: 'GOATS',
      sellerStatus: 'APPROVED',
      quantity: 2,
      documentsProvided: ['VETERINARY_CERTIFICATE'],
      policy: {
        require_approval: true,
        require_documentation: true,
        restricted_categories: ['GOATS'],
        allowed_categories: [],
        prohibited_categories: [],
        fulfillment_methods: ['CUSTOMER_PICKUP'],
      },
    });
    expect(decision.allowed).toBe(true);
    expect(decision.status).toBe('PENDING_REVIEW');
    expect(decision.warnings).toContain('DOCUMENTS_VENDOR_PROVIDED_UNTIL_ADMIN_VERIFIED');
  });

  it('enforces geo and delivery restrictions', () => {
    const decision = evaluateAnimalPolicy({
      category: 'POULTRY',
      sellerStatus: 'APPROVED',
      destinationCountry: 'NG',
      destinationState: 'LAGOS',
      fulfillmentMethod: 'SPECIALIZED_DELIVERY',
      policy: {
        allowed_countries: ['GH'],
        delivery_enabled_regions: ['GH'],
        pickup_only_regions: ['NG'],
        require_approval: false,
        allowed_categories: [],
        restricted_categories: [],
        prohibited_categories: [],
      },
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toEqual(expect.arrayContaining(['COUNTRY_NOT_ALLOWED', 'DELIVERY_NOT_ENABLED_IN_REGION']));
  });

  it('publishes approved sellers when approval is disabled and category is allowed', () => {
    const decision = evaluateAnimalPolicy({
      category: 'RABBITS',
      sellerStatus: 'APPROVED',
      quantity: 1,
      policy: {
        require_approval: false,
        allowed_categories: ['RABBITS'],
        restricted_categories: [],
        prohibited_categories: [],
      },
    });
    expect(decision).toMatchObject({ allowed: true, status: 'PUBLISHED' });
  });
});
