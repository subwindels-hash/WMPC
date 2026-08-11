import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Carbon Goal Module
// ============================================================

/**
 * Create a new Carbon Goal
 */
export async function createCarbonGoal(input: {
  year: number;
  targetTons: number;
  baselineTons: number;
  currentTons?: number;
  status?: string;
}) {
  return prisma.carbonGoal.create({
    data: withTenantId({
      year: input.year,
      target_tons: input.targetTons,
      baseline_tons: input.baselineTons,
      current_tons: input.currentTons || 0,
      status: input.status || 'ON_TRACK',
    }),
  });
}

/**
 * List all Carbon Goals
 */
export async function listCarbonGoals(year?: number, status?: string) {
  return prisma.carbonGoal.findMany({
    where: {
      year: year,
      status: status,
    },
    orderBy: { year: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific Carbon Goal
 */
export async function getCarbonGoal(id: number) {
  return prisma.carbonGoal.findUnique({
    where: { id },
  });
}

/**
 * Get Carbon Goal by year
 */
export async function getCarbonGoalByYear(year: number) {
  return prisma.carbonGoal.findUnique({
    where: { year },
  });
}

/**
 * Update a Carbon Goal
 */
export async function updateCarbonGoal(
  id: number,
  input: {
    year?: number;
    targetTons?: number;
    baselineTons?: number;
    currentTons?: number;
    status?: string;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.year !== undefined) data.year = input.year;
  if (input.targetTons !== undefined) data.target_tons = input.targetTons;
  if (input.baselineTons !== undefined) data.baseline_tons = input.baselineTons;
  if (input.currentTons !== undefined) data.current_tons = input.currentTons;
  if (input.status !== undefined) data.status = input.status;

  return prisma.carbonGoal.update({
    where: { id },
    data,
  });
}

/**
 * Delete a Carbon Goal
 */
export async function deleteCarbonGoal(id: number) {
  return prisma.carbonGoal.delete({
    where: { id },
  });
}

/**
 * Update current tons for a Carbon Goal
 */
export async function updateCurrentTons(id: number, tons: number) {
  // Get the goal to check if target is achieved
  const goal = await getCarbonGoal(id);
  if (!goal) throw new Error('Goal not found');

  let status = goal.status;
  if (tons >= goal.target_tons) {
    status = 'ACHIEVED';
  } else if (tons < goal.baseline_tons) {
    status = 'ON_TRACK';
  } else {
    status = 'BEHIND';
  }

  return prisma.carbonGoal.update({
    where: { id },
    data: {
      current_tons: tons,
      status: status,
    },
  });
}

/**
 * Get progress percentage for a Carbon Goal
 */
export async function getCarbonGoalProgress(id: number) {
  const goal = await getCarbonGoal(id);
  if (!goal) return null;

  const progress = (goal.current_tons / goal.target_tons) * 100;
  const reduction = goal.baseline_tons - goal.current_tons;
  const reductionPercentage = (reduction / goal.baseline_tons) * 100;

  return {
    ...goal,
    progress_percentage: progress,
    reduction_tons: reduction,
    reduction_percentage: reductionPercentage,
  };
}

/**
 * Get all Carbon Goals with progress
 */
export async function getCarbonGoalsWithProgress() {
  const goals = await prisma.carbonGoal.findMany({
    orderBy: { year: 'desc' },
  });

  return goals.map(goal => ({
    ...goal,
    progress_percentage: (goal.current_tons / goal.target_tons) * 100,
    reduction_tons: goal.baseline_tons - goal.current_tons,
    reduction_percentage: ((goal.baseline_tons - goal.current_tons) / goal.baseline_tons) * 100,
  }));
}

/**
 * Get latest Carbon Goal
 */
export async function getLatestCarbonGoal() {
  return prisma.carbonGoal.findFirst({
    orderBy: { year: 'desc' },
  });
}
