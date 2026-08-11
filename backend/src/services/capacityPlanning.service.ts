import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Capacity Planning Module
// ============================================================

/**
 * Create a new Capacity Planning record
 */
export async function createCapacityPlanning(input: {
  service: string;
  currentCapacity: number;
  predictedCapacity: number;
  growthRate?: number;
  period: string;
}) {
  return prisma.capacityPlanning.create({
    data: withTenantId({
      service: input.service,
      current_capacity: input.currentCapacity,
      predicted_capacity: input.predictedCapacity,
      growth_rate: input.growthRate || 0.00,
      period: input.period,
    }),
  });
}

/**
 * List all Capacity Planning records
 */
export async function listCapacityPlannings(
  service?: string,
  period?: string
) {
  return prisma.capacityPlanning.findMany({
    where: {
      service: service,
      period: period,
    },
    orderBy: [{ service: 'asc' }, { period: 'desc' }],
    take: 50,
  });
}

/**
 * Get a specific Capacity Planning record
 */
export async function getCapacityPlanning(id: number) {
  return prisma.capacityPlanning.findUnique({
    where: { id },
  });
}

/**
 * Get Capacity Planning by service and period
 */
export async function getCapacityPlanningByServicePeriod(service: string, period: string) {
  return prisma.capacityPlanning.findUnique({
    where: {
      service_period: {
        service: service,
        period: period,
      },
    },
  });
}

/**
 * Update a Capacity Planning record
 */
export async function updateCapacityPlanning(
  id: number,
  input: {
    service?: string;
    currentCapacity?: number;
    predictedCapacity?: number;
    growthRate?: number;
    period?: string;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.service !== undefined) data.service = input.service;
  if (input.currentCapacity !== undefined) data.current_capacity = input.currentCapacity;
  if (input.predictedCapacity !== undefined) data.predicted_capacity = input.predictedCapacity;
  if (input.growthRate !== undefined) data.growth_rate = input.growthRate;
  if (input.period !== undefined) data.period = input.period;

  return prisma.capacityPlanning.update({
    where: { id },
    data,
  });
}

/**
 * Delete a Capacity Planning record
 */
export async function deleteCapacityPlanning(id: number) {
  return prisma.capacityPlanning.delete({
    where: { id },
  });
}

/**
 * Get capacity utilization percentage
 */
export async function getCapacityUtilization(service: string, period: string) {
  const record = await getCapacityPlanningByServicePeriod(service, period);
  if (!record) return null;
  
  const utilization = (record.current_capacity / record.predicted_capacity) * 100;
  return {
    ...record,
    utilization_percentage: utilization,
  };
}

/**
 * Get all services with capacity alerts (utilization > 80%)
 */
export async function getCapacityAlerts(threshold: number = 80) {
  const records = await prisma.capacityPlanning.findMany({
    where: {
      current_capacity: { gt: 0 },
      predicted_capacity: { gt: 0 },
    },
  });
  
  return records.filter(r => {
    const utilization = (r.current_capacity / r.predicted_capacity) * 100;
    return utilization > threshold;
  }).map(r => ({
    ...r,
    utilization_percentage: (r.current_capacity / r.predicted_capacity) * 100,
  }));
}

/**
 * Get capacity history for a service
 */
export async function getCapacityHistory(service: string) {
  return prisma.capacityPlanning.findMany({
    where: { service },
    orderBy: { period: 'asc' },
  });
}
