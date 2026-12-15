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
  if (!masterKey || !masterKey.trim()) {
    throw createError(500, 'SECRETS_KEY_MISSING', 'Master key must not be empty when encrypting secrets');
  }
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-gcm', crypto.createHash('sha256').update(masterKey).digest(), iv, { authTagLength: 16 });
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString('hex'), enc.toString('hex'), tag.toString('hex')].join(':');
}

export function decryptSecret(encrypted: string, masterKey: string): string {
  if (!masterKey || !masterKey.trim()) {
    throw createError(500, 'SECRETS_KEY_MISSING', 'Master key must not be empty when decrypting secrets');
  }
  const parts = String(encrypted ?? '').split(':');
  if (parts.length !== 3) {
    throw createError(500, 'SECRET_CIPHERTEXT_INVALID', 'Malformed encrypted secret payload');
  }
  const [ivHex, dataHex, tagHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  if (iv.length !== 16 || tag.length !== 16 || ivHex.length !== 32 || tagHex.length !== 32) {
    throw createError(500, 'SECRET_CIPHERTEXT_INVALID', 'Invalid IV or authentication tag length');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', crypto.createHash('sha256').update(masterKey).digest(), iv, { authTagLength: 16 });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
}

const WEBHOOK_SECRET_CIPHERTEXT_PREFIX = 'wmpc-encrypted:v1:';

/** Seal webhook signing secrets using the existing centralized secrets key.
 * Legacy plaintext rows remain readable so rollout does not break deliveries;
 * rotate or explicitly backfill those rows to complete at-rest encryption. */
export function sealWebhookSecret(plaintext: string): string {
  return `${WEBHOOK_SECRET_CIPHERTEXT_PREFIX}${encryptSecret(plaintext, secretsMasterKey())}`;
}

export function openWebhookSecret(stored: string): string {
  if (!stored.startsWith(WEBHOOK_SECRET_CIPHERTEXT_PREFIX)) return stored;
  return decryptSecret(stored.slice(WEBHOOK_SECRET_CIPHERTEXT_PREFIX.length), secretsMasterKey());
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

// ---- The master key, in one place (added 2026-10-19) -----------------------
//
// Every consumer of the vault resolved the key its own way: the Nigerian provider
// configs, WhatsApp/Telegram, the SMM panel and the gift-card marketplace all
// used `SECRETS_MASTER_KEY ?? JWT_ACCESS_SECRET` and failed closed, while the
// `POST /secrets` write path read `SECRET_MASTER_KEY` with a hardcoded
// `'default-dev-key-CHANGE-IN-PROD'` fallback. A credential saved through that
// endpoint was therefore encrypted with a key nobody could decrypt with — and
// in a misconfigured deployment it was encrypted with a value an attacker can
// guess. One function, one order, no known-key fallback: an unset vault key has
// to fail loudly rather than silently "work".

/**
 * The key used to encrypt and decrypt every `secret_entries` row.
 * `SECRETS_MASTER_KEY` is canonical; `JWT_ACCESS_SECRET` stays as the fallback
 * the existing consumers already accept, so installs that rely on it keep
 * working. Throws `SECRETS_KEY_MISSING` rather than falling back to a constant.
 */
export function secretsMasterKey(env: NodeJS.ProcessEnv = process.env): string {
  const key = env.SECRETS_MASTER_KEY || env.JWT_ACCESS_SECRET;
  if (!key) {
    throw createError(
      500,
      'SECRETS_KEY_MISSING',
      'SECRETS_MASTER_KEY (or JWT_ACCESS_SECRET) must be configured before secrets can be stored or read'
    );
  }
  return key;
}

/** Last four characters — enough to tell two keys apart, never enough to use one. */
export function maskedTail(plaintext: string): string {
  const tail = plaintext.trim().slice(-4);
  return tail ? `••••${tail}` : '••••';
}

/**
 * What the vault holds for a set of keys, without ever returning a secret:
 * presence, activation, rotation state, and whether the stored ciphertext
 * actually decrypts under the current master key. That last flag is what makes
 * a key written before the master-key fix visible instead of silently dead.
 */
export interface SecretDescriptor {
  key: string;
  category: string;
  description: string | null;
  isActive: boolean;
  rotationDays: number | null;
  lastRotated: Date | null;
  rotationDue: boolean;
  updatedAt: Date;
  /** Ciphertext decrypts under the current master key. */
  readable: boolean;
  /** `••••1a2b`, or null when absent or unreadable. */
  masked: string | null;
}

export async function describeSecrets(keys: string[], now = new Date()): Promise<Map<string, SecretDescriptor>> {
  const out = new Map<string, SecretDescriptor>();
  if (keys.length === 0) return out;
  const rows = await prisma.secretEntry.findMany({ where: { key: { in: keys } } });
  // A read path must not 500 because the vault key is missing — the overview
  // reports `readable: false` and the write path is the one that fails loudly.
  let masterKey: string | null = null;
  try {
    masterKey = secretsMasterKey();
  } catch {
    masterKey = null;
  }
  for (const row of rows) {
    let readable = false;
    let masked: string | null = null;
    if (masterKey) {
      try {
        masked = maskedTail(decryptSecret(row.encrypted_value, masterKey));
        readable = true;
      } catch {
        readable = false;
      }
    }
    out.set(row.key, {
      key: row.key,
      category: row.category,
      description: row.description,
      isActive: row.is_active,
      rotationDays: row.rotation_days,
      lastRotated: row.last_rotated,
      rotationDue: row.rotation_days != null && rotationDue(row.last_rotated, row.rotation_days, now),
      updatedAt: row.updated_at,
      readable,
      masked,
    });
  }
  return out;
}

/** Enable or disable a stored secret without destroying it. */
export async function setActiveSecret(key: string, isActive: boolean) {
  return withTenantContext(getServiceContext('secretsKeyManagement.service'), async (dbtx) => {
    const result = await dbtx.secretEntry.updateMany({ where: { key }, data: { is_active: isActive } });
    if (result.count === 0) throw createError(404, 'SECRET_NOT_FOUND', `No secret is stored under ${key}`);
    return { key, isActive };
  });
}

/**
 * Retire a secret. Soft by default: `is_active = false` leaves the row (and the
 * audit trail's ability to explain a past action) intact while every consumer
 * that filters on `is_active: true` stops using it. `hard` removes the row and
 * is the only path that can, so it must be an explicit choice.
 */
export async function removeSecret(key: string, opts: { hard?: boolean } = {}) {
  return withTenantContext(getServiceContext('secretsKeyManagement.service'), async (dbtx) => {
    if (opts.hard) {
      const deleted = await dbtx.secretEntry.deleteMany({ where: { key } });
      if (deleted.count === 0) throw createError(404, 'SECRET_NOT_FOUND', `No secret is stored under ${key}`);
      return { key, removed: true as const, hard: true };
    }
    const updated = await dbtx.secretEntry.updateMany({ where: { key }, data: { is_active: false } });
    if (updated.count === 0) throw createError(404, 'SECRET_NOT_FOUND', `No secret is stored under ${key}`);
    return { key, removed: false as const, hard: false };
  });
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
