import { PrismaClient, ProductStatus } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';

const prisma = new PrismaClient();

// ---- Core product foundation ----
// Minimal but production-grade product CRUD. Session 14 (Step 129) extends this
// into the polymorphic Unified Commerce Product Engine; this session's features
// (reviews, wishlist, affiliate, events, analytics, search) all hang off it.

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
}

async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name) || 'product';
  let slug = base;
  let i = 1;
  while (await prisma.product.findUnique({ where: { slug } })) {
    slug = `${base}-${i++}`;
  }
  return slug;
}

export interface CreateProductInput {
  vendorId: number;
  name: string;
  description?: string;
  price: number;
  categoryId?: number;
  stock?: number;
  images?: string[];
  tags?: string[];
  status?: ProductStatus;
}

export async function createProduct(input: CreateProductInput) {
  const vendor = await prisma.user.findFirst({
    where: { id: input.vendorId, role: { name: 'VENDOR' } },
  });
  if (!vendor) throw createError(403, 'NOT_VENDOR', 'Only vendors can create products');

  if (input.categoryId) {
    const category = await prisma.productCategory.findUnique({ where: { id: input.categoryId } });
    if (!category) throw createError(400, 'INVALID_CATEGORY', 'Category does not exist');
  }

  return prisma.product.create({
    data: {
      vendor_id: input.vendorId,
      name: input.name,
      slug: await uniqueSlug(input.name),
      description: input.description,
      price: input.price,
      category_id: input.categoryId,
      stock: input.stock ?? 0,
      images: input.images ? { images: input.images } : undefined,
      tags: input.tags ?? [],
      status: input.status ?? 'ACTIVE',
    },
  });
}

export async function updateProduct(productId: number, vendorId: number, data: Partial<CreateProductInput>) {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
  if (product.vendor_id !== vendorId) {
    throw createError(403, 'FORBIDDEN', 'You can only manage your own products');
  }
  return prisma.product.update({
    where: { id: productId },
    data: {
      ...(data.name ? { name: data.name, slug: await uniqueSlug(data.name) } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.price !== undefined ? { price: data.price } : {}),
      ...(data.categoryId !== undefined ? { category_id: data.categoryId } : {}),
      ...(data.stock !== undefined ? { stock: data.stock } : {}),
      ...(data.tags !== undefined ? { tags: data.tags } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
    },
  });
}

export async function deleteProduct(productId: number, vendorId: number) {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
  if (product.vendor_id !== vendorId) {
    throw createError(403, 'FORBIDDEN', 'You can only manage your own products');
  }
  await prisma.product.update({ where: { id: productId }, data: { status: 'INACTIVE' } });
  return { deleted: true };
}

export async function getProduct(productId: number, includeInactive = false) {
  const product = await prisma.product.findFirst({
    where: { id: productId, ...(includeInactive ? {} : { status: 'ACTIVE' }) },
    include: {
      vendor: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true, is_verified: true, logo_url: true } } } },
      category: { select: { id: true, name: true, slug: true } },
    },
  });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
  return product;
}

export async function listProducts(query: {
  page?: number;
  limit?: number;
  categoryId?: number;
  vendorId?: number;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  tags?: string[];
}) {
  const { page, limit, skip } = getPagination(query);

  const where: Record<string, unknown> = { status: 'ACTIVE' };
  if (query.categoryId) where.category_id = query.categoryId;
  if (query.vendorId) where.vendor_id = query.vendorId;
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.price = {
      ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
    };
  }
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
      { tags: { has: query.search } },
    ];
  }
  if (query.tags?.length) {
    where.tags = { hasEvery: query.tags };
  }

  const [items, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, name: true, slug: true } },
        vendor: { select: { id: true, vendor_profile: { select: { business_name: true } } } },
      },
      orderBy: [{ average_rating: 'desc' }, { sales_count: 'desc' }, { created_at: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.product.count({ where }),
  ]);

  return { items, meta: paginationMeta(page, limit, total) };
}

// ---- Categories ----

export async function listCategories() {
  return prisma.productCategory.findMany({
    where: { is_active: true },
    orderBy: { name: 'asc' },
    include: { children: { where: { is_active: true } } },
  });
}

export async function createCategory(name: string, parentId?: number) {
  const slug = await uniqueSlug(name);
  return prisma.productCategory.create({
    data: { name, slug, parent_id: parentId },
  });
}
