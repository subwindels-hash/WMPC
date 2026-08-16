import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 54 (2026-08-12) — Digital identity read posture.
// listCredentials is AUTH by-identity-id (identity id is the
// credential). listVerifiableCredentials is AUTH by-user-id
// (any auth user can pass any userId; userId is the credential).
// Constructed directly (ambient ALS always wins inside
// getServiceContext).
// ------------------------------------------------------------------
export function digitalIdentityPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'digitalIdentity.public',
    requestId: undefined,
  };
}

// ============================================================
// Session 20 Step 182 — Digital Identity & Credential Platform
// Digital customer/vendor/employee/org IDs, digital certificates, verifiable
// credentials (VC), decentralized identity (DID) readiness, credential
// wallets, revocation/expiration, identity federation, trust chains, digital
// badges. Reuses Step 177 verification results + Step 167 certificate logic.
// ============================================================

export function generateDid(userId: number, method = 'wmpc'): string {
  return `did:wmpc:${method}:${crypto.createHash('sha256').update(String(userId) + Date.now()).digest('hex').slice(0, 24)}`;
}

export function credentialStatus(cred: { status: string; expires_at?: Date | null }, now = new Date()): 'VALID' | 'EXPIRED' | 'REVOKED' {
  if (cred.status === 'REVOKED') return 'REVOKED';
  if (cred.expires_at && new Date(cred.expires_at) < now) return 'EXPIRED';
  return cred.status === 'VALID' || cred.status === 'ISSUED' || cred.status === 'VERIFIED' ? 'VALID' : 'REVOKED';
}

export function verifyCredentialProof(proof: Record<string, unknown>, expected: Record<string, unknown>): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  for (const [k, v] of Object.entries(expected)) {
    if (proof[k] !== v) reasons.push(`proof.${k} mismatch`);
  }
  return { valid: reasons.length === 0, reasons };
}

export function trustChainScore(chain: Array<{ depth: number; trust_score: number }>): { score: number; valid: boolean } {
  if (!chain.length) return { score: 0, valid: false };
  const score = Math.round(chain.reduce((a, c) => a + Number(c.trust_score) * Math.pow(0.9, c.depth), 0) / Math.max(1, chain.length));
  return { score: Math.max(0, Math.min(100, score)), valid: chain.every(c => Number(c.trust_score) >= 50) };
}

export function walletScopes(items: Array<{ type: string; status?: string }>): { total: number; valid: number; expiring: number } {
  const now = new Date();
  const valid = items.filter(i => i.status !== 'REVOKED').length;
  const expiring = items.filter(i => i.status === 'EXPIRING').length;
  return { total: items.length, valid, expiring };
}

export function revocationId(): string {
  return `rev_${crypto.randomBytes(8).toString('hex')}`;
}

// ---- Prisma wrappers (existing /commerce-os createIdentity/listIdentities reused) ----

export async function createCredential(identityId: number, credentialType: string, issuer: string, subject: string, expiresAt?: Date, metadata?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalIdentity.service'), async (dbtx) => {
  const prisma = dbtx;

  const identity = await prisma.digitalIdentity.findUnique({ where: { id: identityId } });
  if (!identity) throw createError(404, 'NOT_FOUND', 'Identity not found');
  return prisma.digitalCredential.create({ data: withTenantId({ identity_id: identityId, credential_type: credentialType, issuer, subject, expires_at: expiresAt, metadata: metadata as Prisma.InputJsonValue }) });
  });}

export async function listCredentials(identityId: number) {
  // Module 54 — AUTH by-identity-id (identity id is the credential).
  return withTenantContext(digitalIdentityPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.digitalCredential.findMany({ where: { identity_id: identityId }, orderBy: { created_at: 'desc' } });
  });
}

export async function issueVerifiableCredential(holderUserId: number, type: string, issuer: string, proof?: Record<string, unknown>, expiresAt?: Date) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalIdentity.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.verifiableCredential.create({ data: withTenantId({ holder_user_id: holderUserId, type, issuer, revocation_id: revocationId(), proof: (proof ?? {}) as Prisma.InputJsonValue, expires_at: expiresAt }) });
  });}

export async function listVerifiableCredentials(holderUserId: number) {
  // Module 54 — AUTH by-user-id (userId is the credential; do not use
  // user context or other tenants' VCs 404 for admin/cross-user lookups).
  return withTenantContext(digitalIdentityPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.verifiableCredential.findMany({ where: { holder_user_id: holderUserId }, orderBy: { issued_at: 'desc' } });
  });
}

export async function revokeCredential(credentialId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalIdentity.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.verifiableCredential.update({ where: { id: credentialId }, data: { status: 'REVOKED' } });
  });}

export async function upsertWallet(userId: number, walletType = 'LOCAL') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalIdentity.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.credentialWallet.findUnique({ where: { user_id: userId } });
  if (existing) return prisma.credentialWallet.update({ where: { id: existing.id }, data: { wallet_type: walletType } });
  return prisma.credentialWallet.create({ data: withTenantId({ user_id: userId, wallet_type: walletType }) });
  });}

export async function addTrustChainEntry(root: string, issuer: string, subject: string, depth: number, trustScore: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalIdentity.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.trustChain.create({ data: withTenantId({ root, issuer, subject, depth, trust_score: trustScore }) });
  });}
