import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

// Golden path: a vendor is ready to trade only when these facts exist in the
// source-of-truth records. Clients cannot mark checklist items complete.
export const ONBOARDING_STEPS = ['profile', 'store', 'payment', 'product'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export interface OnboardingSignals {
  profile: boolean;
  store: boolean;
  payment: boolean;
  product: boolean;
}

export function isValidStep(step: string): step is OnboardingStep {
  return (ONBOARDING_STEPS as readonly string[]).includes(step);
}

export function progressPct(completedSteps: string[]): number {
  if (completedSteps.length === 0) return 0;
  return Math.round((completedSteps.filter((s) => isValidStep(s)).length / ONBOARDING_STEPS.length) * 100);
}

export function deriveOnboardingProgress(signals: OnboardingSignals) {
  const completedSteps = ONBOARDING_STEPS.filter((step) => signals[step]);
  const currentStep = ONBOARDING_STEPS.find((step) => !signals[step]) ?? 'product';
  return {
    completedSteps,
    currentStep,
    status: completedSteps.length === ONBOARDING_STEPS.length ? 'COMPLETED' as const : 'IN_PROGRESS' as const,
    progressPct: progressPct(completedSteps),
  };
}

function hasConfiguredStore(settings: unknown): boolean {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return false;
  const general = (settings as Record<string, unknown>).GENERAL;
  return !!general && typeof general === 'object' && !Array.isArray(general)
    && typeof (general as Record<string, unknown>).store_name === 'string'
    && String((general as Record<string, unknown>).store_name).trim().length > 0;
}

export async function getOnboarding(vendorId: number) {
  return withTenantContext(getServiceContext('creatorOnboarding.service'), async (dbtx) => {
    const [profile, store, payment, productCount] = await Promise.all([
      dbtx.vendorProfile.findUnique({ where: { user_id: vendorId } }),
      dbtx.vendorStoreSetting.findUnique({ where: { vendor_id: vendorId } }),
      dbtx.vendorSettlementAccount.findUnique({ where: { vendor_id: vendorId } }),
      dbtx.product.count({ where: { vendor_id: vendorId } }),
    ]);
    if (!profile) throw createError(403, 'NOT_VENDOR', 'Vendor profile required');

    const signals: OnboardingSignals = {
      profile: !!profile.business_name.trim() && !!profile.what_are_you_selling.trim(),
      store: hasConfiguredStore(store?.settings),
      payment: !!payment?.bank_name?.trim() && !!payment.bank_account_identifier?.trim() && !!payment.account_holder_name?.trim(),
      product: productCount > 0,
    };
    const progress = deriveOnboardingProgress(signals);
    const existing = await dbtx.creatorOnboarding.findUnique({ where: { vendor_id: vendorId } });
    const unchanged = existing
      && existing.current_step === progress.currentStep
      && existing.status === progress.status
      && existing.completed_steps.length === progress.completedSteps.length
      && existing.completed_steps.every((step, index) => step === progress.completedSteps[index]);
    const row = unchanged ? existing : existing
      ? await dbtx.creatorOnboarding.update({
          where: { vendor_id: vendorId },
          data: { completed_steps: [...progress.completedSteps], current_step: progress.currentStep, status: progress.status },
        })
      : await dbtx.creatorOnboarding.create({
          data: withTenantId({ vendor_id: vendorId, completed_steps: [...progress.completedSteps], current_step: progress.currentStep, status: progress.status }),
        });

    return {
      ...row,
      progress_pct: progress.progressPct,
      time_to_launch_seconds: progress.status === 'COMPLETED' ? Math.max(0, Math.round((row.updated_at.getTime() - row.created_at.getTime()) / 1000)) : null,
      steps: [
        { id: 'profile', label: 'Business profile', complete: signals.profile, href: '/profile' },
        { id: 'store', label: 'Store identity', complete: signals.store, href: '/vendor/onboarding#store' },
        { id: 'payment', label: 'Settlement account', complete: signals.payment, href: '/vendor/onboarding#payment' },
        { id: 'product', label: 'First product', complete: signals.product, href: '/vendor/products/new?onboarding=1' },
      ],
    };
  });
}

/** Compatibility endpoint: completion is derived, never accepted on trust. */
export async function completeStep(vendorId: number, step: string) {
  if (!isValidStep(step)) throw createError(400, 'INVALID_STEP', `Step must be one of ${ONBOARDING_STEPS.join(', ')}`);
  const state = await getOnboarding(vendorId);
  const derived = state.steps.find((item) => item.id === step);
  if (!derived?.complete) {
    throw createError(409, 'ONBOARDING_PREREQUISITE', `${derived?.label ?? step} is not complete in the source system`);
  }
  return state;
}

export async function saveSettlementAccount(vendorId: number, input: {
  legalBusinessName: string;
  bankName: string;
  bankAccountIdentifier: string;
  accountHolderName: string;
}) {
  return withTenantContext(getServiceContext('creatorOnboarding.service'), async (dbtx) => {
    const profile = await dbtx.vendorProfile.findUnique({ where: { user_id: vendorId }, select: { id: true } });
    if (!profile) throw createError(403, 'NOT_VENDOR', 'Vendor profile required');
    return dbtx.vendorSettlementAccount.upsert({
      where: { vendor_id: vendorId },
      update: { legal_business_name: input.legalBusinessName, bank_name: input.bankName, bank_account_identifier: input.bankAccountIdentifier, account_holder_name: input.accountHolderName, verification_status: 'PENDING' },
      create: withTenantId({ vendor_id: vendorId, legal_business_name: input.legalBusinessName, bank_name: input.bankName, bank_account_identifier: input.bankAccountIdentifier, account_holder_name: input.accountHolderName, verification_status: 'PENDING' }),
    });
  });
}
