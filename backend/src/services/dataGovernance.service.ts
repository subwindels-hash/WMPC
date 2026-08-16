import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 49 (2026-08-12) — Data Platform / Mesh / Content Intelligence
// read posture. listCatalog + quality/compliance reports are AUTH
// admin consoles (GET /data-governance/*). Catalog names are
// globally unique, so lists span tenants — constructed directly
// (ambient ALS always wins inside getServiceContext).
// ------------------------------------------------------------------
export function dataGovernancePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'dataGovernance.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 16 Step 147 — Data Governance & Privacy
// ============================================================

export const PII_TYPES = ['email', 'phone', 'address', 'financial', 'health', 'government_id', 'biometric'] as const;
export const CLASSIFICATIONS = ['public', 'internal', 'confidential', 'restricted'] as const;

function normalizeForHash(value: string): string {
  return String(value ?? '').trim().toLowerCase();
}

function sha256(value: string, salt?: string): string {
  const hash = createHash('sha256');
  if (salt) hash.update(`${salt}:`);
  hash.update(normalizeForHash(value));
  return hash.digest('hex');
}

export function privacyHash(value: string, salt?: string): string {
  return sha256(value, salt);
}

export function pseudonymize(value: string, salt = 'wmpc-pseudonym-v1'): string {
  return `anon_${sha256(value, salt).slice(0, 24)}`;
}

export function secureToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

export function classifyData(fieldName: string, sampleValue: string): { classification: string; pii_type?: string; confidence: number } {
  const lower = fieldName.toLowerCase();
  const valueLower = sampleValue.toLowerCase();
  if (/(email|e_mail)/.test(lower) || /@.*\..*/.test(sampleValue)) return { classification: 'confidential', pii_type: 'email', confidence: 95 };
  if (/(phone|mobile)/.test(lower) || /^\+?\d{10,15}$/.test(sampleValue.replace(/\D/g, ''))) return { classification: 'confidential', pii_type: 'phone', confidence: 90 };
  if (/(address|street|city|zip)/.test(lower)) return { classification: 'confidential', pii_type: 'address', confidence: 80 };
  if (/(card|bank|account|wallet|payment)/.test(lower)) return { classification: 'restricted', pii_type: 'financial', confidence: 85 };
  if (/(ssn|nin|bvn|passport|id_number)/.test(lower)) return { classification: 'restricted', pii_type: 'government_id', confidence: 90 };
  if (/(health|medical|diagnosis)/.test(lower)) return { classification: 'restricted', pii_type: 'health', confidence: 85 };
  if (/(name)/.test(lower)) return { classification: 'internal', pii_type: 'email', confidence: 60 };
  return { classification: 'internal', confidence: 50 };
}

export function trackLineage(sourceId: number, sourceType: string, targetId: number, targetType: string, transformation?: Record<string, unknown>) {
  return { source_id: sourceId, source_type: sourceType, target_id: targetId, target_type: targetType, transformation };
}

export function evaluateRetention(entityType: string, createdAt: Date, retentionPolicy: { retention_days: number; action: string }): { shouldAct: boolean; action: string; daysOverdue: number } {
  const daysOld = Math.floor((Date.now() - createdAt.getTime()) / (24 * 60 * 60 * 1000));
  const overdue = daysOld - retentionPolicy.retention_days;
  return { shouldAct: overdue >= 0, action: retentionPolicy.action, daysOverdue: Math.max(0, overdue) };
}

export function checkResidency(entityType: string, countryCode: string, residencyRules: Array<{ entity_type: string; country_code: string; is_allowed: boolean }>): { allowed: boolean; reason?: string } {
  const rule = residencyRules.find(r => r.entity_type === entityType && r.country_code === countryCode);
  if (!rule) return { allowed: true };
  if (!rule.is_allowed) return { allowed: false, reason: `Data residency violation: ${entityType} not allowed in ${countryCode}` };
  return { allowed: true };
}

export function maskField(value: string, maskingType: string, pattern?: string): string {
  switch (maskingType) {
    case 'full': return '*'.repeat(value.length);
    case 'partial': {
      if (value.length <= 4) return '*'.repeat(value.length);
      return value.slice(0, 2) + '*'.repeat(value.length - 4) + value.slice(-2);
    }
    case 'hash':
      return `sha256_${sha256(value).slice(0, 32)}`;
    case 'email': {
      const [name, domain] = value.includes('@') ? value.split('@') : [value, ''];
      if (!domain) return maskField(value, 'partial');
      return `${name.slice(0, 2)}${'*'.repeat(Math.max(2, name.length - 2))}@${domain}`;
    }
    case 'phone': {
      const digits = value.replace(/\D/g, '');
      return digits.length > 4 ? `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}` : '*'.repeat(digits.length);
    }
    default: return pattern ? pattern.replace('{value}', value.slice(-4)) : value;
  }
}

export function anonymize(value: string): { original_hash: string; anonymized: string } {
  const original_hash = sha256(value);
  return { original_hash, anonymized: pseudonymize(value) };
}

export function qualityScore(metrics: { completeness: number; accuracy: number; consistency: number; timeliness: number }): number {
  return Math.round((metrics.completeness * 0.3 + metrics.accuracy * 0.3 + metrics.consistency * 0.2 + metrics.timeliness * 0.2) * 100) / 100;
}

export function generateComplianceReport(regulation: string, controls: Array<{ control: string; status: string; evidence?: string }>): { regulation: string; status: string; compliant: number; total: number; findings: Array<{ control: string; status: string }> } {
  const compliant = controls.filter(c => c.status === 'COMPLIANT').length;
  const status = compliant === controls.length ? 'COMPLIANT' : compliant / controls.length > 0.7 ? 'PARTIAL' : 'NON_COMPLIANT';
  return { regulation, status, compliant, total: controls.length, findings: controls.map(c => ({ control: c.control, status: c.status })) };
}

export async function createCatalogEntry(name: string, type: string, location: string, owner?: string, classification = 'internal', piiFields: string[] = []) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('dataGovernance.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.dataCatalog.create({ data: withTenantId({ name, type, location, owner, classification, pii_fields: piiFields }) });
  });}

export async function listCatalog() {
  // Module 49 — AUTH admin data-catalog (unique names span tenants).
  return withTenantContext(dataGovernancePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.dataCatalog.findMany({ orderBy: { name: 'asc' } });
  });
}

export async function listQualityReports() {
  // Module 49 — AUTH admin quality-report console (spans tenants).
  return withTenantContext(dataGovernancePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.dataQualityReport.findMany({ orderBy: { generated_at: 'desc' }, take: 50 });
  });
}

export async function listComplianceReports() {
  // Module 49 — AUTH admin compliance-report console (spans tenants).
  return withTenantContext(dataGovernancePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.complianceReport.findMany({ orderBy: { generated_at: 'desc' }, take: 50 });
  });
}

export async function classifyField(catalogId: number, fieldName: string, sampleValue: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('dataGovernance.service'), async (dbtx) => {
  const prisma = dbtx;

  const result = classifyData(fieldName, sampleValue);
  return prisma.dataClassification.create({ data: withTenantId({ data_catalog_id: catalogId, field_name: fieldName, classification: result.classification, pii_type: result.pii_type, confidence: result.confidence }) });
  });}

export async function createRetentionPolicy(entityType: string, retentionDays: number, action: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('dataGovernance.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.retentionPolicy.create({ data: withTenantId({ entity_type: entityType, retention_days: retentionDays, action, is_active: true }) });
  });}

export async function createQualityReport(entityType: string, metric: string, score: number, issues?: Record<string, unknown>[]) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('dataGovernance.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.dataQualityReport.create({ data: withTenantId({ entity_type: entityType, metric, score, issues: issues as any }) });
  });}

export async function createComplianceReport(regulation: string, status: string, findings?: Record<string, unknown>[], createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('dataGovernance.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.complianceReport.create({ data: withTenantId({ regulation, status, findings: findings as any, created_by: createdBy }) });
  });}

/**
 * Record data lineage between two catalog entries (previously writer-less
 * table). Reads the source row under the platform catalog context and writes
 * the lineage row under the SOURCE's OWN tenant (record-derived, module-12
 * doctrine) so WITH CHECK passes post-FORCE.
 */
export async function recordDataLineage(
  sourceId: number,
  sourceType: string,
  targetId: number,
  targetType: string,
  transformation?: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const source = await withTenantContext(dataGovernancePlatformContext(), async (dbtx) =>
    dbtx.dataCatalog.findUnique({ where: { id: sourceId }, select: { id: true, tenant_id: true } })
  );
  if (!source) throw new Error('Lineage source catalog entry not found');

  return withTenantContext(
    { tenantId: source.tenant_id ?? null, userId: null, platformRole: null, tenantRole: null, serviceIdentity: 'dataGovernance.service', requestId: undefined },
    async (dbtx) => {
      const prisma = dbtx;
      return prisma.dataLineage.create({
        data: withTenantId({
          source_id: sourceId,
          source_type: sourceType,
          target_id: targetId,
          target_type: targetType,
          transformation: (transformation ?? undefined) as never,
        }),
      });
    }
  );
}
