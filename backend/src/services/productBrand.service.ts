import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { catalogPlatformContext } from './storefront.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 14 Step 129 — Product Brands
// Enterprise catalog foundation: brands with slug, logo, description.
// Pure helpers keep business logic testable without DB.
// ============================================================

export function slugifyBrand(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80);
}

export function brandSearchScore(query: string, brandName: string): number {
  const q = query.toLowerCase();
  const n = brandName.toLowerCase();
  if (n === q) return 100;
  if (n.startsWith(q)) return 80;
  if (n.includes(q)) return 50;
  return 0;
}

async function uniqueBrandSlug(name: string): Promise<string> {
  const base = slugifyBrand(name) || 'brand';
  let slug = base;
  let i = 1;
  while (
    await withFreshTenantContext(catalogPlatformContext(), (tx) =>
      tx.productBrand.findUnique({ where: { slug }, select: { id: true } }),
    )
  ) {
    slug = `${base}-${i++}`;
  }
  return slug;
}

export async function createBrand(input: { name: string; description?: string; logoUrl?: string; isActive?: boolean }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productBrand.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!input.name?.trim()) throw createError(400, 'VALIDATION_ERROR', 'Brand name required');
  const slug = await uniqueBrandSlug(input.name);
  return prisma.productBrand.create({
    data: withTenantId({
      name: input.name.trim(),
      slug,
      description: input.description,
      logo_url: input.logoUrl,
      is_active: input.isActive ?? true,
    }),
  });
  });}

export async function listBrands(query: { page?: number; limit?: number; search?: string; isActive?: boolean }) {
  const { page, limit, skip } = getPagination(query);
  const where: Record<string, unknown> = {};
  if (query.isActive !== undefined) (where as any).is_active = query.isActive;
  if (query.search) {
    (where as any).name = { contains: query.search, mode: 'insensitive' };
  }
  const [items, total] = await withTenantContext(catalogPlatformContext(), (tx) =>
    Promise.all([
      tx.productBrand.findMany({ where, orderBy: { name: 'asc' }, skip, take: limit }),
      tx.productBrand.count({ where }),
    ]),
  );
  return { items, meta: paginationMeta(page, limit, total) };
}

export async function getBrand(id: number) {
  const brand = await withTenantContext(catalogPlatformContext(), (tx) =>
    tx.productBrand.findUnique({ where: { id }, include: { categories: true } }),
  );
  if (!brand) throw createError(404, 'NOT_FOUND', 'Brand not found');
  return brand;
}

export async function updateBrand(id: number, data: { name?: string; description?: string; logoUrl?: string; isActive?: boolean }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productBrand.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.productBrand.findUnique({ where: { id } });
  if (!existing) throw createError(404, 'NOT_FOUND', 'Brand not found');
  return prisma.productBrand.update({
    where: { id },
    data: {
      ...(data.name ? { name: data.name.trim(), slug: await uniqueBrandSlug(data.name) } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.logoUrl !== undefined ? { logo_url: data.logoUrl } : {}),
      ...(data.isActive !== undefined ? { is_active: data.isActive } : {}),
    },
  });
  });}

export async function deleteBrand(id: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productBrand.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.productBrand.delete({ where: { id } });
  return { deleted: true };
  });}
