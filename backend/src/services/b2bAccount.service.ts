import { PrismaClient } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// B2B Account Module
// ============================================================

/**
 * Create a new B2B Account
 */
export async function createB2BAccount(input: {
  companyName: string;
  regNumber?: string;
  contactEmail: string;
  contactPhone?: string;
  creditLimit?: number;
  paymentTerms?: string;
  status?: string;
  ownerId: number;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2bAccount.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BAccount.create({
    data: withTenantId({
      company_name: input.companyName,
      reg_number: input.regNumber,
      contact_email: input.contactEmail,
      contact_phone: input.contactPhone,
      credit_limit: input.creditLimit || 0.00,
      payment_terms: input.paymentTerms || 'NET_30',
      status: input.status || 'PENDING',
      owner_id: input.ownerId,
    }),
  });
  });}

/**
 * List all B2B Accounts
 */
export async function listB2BAccounts(
  status?: string,
  ownerId?: number,
  search?: string
) {
  return prisma.b2BAccount.findMany({
    where: {
      status: status,
      owner_id: ownerId,
      OR: search ? [
        { company_name: { contains: search, mode: 'insensitive' } },
        { reg_number: { contains: search, mode: 'insensitive' } },
        { contact_email: { contains: search, mode: 'insensitive' } },
      ] : undefined,
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific B2B Account
 */
export async function getB2BAccount(id: number) {
  return prisma.b2BAccount.findUnique({
    where: { id },
  });
}

/**
 * Get B2B Account by registration number
 */
export async function getB2BAccountByRegNumber(regNumber: string) {
  return prisma.b2BAccount.findUnique({
    where: { reg_number: regNumber },
  });
}

/**
 * Get B2B Accounts by owner
 */
export async function getB2BAccountsByOwner(ownerId: number) {
  return prisma.b2BAccount.findMany({
    where: { owner_id: ownerId },
    orderBy: { created_at: 'desc' },
  });
}

/**
 * Update a B2B Account
 */
export async function updateB2BAccount(
  id: number,
  input: {
    companyName?: string;
    regNumber?: string;
    contactEmail?: string;
    contactPhone?: string;
    creditLimit?: number;
    paymentTerms?: string;
    status?: string;
    ownerId?: number;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2bAccount.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.companyName !== undefined) data.company_name = input.companyName;
  if (input.regNumber !== undefined) data.reg_number = input.regNumber;
  if (input.contactEmail !== undefined) data.contact_email = input.contactEmail;
  if (input.contactPhone !== undefined) data.contact_phone = input.contactPhone;
  if (input.creditLimit !== undefined) data.credit_limit = input.creditLimit;
  if (input.paymentTerms !== undefined) data.payment_terms = input.paymentTerms;
  if (input.status !== undefined) data.status = input.status;
  if (input.ownerId !== undefined) data.owner_id = input.ownerId;

  return prisma.b2BAccount.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete a B2B Account
 */
export async function deleteB2BAccount(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2bAccount.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BAccount.delete({
    where: { id },
  });
  });}

/**
 * Approve a B2B Account
 */
export async function approveB2BAccount(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2bAccount.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BAccount.update({
    where: { id },
    data: {
      status: 'APPROVED',
    },
  });
  });}

/**
 * Suspend a B2B Account
 */
export async function suspendB2BAccount(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2bAccount.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BAccount.update({
    where: { id },
    data: {
      status: 'SUSPENDED',
    },
  });
  });}

/**
 * Update credit limit for a B2B Account
 */
export async function updateCreditLimit(id: number, creditLimit: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2bAccount.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BAccount.update({
    where: { id },
    data: {
      credit_limit: creditLimit,
    },
  });
  });}
