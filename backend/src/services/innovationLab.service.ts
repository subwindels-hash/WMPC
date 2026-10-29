import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Step 245 — Innovation Laboratory
// AI model sandbox, feature-flag testing, prototype apps, beta programs,
// experimental integrations, controlled rollouts, A/B & multivariate
// testing, innovation analytics, feedback collection, governance approval.
// Reuses Feature Flags (Step 153) + Experimentation (Step 179).
// ============================================================

export const INNOVATION_STAGES = ['IDEA','PROTOTYPE','BETA','GA','SHELVED'] as const;

export function stageGate(current: string, next: string): { allowed: boolean; reason: string } {
  const order: string[] = INNOVATION_STAGES as unknown as string[];
  const ci = order.indexOf(current);
  const ni = order.indexOf(next);
  if (ci === -1 || ni === -1) return { allowed: false, reason: 'unknown stage' };
  if (next === 'GA' && current !== 'BETA') return { allowed: false, reason: 'GA requires BETA completion + governance approval' };
  if (ni <= ci) return { allowed: false, reason: 'cannot move backwards' };
  return { allowed: true, reason: `stage ${current} → ${next}` };
}

export function betaCapacity(program: { max_participants: number; participants: number }): { spotsLeft: number; isFull: boolean; pct: number } {
  const spotsLeft = Math.max(0, program.max_participants - program.participants);
  return { spotsLeft, isFull: spotsLeft === 0, pct: program.max_participants ? Math.round((program.participants / program.max_participants) * 100) : 0 };
}

export function feedbackSentiment(feedback: Array<{ rating: number }>): { avg: number; positivePct: number } {
  if (!feedback.length) return { avg: 0, positivePct: 0 };
  const avg = Math.round((feedback.reduce((a, f) => a + f.rating, 0) / feedback.length) * 10) / 10;
  const positive = feedback.filter(f => f.rating >= 4).length;
  return { avg, positivePct: Math.round((positive / feedback.length) * 100) };
}

export function governanceApprovalRequired(stage: string, touchesPayments: boolean, usesAi: boolean): { required: boolean; bodies: string[] } {
  const bodies: string[] = [];
  if (touchesPayments) bodies.push('Security Review Board');
  if (usesAi) bodies.push('AI Governance Council');
  if (stage === 'GA') bodies.push('CAB');
  return { required: bodies.length > 0, bodies };
}

// ---- Prisma wrappers ----

export async function createProject(name: string, description: string | undefined, ownerId: number | undefined, aiModels?: string[], featureFlags?: string[]) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('innovationLab.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.innovationProject.create({ data: withTenantId({ name, description, owner_id: ownerId, ai_models: aiModels ?? [], feature_flags: featureFlags ?? [] }) });
  });}

export async function listProjects(stage?: string, status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.innovationProject.findMany({ where: { ...(stage ? { stage } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 }));
}

export async function advanceStage(projectId: number, nextStage: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('innovationLab.service'), async (dbtx) => {
  const prisma = dbtx;

  const project = await prisma.innovationProject.findUnique({ where: { id: projectId } });
  if (!project) throw createError(404, 'NOT_FOUND', 'Project not found');
  const gate = stageGate(project.stage, nextStage);
  if (!gate.allowed) throw createError(400, 'STAGE_GATE', gate.reason);
  return prisma.innovationProject.update({ where: { id: projectId }, data: { stage: nextStage } });
  });}

export async function createBeta(projectId: number, name: string, maxParticipants = 100) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('innovationLab.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.betaProgram.create({ data: withTenantId({ project_id: projectId, name, max_participants: maxParticipants }) });
  });}

export async function joinBeta(betaId: number, feedback?: Array<Record<string, unknown>>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('innovationLab.service'), async (dbtx) => {
  const prisma = dbtx;

  const beta = await prisma.betaProgram.findUnique({ where: { id: betaId } });
  if (!beta) throw createError(404, 'NOT_FOUND', 'Beta program not found');
  const cap = betaCapacity(beta);
  if (cap.isFull) throw createError(400, 'BETA_FULL', 'Beta program at capacity');
  return prisma.betaProgram.update({ where: { id: betaId }, data: { participants: { increment: 1 }, ...(feedback ? { feedback: (feedback as Prisma.InputJsonValue) } : {}) } });
  });}
