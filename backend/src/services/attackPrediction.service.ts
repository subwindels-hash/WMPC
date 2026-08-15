import { PrismaClient, SecurityDomain, SecurityEventSeverity } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Attack Prediction Module
// ============================================================

/**
 * Create a new Attack Prediction
 */
export async function createAttackPrediction(input: {
  domain: SecurityDomain;
  targetEntityType: string;
  targetEntityId?: number;
  attackProbability: number;
  riskScore: number;
  confidence: number;
  severity?: SecurityEventSeverity;
  businessImpact?: string;
  recommendedResponse?: string;
  expectedTimeline?: string;
  status?: string;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('attackPrediction.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.attackPrediction.create({
    data: withTenantId({
      domain: input.domain,
      target_entity_type: input.targetEntityType,
      target_entity_id: input.targetEntityId,
      attack_probability: input.attackProbability,
      risk_score: input.riskScore,
      confidence: input.confidence,
      severity: input.severity || 'MEDIUM',
      business_impact: input.businessImpact,
      recommended_response: input.recommendedResponse,
      expected_timeline: input.expectedTimeline,
      status: input.status || 'OPEN',
    }),
  });
  });}

/**
 * List all Attack Predictions
 */
export async function listAttackPredictions(
  domain?: SecurityDomain,
  targetEntityType?: string,
  targetEntityId?: number,
  status?: string,
  minRiskScore?: number
) {
  return withTenantContext(attackPredictionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.attackPrediction.findMany({
    where: {
      domain: domain,
      target_entity_type: targetEntityType,
      target_entity_id: targetEntityId,
      status: status,
      risk_score: minRiskScore ? { gte: minRiskScore } : undefined,
    },
    orderBy: [{ risk_score: 'desc' }, { created_at: 'desc' }],
    take: 50,
  });

  });
}

/**
 * Get a specific Attack Prediction
 */
export async function getAttackPrediction(id: number) {
  return withTenantContext(attackPredictionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.attackPrediction.findUnique({
    where: { id },
  });

  });
}

/**
 * Update an Attack Prediction
 */
export async function updateAttackPrediction(
  id: number,
  input: {
    domain?: SecurityDomain;
    targetEntityType?: string;
    targetEntityId?: number;
    attackProbability?: number;
    riskScore?: number;
    confidence?: number;
    severity?: SecurityEventSeverity;
    businessImpact?: string;
    recommendedResponse?: string;
    expectedTimeline?: string;
    status?: string;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('attackPrediction.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.domain !== undefined) data.domain = input.domain;
  if (input.targetEntityType !== undefined) data.target_entity_type = input.targetEntityType;
  if (input.targetEntityId !== undefined) data.target_entity_id = input.targetEntityId;
  if (input.attackProbability !== undefined) data.attack_probability = input.attackProbability;
  if (input.riskScore !== undefined) data.risk_score = input.riskScore;
  if (input.confidence !== undefined) data.confidence = input.confidence;
  if (input.severity !== undefined) data.severity = input.severity;
  if (input.businessImpact !== undefined) data.business_impact = input.businessImpact;
  if (input.recommendedResponse !== undefined) data.recommended_response = input.recommendedResponse;
  if (input.expectedTimeline !== undefined) data.expected_timeline = input.expectedTimeline;
  if (input.status !== undefined) data.status = input.status;

  return prisma.attackPrediction.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an Attack Prediction
 */
export async function deleteAttackPrediction(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('attackPrediction.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.attackPrediction.delete({
    where: { id },
  });
  });}

/**
 * Get high risk predictions
 */
export async function getHighRiskPredictions(minRiskScore: number = 75) {
  return withTenantContext(attackPredictionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.attackPrediction.findMany({
    where: {
      risk_score: { gte: minRiskScore },
      status: 'OPEN',
    },
    orderBy: { risk_score: 'desc' },
    take: 20,
  });

  });
}

/**
 * Get predictions by target entity
 */
export async function getPredictionsByTarget(targetEntityType: string, targetEntityId: number) {
  return withTenantContext(attackPredictionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.attackPrediction.findMany({
    where: {
      target_entity_type: targetEntityType,
      target_entity_id: targetEntityId,
    },
    orderBy: { created_at: 'desc' },
  });

  });
}

/**
 * Mark prediction as mitigated
 */
export async function mitigatePrediction(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('attackPrediction.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.attackPrediction.update({
    where: { id },
    data: {
      status: 'MITIGATED',
    },
  });
  });}

/**
 * Dismiss a prediction
 */
export async function dismissPrediction(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('attackPrediction.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.attackPrediction.update({
    where: { id },
    data: {
      status: 'DISMISSED',
    },
  });
  });}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function attackPredictionPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'attackPrediction.public',
    requestId: undefined,
  };
}
