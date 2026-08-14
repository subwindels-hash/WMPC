import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 19 Step 175 — Secrets & Key Management Platform
// Secrets vault, encryption keys, certificate management, HSM/cloud KMS
// integration, automatic secret/certificate rotation, API key management,
// signing keys, encryption policies, access auditing. Reuses Session 3 HMAC
// signing + Step 170 FutureCryptography algorithm migration — no new KMS.
// ============================================================

export function encryptSecret(plaintext: string, masterKey: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-gcm', crypto.createHash('sha256').update(masterKey).digest(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString('hex'), enc.toString('hex'), tag.toString('hex')].join(':');
}

export function decryptSecret(encrypted: string, masterKey: string): string {
  const [ivHex, dataHex, tagHex] = encrypted.split(':');
  const decipher = crypto.createDecipheriv('aes-256-gcm', crypto.createHash('sha256').update(masterKey).digest(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
}

export function generateApiKey(prefix = 'wmpc'): { key: string; secret: string } {
  return { key: `${prefix}_${crypto.randomBytes(12).toString('hex')}`, secret: crypto.randomBytes(24).toString('hex') };
}

export function rotationDue(lastRotated: Date | null, rotationDays: number, now = new Date()): boolean {
  if (!lastRotated) return true;
  return now.getTime() - new Date(lastRotated).getTime() >= rotationDays * 86400000;
}

export function nextRotationDate(lastRotated: Date | null, rotationDays: number): Date {
  const base = lastRotated ?? new Date();
  return new Date(base.getTime() + rotationDays * 86400000);
}

export function certificateStatus(expiresAt: Date | null, now = new Date(), warnDays = 30): 'VALID' | 'EXPIRING' | 'EXPIRED' {
  if (!expiresAt) return 'VALID';
  const msLeft = new Date(expiresAt).getTime() - now.getTime();
  if (msLeft <= 0) return 'EXPIRED';
  if (msLeft <= warnDays * 86400000) return 'EXPIRING';
  return 'VALID';
}

export function policyCompliant(policy: { rotation_days: number; last_rotated?: Date | null }, now = new Date()): { compliant: boolean; dueInDays: number } {
  const last = policy.last_rotated ?? new Date(0);
  const dueInDays = Math.ceil((last.getTime() + policy.rotation_days * 86400000 - now.getTime()) / 86400000);
  return { compliant: dueInDays > 0, dueInDays };
}

// ---- Prisma wrappers ----

export async function storeSecret(key: string, plaintext: string, masterKey: string, input?: { description?: string; category?: string; rotationDays?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('secretsKeyManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  const encrypted = encryptSecret(plaintext, masterKey);
  return prisma.secretEntry.upsert({
    where: { key },
    create: { key, encrypted_value: encrypted, description: input?.description, category: input?.category ?? 'general', rotation_days: input?.rotationDays, last_rotated: new Date() },
    update: { encrypted_value: encrypted, last_rotated: new Date() },
  });
  });}

export async function listSecrets() {
  return prisma.secretEntry.findMany({ select: { id: true, key: true, description: true, category: true, rotation_days: true, last_rotated: true, is_active: true }, orderBy: { key: 'asc' } });
}

export async function createEncryptionKey(name: string, algorithm = 'AES-256-GCM', keyType = 'symmetric') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('secretsKeyManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.encryptionKey.create({ data: { name, algorithm, key_type: keyType } });
  });}

export async function listEncryptionKeys() {
  return prisma.encryptionKey.findMany({ orderBy: { name: 'asc' } });
}

export async function createCertificate(name: string, input?: { issuer?: string; subject?: string; fingerprint?: string; expiresAt?: Date; keyId?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('secretsKeyManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.certificateEntry.create({ data: { name, issuer: input?.issuer, subject: input?.subject, fingerprint: input?.fingerprint, expires_at: input?.expiresAt, key_id: input?.keyId } });
  });}

export async function listCertificates() {
  return prisma.certificateEntry.findMany({ orderBy: { name: 'asc' } });
}

export async function createRotationPolicy(target: string, rotationDays: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('secretsKeyManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.rotationPolicy.create({ data: { target, rotation_days: rotationDays, next_rotation: nextRotationDate(null, rotationDays) } });
  });}

export async function listRotationPolicies() {
  return prisma.rotationPolicy.findMany({ orderBy: { next_rotation: 'asc' } });
}
