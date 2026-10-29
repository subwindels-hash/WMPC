import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
const prisma = new PrismaClient(prismaClientOptions());
// Session 16 — Step 150: AI Model Management (MLOps).
export async function createModel(creatorId: number, input: { name: string; modelType: string; provider?: string; version?: string; config?: Record<string, unknown>; guardrails?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiModel.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiModel.create({ data: withTenantId({ name: input.name, model_type: input.modelType, provider: input.provider ?? 'openai', version: input.version ?? '1.0.0', config: (input.config ?? {}) as Prisma.InputJsonValue, guardrails: input.guardrails as Prisma.InputJsonValue, created_by: creatorId }) });
  });}
export async function listModels(status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.aiModel.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' } }),
  );
}
export async function deployModel(modelId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiModel.service'), async (dbtx) => {
  const prisma = dbtx;
 return prisma.aiModel.update({ where: { id: modelId }, data: { status: 'DEPLOYED' } });
  });}
export async function retireModel(modelId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiModel.service'), async (dbtx) => {
  const prisma = dbtx;
 return prisma.aiModel.update({ where: { id: modelId }, data: { status: 'RETIRED' } });
  });}
export async function createPrompt(modelId: number, input: { name: string; template: string; variables?: string[] }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiModel.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiPrompt.create({ data: withTenantId({ model_id: modelId, name: input.name, template: input.template, variables: input.variables ?? [] }) });
  });}
export async function listPrompts(modelId: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.aiPrompt.findMany({ where: { model_id: modelId, is_active: true }, orderBy: { version: 'desc' } }),
  );
}
/** Render a prompt template with variables. Pure (unit-tested). */
export function renderPrompt(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? `{{${key}}}`);
}
