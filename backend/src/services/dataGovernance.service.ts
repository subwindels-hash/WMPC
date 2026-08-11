import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Session 16 Step 147 — Data Governance & Privacy
// Data catalog/classification/lineage, retention policies, consent mgmt, privacy dashboard, data residency, masking/anonymization, right to access/delete/portability, data quality monitoring, compliance reporting (GDPR/CCPA/LGPD/etc)
// ============================================================

export const PII_TYPES = ['email', 'phone', 'address', 'financial', 'health', 'government_id', 'biometric'] as const;
export const CLASSIFICATIONS = ['public', 'internal', 'confidential', 'restricted'] as const;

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
    case 'hash': {
      // Simple hash stub
      let hash = 0;
      for (let i = 0; i < value.length; i++) hash = ((hash << 5) - hash) + value.charCodeAt(i);
      return `hash_${Math.abs(hash).toString(36)}`;
    }
    default: return pattern ? pattern.replace('{value}', value.slice(-4)) : value;
  }
}

export function anonymize(value: string): { original_hash: string; anonymized: string } {
  let hash = 0;
  for (let i = 0; i < value.length; i++) hash = ((hash << 5) - hash) + value.charCodeAt(i);
  const original_hash = Math.abs(hash).toString(36);
  return { original_hash, anonymized: `anon_${original_hash}` };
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
  return prisma.dataCatalog.create({ data: withTenantId({ name, type, location, owner, classification, pii_fields: piiFields }) });
}

export async function listCatalog() {
  return prisma.dataCatalog.findMany({ orderBy: { name: 'asc' } });
}

export async function classifyField(catalogId: number, fieldName: string, sampleValue: string) {
  const result = classifyData(fieldName, sampleValue);
  return prisma.dataClassification.create({ data: withTenantId({ data_catalog_id: catalogId, field_name: fieldName, classification: result.classification, pii_type: result.pii_type, confidence: result.confidence }) });
}

export async function createRetentionPolicy(entityType: string, retentionDays: number, action: string) {
  return prisma.retentionPolicy.create({ data: { entity_type: entityType, retention_days: retentionDays, action, is_active: true } });
}

export async function createQualityReport(entityType: string, metric: string, score: number, issues?: Record<string, unknown>[]) {
  return prisma.dataQualityReport.create({ data: { entity_type: entityType, metric, score, issues: issues as any } });
}

export async function createComplianceReport(regulation: string, status: string, findings?: Record<string, unknown>[], createdBy?: number) {
  return prisma.complianceReport.create({ data: { regulation, status, findings: findings as any, created_by: createdBy } });
}
