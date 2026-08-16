import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// Session 9 — Creator onboarding wizard (Step 102): profile → store → payment → product.

export const ONBOARDING_STEPS = ['profile', 'store', 'payment', 'product'] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export function isValidStep(step: string): step is OnboardingStep {
  return (ONBOARDING_STEPS as readonly string[]).includes(step);
}

export async function getOnboarding(vendorId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('creatorOnboarding.service'), async (dbtx) => {
  const prisma = dbtx;

  let row = await prisma.creatorOnboarding.findUnique({ where: { vendor_id: vendorId } });
  if (!row) row = await prisma.creatorOnboarding.create({ data: withTenantId({ vendor_id: vendorId }) });
  return row;
  });}

/** Mark a step complete + advance current_step. Pure-ish. */
export async function completeStep(vendorId: number, step: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('creatorOnboarding.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!isValidStep(step)) throw createError(400, 'INVALID_STEP', `Step must be one of ${ONBOARDING_STEPS.join(', ')}`);
  const row = await getOnboarding(vendorId);
  const completed = Array.from(new Set([...row.completed_steps, step]));
  const idx = ONBOARDING_STEPS.indexOf(step);
  const nextStep = idx < ONBOARDING_STEPS.length - 1 ? ONBOARDING_STEPS[idx + 1] : ONBOARDING_STEPS[idx];
  const isComplete = completed.length >= ONBOARDING_STEPS.length;
  return prisma.creatorOnboarding.update({
    where: { vendor_id: vendorId },
    data: { completed_steps: completed, current_step: nextStep, status: isComplete ? 'COMPLETED' : 'IN_PROGRESS' },
  });
  });}

export function progressPct(completedSteps: string[]): number {
  if (completedSteps.length === 0) return 0;
  return Math.round((completedSteps.filter((s) => isValidStep(s)).length / ONBOARDING_STEPS.length) * 100);
}
