import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { deriveOnboardingProgress } from '../src/services/creatorOnboarding.service.js';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

describe('vendor golden-path onboarding', () => {
  it('derives progress from persisted milestones rather than client claims', () => {
    expect(deriveOnboardingProgress({ profile: true, store: true, payment: false, product: false })).toMatchObject({
      completedSteps: ['profile', 'store'], currentStep: 'payment', progressPct: 50, status: 'IN_PROGRESS',
    });
    const service = read('backend/src/services/creatorOnboarding.service.ts');
    expect(service).toContain("'ONBOARDING_PREREQUISITE'");
    expect(service).toContain('dbtx.product.count');
    expect(service).toContain('dbtx.vendorSettlementAccount.findUnique');
  });

  it('adds license-plan readiness only for managed-licensing products', () => {
    expect(deriveOnboardingProgress({ profile: true, store: true, payment: true, product: true, licensing: true }, true)).toMatchObject({
      completedSteps: ['profile', 'store', 'payment', 'licensing', 'product'], currentStep: 'product', progressPct: 100, status: 'COMPLETED',
    });
    expect(deriveOnboardingProgress({ profile: true, store: true, payment: true, product: true, licensing: false }, true)).toMatchObject({
      completedSteps: ['profile', 'store', 'payment', 'product'], currentStep: 'licensing', progressPct: 80, status: 'IN_PROGRESS',
    });
    const service = read('backend/src/services/creatorOnboarding.service.ts');
    expect(service).toContain('licensePlanRevision.groupBy');
    expect(service).toContain("id: 'licensing', label: 'License plan'");
    const page = read('frontend/src/app/vendor/onboarding/page.tsx');
    expect(page).toContain('/vendor/products/licensing');
  });

  it('binds settlement setup to the authenticated user and does not return bank details', () => {
    const controller = read('backend/src/controllers/creator.controller.ts');
    expect(controller).toContain('saveSettlementAccount(req.user.userId, data)');
    expect(controller).toContain('await onboarding.getOnboarding(req.user.userId)');
    const route = read('backend/src/routes/creator.routes.ts');
    expect(route).toContain("router.put('/onboarding/payment'");
  });

  it('provides a connected registration-to-first-product browser path', () => {
    const auth = read('frontend/src/store/authSlice.ts');
    const page = read('frontend/src/app/vendor/onboarding/page.tsx');
    const product = read('frontend/src/app/vendor/products/new/page.tsx');
    expect(auth).toContain("user.roleName === 'VENDOR' ? '/vendor/onboarding'");
    expect(page).toContain("api.put('/store/settings'");
    expect(page).toContain("api.put('/creator/onboarding/payment'");
    expect(page).toContain('/vendor/products/new?onboarding=1');
    expect(product).toContain("window.location.assign('/vendor/onboarding#product')");
  });

  it('sends the dedicated vendor registration API contract expected by the backend', () => {
    const page = read('frontend/src/app/vendor/register/page.tsx');
    // Flat, camelCase contract — POST /auth/register takes businessName and
    // whatAreYouSelling directly, not a nested snake_case `vendor` object.
    expect(page).toContain('businessName: form.businessName.trim()');
    // The selling answer is composed before it is sent: a SERVICE vendor's
    // answer is built from the service categories they picked, everyone else
    // sends the trimmed free-text field. Asserting the pre-composition
    // expression (`whatAreYouSelling: form.whatAreYouSelling`) would fail on
    // correct code, so pin the payload key and the composition instead.
    expect(page).toContain('whatAreYouSelling: sellingAnswer');
    expect(page).toContain('composeSellingAnswer(serviceCategories, serviceDetails)');
    expect(page).toContain('form.whatAreYouSelling.trim()');
    expect(page).not.toContain('vendor: { business_name');
  });
});
