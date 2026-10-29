import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 23 Part XIX Batch 2 — Future-Ready Platform Standards
// (Steps 251–260, reserved + governance-gated per spec §20.10)
// Spec: "These are explicitly reserved slots, not steps to build
// speculatively — build only when a specific, governance-approved
// need arises, and keep additions modular/optional/backward-compatible."
// This service registers the 10 reserved slots + their governance
// gates; it does NOT build the features.
// ============================================================

export const RESERVED_STANDARDS = [
  { step: 251, name: 'Quantum-Ready Cryptography Integration', domain: 'quantum_crypto', bodies: ['security_review_board', 'platform_engineering_council'] },
  { step: 252, name: 'Post-Quantum Security Migration', domain: 'post_quantum_migration', bodies: ['security_review_board', 'platform_engineering_council'] },
  { step: 253, name: 'Digital Asset Tokenization (where legally permitted)', domain: 'tokenization', bodies: ['security_review_board', 'compliance_committee'] },
  { step: 254, name: 'Autonomous AI Governance Enhancements', domain: 'autonomous_ai_governance', bodies: ['ai_governance_council'] },
  { step: 255, name: 'Sustainability / ESG Reporting (deep)', domain: 'esg_reporting', bodies: ['data_governance_council', 'compliance_committee'] },
  { step: 256, name: 'Carbon Footprint Analytics (deep)', domain: 'carbon_analytics', bodies: ['data_governance_council'] },
  { step: 257, name: 'Smart-City Integrations', domain: 'smart_city', bodies: ['security_review_board', 'platform_engineering_council'] },
  { step: 258, name: 'Industrial IoT Integration', domain: 'industrial_iot', bodies: ['security_review_board', 'platform_engineering_council'] },
  { step: 259, name: 'Emerging Regulatory Framework Support', domain: 'emerging_regulatory', bodies: ['compliance_committee'] },
  { step: 260, name: 'Next-Gen Commerce Innovations', domain: 'next_gen_commerce', bodies: ['product_steering', 'cab'] },
] as const;

export function governanceGateFor(domain: string): { bodies: string[]; quorum: number } {
  const found = RESERVED_STANDARDS.find(s => s.domain === domain);
  const bodies: string[] = found ? [...found.bodies] : [];
  return { bodies, quorum: bodies.length >= 2 ? 2 : bodies.length };
}

export function approvalEligible(status: string, gatesMet: boolean, notes?: string | null): { eligible: boolean; reason: string } {
  if (status !== 'RESERVED') return { eligible: false, reason: `status is ${status}, not RESERVED` };
  if (!gatesMet) return { eligible: false, reason: 'required governance bodies have not approved' };
  if (notes && notes.toLowerCase().includes('legal')) return { eligible: false, reason: 'legal review still required' };
  return { eligible: true, reason: 'governance approved — may build modularly' };
}

export function standardsStatusCount(standards: Array<{ status: string }>): { reserved: number; approved: number; inProgress: number; rejected: number; total: number } {
  return {
    reserved: standards.filter(s => s.status === 'RESERVED').length,
    approved: standards.filter(s => s.status === 'APPROVED').length,
    inProgress: standards.filter(s => s.status === 'IN_PROGRESS').length,
    rejected: standards.filter(s => s.status === 'REJECTED').length,
    total: standards.length,
  };
}

export function domainCoverage(registered: Array<{ domain: string }>): { covered: string[]; missing: string[] } {
  const all = RESERVED_STANDARDS.map(s => s.domain);
  const present = new Set(registered.map(r => r.domain));
  return { covered: all.filter(d => present.has(d)), missing: all.filter(d => !present.has(d)) };
}

export function backwardCompatibility(addition: { domain: string; touchesExisting: string[] }): { compatible: boolean; riskNotes: string[] } {
  const riskNotes = addition.touchesExisting.filter(m => ['wallet', 'ledger', 'search', 'calendar', 'streaming', 'messaging', 'certificate'].includes(m.toLowerCase())).map(m => `must reuse existing ${m} — no parallel stack`);
  return { compatible: riskNotes.length === 0, riskNotes };
}

// ---- Prisma wrappers ----

export async function seedReservedStandards() {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('futureReadyStandards.service'), async (dbtx) => {
  const prisma = dbtx;

  const seeded: Array<{ step: number; name: string; domain: string }> = [];
  for (const s of RESERVED_STANDARDS) {
    const existing = await prisma.futureReadyStandard.findUnique({ where: { step: s.step } });
    if (existing) continue;
    await prisma.futureReadyStandard.create({
    data: withTenantId({ step: s.step, name: s.name, domain: s.domain, governance_bodies: s.bodies as unknown as Prisma.InputJsonValue, status: 'RESERVED', notes: 'Reserved per spec §20.10 — build only on governance-approved need, modular + backward-compatible' }),
    });
    seeded.push({ step: s.step, name: s.name, domain: s.domain });
  }
  return { seeded, total: RESERVED_STANDARDS.length };
  });}

export async function listStandards(domain?: string, status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.futureReadyStandard.findMany({ where: { ...(domain ? { domain } : {}), ...(status ? { status } : {}) }, orderBy: { step: 'asc' } }));
}

export async function updateStandardStatus(standardId: number, status: string, owner?: string, gatesMet = true) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('futureReadyStandards.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!['RESERVED', 'APPROVED', 'IN_PROGRESS', 'REJECTED'].includes(status)) throw createError(400, 'INVALID_STATUS', 'status must be RESERVED/APPROVED/IN_PROGRESS/REJECTED');
  const std = await prisma.futureReadyStandard.findUnique({ where: { id: standardId } });
  if (!std) throw createError(404, 'NOT_FOUND', 'Standard not found');
  if (status === 'APPROVED' || status === 'IN_PROGRESS') {
    const gate = approvalEligible(std.status, gatesMet, std.notes);
    if (!gate.eligible) throw createError(400, 'GATE_NOT_MET', gate.reason);
  }
  return prisma.futureReadyStandard.update({ where: { id: standardId }, data: { status, ...(owner ? { owner } : {}) } });
  });}

export async function updateNotes(standardId: number, notes: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('futureReadyStandards.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.futureReadyStandard.update({ where: { id: standardId }, data: { notes } });
  });}
