import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Carbon Footprint Module
// ============================================================

/**
 * Create a new Carbon Footprint record
 */
export async function createCarbonFootprint(input: {
  scope: string;
  source: string;
  co2eKg: number;
  period: string;
}) {
  return prisma.carbonFootprint.create({
    data: withTenantId({
      scope: input.scope,
      source: input.source,
      co2e_kg: input.co2eKg,
      period: input.period,
    }),
  });
}

/**
 * List all Carbon Footprint records
 */
export async function listCarbonFootprints(
  scope?: string,
  source?: string,
  period?: string
) {
  return prisma.carbonFootprint.findMany({
    where: {
      scope: scope,
      source: source,
      period: period,
    },
    orderBy: [{ period: 'desc' }, { scope: 'asc' }],
    take: 50,
  });
}

/**
 * Get a specific Carbon Footprint record
 */
export async function getCarbonFootprint(id: number) {
  return prisma.carbonFootprint.findUnique({
    where: { id },
  });
}

/**
 * Get Carbon Footprint by scope, source, and period
 */
export async function getCarbonFootprintByKey(scope: string, source: string, period: string) {
  return prisma.carbonFootprint.findUnique({
    where: {
      scope_period: {
        scope: scope,
        period: period,
      },
      source: source,
    },
  });
}

/**
 * Update a Carbon Footprint record
 */
export async function updateCarbonFootprint(
  id: number,
  input: {
    scope?: string;
    source?: string;
    co2eKg?: number;
    period?: string;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.scope !== undefined) data.scope = input.scope;
  if (input.source !== undefined) data.source = input.source;
  if (input.co2eKg !== undefined) data.co2e_kg = input.co2eKg;
  if (input.period !== undefined) data.period = input.period;

  return prisma.carbonFootprint.update({
    where: { id },
    data,
  });
}

/**
 * Delete a Carbon Footprint record
 */
export async function deleteCarbonFootprint(id: number) {
  return prisma.carbonFootprint.delete({
    where: { id },
  });
}

/**
 * Get total CO2e emissions for a period
 */
export async function getTotalEmissions(period: string) {
  const result = await prisma.carbonFootprint.aggregate({
    where: { period },
    _sum: { co2e_kg: true },
  });
  return result._sum.co2e_kg || 0;
}

/**
 * Get emissions by scope for a period
 */
export async function getEmissionsByScope(period: string) {
  return prisma.carbonFootprint.groupBy({
    by: ['scope'],
    where: { period },
    _sum: { co2e_kg: true },
  });
}

/**
 * Get emissions by source for a period
 */
export async function getEmissionsBySource(period: string) {
  return prisma.carbonFootprint.groupBy({
    by: ['source'],
    where: { period },
    _sum: { co2e_kg: true },
  });
}

/**
 * Get emissions trend over periods
 */
export async function getEmissionsTrend() {
  return prisma.carbonFootprint.findMany({
    orderBy: { period: 'asc' },
    take: 12,
  });
}

/**
 * Get scope 1, 2, 3 emissions for a period
 */
export async function getScopeEmissions(period: string) {
  const scopes = ['scope1', 'scope2', 'scope3'];
  const results: Record<string, number> = {};
  
  for (const scope of scopes) {
    const total = await getTotalEmissions(period);
    const scopeTotal = await prisma.carbonFootprint.aggregate({
      where: { period, scope },
      _sum: { co2e_kg: true },
    });
    results[scope] = scopeTotal._sum.co2e_kg || 0;
  }
  
  return results;
}
