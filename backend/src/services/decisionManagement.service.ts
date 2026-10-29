import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Step 266 — Business Rules & Decision Management
// Visual rule editor, decision tables/trees, rule versioning/approval/
// testing/simulation/audit trail, runtime rule updates, AI-assisted rule
// authoring, rule templates/marketplace, performance analytics. Rule
// domains: pricing, promotions, marketplace policies, tax, commission,
// shipping, fraud, escrow, payment routing, wallet limits, KYC, AI
// governance. Extends Step 159 Business Rule Engine.
// ============================================================

export function evaluateDecisionTable(table: { rows: Array<{ conditions: Array<{ field: string; op: string; value: unknown }>; action: Record<string, unknown> }> }, input: Record<string, unknown>): { action: Record<string, unknown> | null; matchedRow: number | null } {
  for (let i = 0; i < table.rows.length; i++) {
    const row = table.rows[i];
    const allMatch = row.conditions.every(c => {
      const v = input[c.field];
      switch (c.op) {
        case '=': return v === c.value;
        case '>': return Number(v) > Number(c.value);
        case '>=': return Number(v) >= Number(c.value);
        case '<': return Number(v) < Number(c.value);
        case '<=': return Number(v) <= Number(c.value);
        case 'in': return Array.isArray(c.value) && (c.value as unknown[]).includes(v);
        default: return false;
      }
    });
    if (allMatch) return { action: row.action, matchedRow: i + 1 };
  }
  return { action: null, matchedRow: null };
}

export function evaluateDecisionTree(tree: { nodes: Array<{ id: string; condition: { field: string; op: string; value: unknown }; yes: string; no: string; action?: Record<string, unknown> }> }, input: Record<string, unknown>, rootId = 'root'): { action: Record<string, unknown> | null; path: string[] } {
  const path: string[] = [];
  type Node = { id: string; condition: { field: string; op: string; value: unknown }; yes: string; no: string; action?: Record<string, unknown> };
  let current: Node | null = tree.nodes.find(n => n.id === rootId) ?? null;
  while (current) {
    path.push(current.id);
    if (current.action) return { action: current.action, path };
    const v = input[current.condition.field];
    const result = current.condition.op === '>' ? Number(v) > Number(current.condition.value) : v === current.condition.value;
    current = tree.nodes.find(n => n.id === (result ? current!.yes : current!.no)) ?? null;
  }
  return { action: null, path };
}

export function ruleVersionBump(current: number, changeType: 'major' | 'minor' | 'patch'): number {
  if (changeType === 'major') return current + 1000;
  if (changeType === 'minor') return current + 10;
  return current + 1;
}

export function decisionCoverage(rules: Array<{ domain: string }>): { domains: string[]; count: number } {
  return { domains: [...new Set(rules.map(r => r.domain))], count: rules.length };
}

// ---- Prisma wrappers ----

export async function createDecisionTable(name: string, domain: string, columns?: Array<Record<string, unknown>>, rows?: Array<Record<string, unknown>>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('decisionManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.decisionTable.create({ data: withTenantId({ name, domain, columns: (columns ?? []) as Prisma.InputJsonValue, rows: (rows ?? []) as Prisma.InputJsonValue }) });
  });}

export async function listDecisionTables(domain?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.decisionTable.findMany({ where: domain ? { domain, is_active: true } : { is_active: true }, orderBy: { name: 'asc' } }));
}

export async function createDecisionTree(name: string, domain: string, nodes?: Array<Record<string, unknown>>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('decisionManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.decisionTree.create({ data: withTenantId({ name, domain, nodes: (nodes ?? []) as Prisma.InputJsonValue }) });
  });}

export async function listDecisionTrees(domain?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.decisionTree.findMany({ where: domain ? { domain, is_active: true } : { is_active: true }, orderBy: { name: 'asc' } }));
}
