import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Business Continuity Plan Module
// ============================================================

/**
 * Create a new Business Continuity Plan
 */
export async function createBusinessContinuityPlan(input: {
  name: string;
  description?: string;
  rtoMinutes: number;
  rpoMinutes: number;
  steps?: Array<Record<string, unknown>>;
  isActive?: boolean;
  lastTestedAt?: Date;
}) {
  return prisma.businessContinuityPlan.create({
    data: withTenantId({
      name: input.name,
      description: input.description,
      rto_minutes: input.rtoMinutes,
      rpo_minutes: input.rpoMinutes,
      steps: input.steps as unknown as Array<Record<string, unknown>>,
      is_active: input.isActive !== undefined ? input.isActive : true,
      last_tested_at: input.lastTestedAt,
    }),
  });
}

/**
 * List all Business Continuity Plans
 */
export async function listBusinessContinuityPlans(isActive?: boolean) {
  return prisma.businessContinuityPlan.findMany({
    where: {
      is_active: isActive,
    },
    orderBy: { name: 'asc' },
    take: 50,
  });
}

/**
 * Get a specific Business Continuity Plan
 */
export async function getBusinessContinuityPlan(id: number) {
  return prisma.businessContinuityPlan.findUnique({
    where: { id },
  });
}

/**
 * Get Business Continuity Plan by name
 */
export async function getBusinessContinuityPlanByName(name: string) {
  return prisma.businessContinuityPlan.findUnique({
    where: { name },
  });
}

/**
 * Update a Business Continuity Plan
 */
export async function updateBusinessContinuityPlan(
  id: number,
  input: {
    name?: string;
    description?: string;
    rtoMinutes?: number;
    rpoMinutes?: number;
    steps?: Array<Record<string, unknown>>;
    isActive?: boolean;
    lastTestedAt?: Date;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.description !== undefined) data.description = input.description;
  if (input.rtoMinutes !== undefined) data.rto_minutes = input.rtoMinutes;
  if (input.rpoMinutes !== undefined) data.rpo_minutes = input.rpoMinutes;
  if (input.steps !== undefined) data.steps = input.steps;
  if (input.isActive !== undefined) data.is_active = input.isActive;
  if (input.lastTestedAt !== undefined) data.last_tested_at = input.lastTestedAt;

  return prisma.businessContinuityPlan.update({
    where: { id },
    data,
  });
}

/**
 * Delete a Business Continuity Plan
 */
export async function deleteBusinessContinuityPlan(id: number) {
  return prisma.businessContinuityPlan.delete({
    where: { id },
  });
}

/**
 * Test a Business Continuity Plan
 */
export async function testBusinessContinuityPlan(id: number) {
  return prisma.businessContinuityPlan.update({
    where: { id },
    data: {
      last_tested_at: new Date(),
    },
  });
}

/**
 * Activate a Business Continuity Plan
 */
export async function activateBusinessContinuityPlan(id: number) {
  return prisma.businessContinuityPlan.update({
    where: { id },
    data: {
      is_active: true,
    },
  });
}

/**
 * Deactivate a Business Continuity Plan
 */
export async function deactivateBusinessContinuityPlan(id: number) {
  return prisma.businessContinuityPlan.update({
    where: { id },
    data: {
      is_active: false,
    },
  });
}

/**
 * Get plans that need testing (not tested in the last year)
 */
export async function getPlansNeedingTesting() {
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  
  return prisma.businessContinuityPlan.findMany({
    where: {
      is_active: true,
      OR: [
        { last_tested_at: null },
        { last_tested_at: { lt: oneYearAgo } },
      ],
    },
    orderBy: { last_tested_at: 'asc' },
  });
}
