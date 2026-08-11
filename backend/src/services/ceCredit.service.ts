import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// CE Credit (Continuing Education Credit) Module
// ============================================================

/**
 * Create a new CE Credit
 */
export async function createCeCredit(input: {
  userId: number;
  programId: number;
  credits: number;
  issuedAt?: Date;
  expiresAt?: Date;
}) {
  return prisma.cECredit.create({
    data: withTenantId({
      user_id: input.userId,
      program_id: input.programId,
      credits: input.credits,
      issued_at: input.issuedAt || new Date(),
      expires_at: input.expiresAt,
    }),
  });
}

/**
 * List all CE Credits
 */
export async function listCeCredits(
  userId?: number,
  programId?: number,
  expired?: boolean
) {
  const now = new Date();
  return prisma.cECredit.findMany({
    where: {
      user_id: userId,
      program_id: programId,
      expires_at: expired === true ? { lt: now } : expired === false ? { gt: now } : undefined,
    },
    orderBy: { issued_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific CE Credit
 */
export async function getCeCredit(id: number) {
  return prisma.cECredit.findUnique({
    where: { id },
  });
}

/**
 * Get CE Credits by user and program
 */
export async function getCeCreditsByUserProgram(userId: number, programId: number) {
  return prisma.cECredit.findMany({
    where: {
      user_id: userId,
      program_id: programId,
    },
    orderBy: { issued_at: 'desc' },
  });
}

/**
 * Get total credits for a user
 */
export async function getTotalCreditsByUser(userId: number) {
  const result = await prisma.cECredit.aggregate({
    where: { user_id: userId },
    _sum: { credits: true },
  });
  return result._sum.credits || 0;
}

/**
 * Get total credits by program
 */
export async function getTotalCreditsByProgram(programId: number) {
  const result = await prisma.cECredit.aggregate({
    where: { program_id: programId },
    _sum: { credits: true },
  });
  return result._sum.credits || 0;
}

/**
 * Update a CE Credit
 */
export async function updateCeCredit(
  id: number,
  input: {
    userId?: number;
    programId?: number;
    credits?: number;
    issuedAt?: Date;
    expiresAt?: Date;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.userId !== undefined) data.user_id = input.userId;
  if (input.programId !== undefined) data.program_id = input.programId;
  if (input.credits !== undefined) data.credits = input.credits;
  if (input.issuedAt !== undefined) data.issued_at = input.issuedAt;
  if (input.expiresAt !== undefined) data.expires_at = input.expiresAt;

  return prisma.cECredit.update({
    where: { id },
    data,
  });
}

/**
 * Delete a CE Credit
 */
export async function deleteCeCredit(id: number) {
  return prisma.cECredit.delete({
    where: { id },
  });
}

/**
 * Get expiring credits (within 30 days)
 */
export async function getExpiringCredits() {
  const now = new Date();
  const thirtyDaysLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  
  return prisma.cECredit.findMany({
    where: {
      expires_at: {
        gt: now,
        lt: thirtyDaysLater,
      },
    },
    orderBy: { expires_at: 'asc' },
  });
}

/**
 * Get expired credits
 */
export async function getExpiredCredits() {
  const now = new Date();
  
  return prisma.cECredit.findMany({
    where: {
      expires_at: { lt: now },
    },
    orderBy: { expires_at: 'asc' },
  });
}

/**
 * Extend credit expiration
 */
export async function extendCreditExpiration(id: number, newExpiration: Date) {
  return prisma.cECredit.update({
    where: { id },
    data: {
      expires_at: newExpiration,
    },
  });
}
