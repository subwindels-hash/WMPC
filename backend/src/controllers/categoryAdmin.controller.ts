/**
 * Super Admin category management.
 *
 * The storefront reads categories from `GET /products/categories`; these
 * endpoints are the write side an operator uses to run the catalogue — add a
 * department, subcategory or unlimited child categories, rename them, replace
 * their artwork and banner, re-order them, retire them, edit their SEO copy,
 * and re-apply the canonical 31-department catalogue after a change.
 *
 * Nothing here hard-deletes. `DELETE` retires a row (`is_active = false`) and
 * re-parents its children, so products and vendor listings that already point
 * at a category keep their relationship and can be re-pointed deliberately.
 */
import { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { z } from 'zod';
import * as categoryCatalogueService from '../services/categoryCatalogue.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { optionalImageReferenceSchema } from '../utils/imageReference.js';
import { env } from '../config/env.js';
import { getStorageDir } from '../middleware/upload.middleware.js';
import { CATEGORY_CARD_DIMENSIONS, CATEGORY_BANNER_DIMENSIONS, CATEGORY_CATALOGUE } from '../data/productCategoryCatalogue.js';

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

/** Admin writes use camelCase (the platform's API convention); the table is snake_case. */
const adminCategorySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use a lowercase hyphenated slug').optional(),
  description: optionalText(1000),
  imageUrl: optionalImageReferenceSchema,
  imageAlt: optionalText(300),
  bannerUrl: optionalImageReferenceSchema,
  bannerAlt: optionalText(300),
  icon: optionalText(16),
  parentId: z.number().int().positive().nullable().optional(),
  sortOrder: z.number().int().min(0).max(1_000_000).optional(),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
  seoTitle: optionalText(120),
  seoDescription: optionalText(320),
});

const createCategorySchema = adminCategorySchema.extend({ name: z.string().trim().min(2).max(120) });

const reorderSchema = z.object({
  /** Category ids in the new display order. */
  orderedIds: z.array(z.number().int().positive()).min(1).max(2000),
});

const syncSchema = z.object({
  /** `fill` keeps operator edits and only adds what is missing; `force` rewrites catalogue-owned columns. */
  mode: z.enum(['fill', 'force']).default('fill'),
});

function toServiceInput(input: z.infer<typeof adminCategorySchema>) {
  return {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.slug !== undefined ? { slug: input.slug } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.imageUrl !== undefined ? { image_url: input.imageUrl } : {}),
    ...(input.imageAlt !== undefined ? { image_alt: input.imageAlt } : {}),
    ...(input.bannerUrl !== undefined ? { banner_url: input.bannerUrl } : {}),
    ...(input.bannerAlt !== undefined ? { banner_alt: input.bannerAlt } : {}),
    ...(input.icon !== undefined ? { icon: input.icon } : {}),
    ...(input.parentId !== undefined ? { parent_id: input.parentId } : {}),
    ...(input.sortOrder !== undefined ? { sort_order: input.sortOrder } : {}),
    ...(input.isFeatured !== undefined ? { is_featured: input.isFeatured } : {}),
    ...(input.isActive !== undefined ? { is_active: input.isActive } : {}),
    ...(input.seoTitle !== undefined ? { seo_title: input.seoTitle } : {}),
    ...(input.seoDescription !== undefined ? { seo_description: input.seoDescription } : {}),
  };
}

function categoryIdParam(req: Request): number {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) throw createError(400, 'INVALID_CATEGORY_ID', 'A valid category id is required');
  return id;
}

/**
 * Re-encode an uploaded artwork file to the catalogue's WebP presentation size.
 *
 * Category tiles are rendered at a fixed 4:3 ratio and banners at 8:3, so an
 * operator's 4000×3000 phone photo would otherwise be served as a multi-megabyte
 * original. Local-disk storage is rewritten in place; on S3 the verified
 * original is kept and the Next.js image optimizer (AVIF → WebP, tuned
 * breakpoints, 24h cache) produces the derivatives at delivery time.
 */
async function optimizeStoredArtwork(
  filename: string,
  kind: 'card' | 'banner',
): Promise<{ url: string; optimized: boolean; width: number; height: number; bytes: number }> {
  const dimensions = kind === 'banner' ? CATEGORY_BANNER_DIMENSIONS : CATEGORY_CARD_DIMENSIONS;
  if (env.STORAGE_PROVIDER === 's3') {
    return { url: `/uploads/${filename}`, optimized: false, width: dimensions.width, height: dimensions.height, bytes: 0 };
  }
  const filePath = path.join(getStorageDir(), filename);
  if (!fs.existsSync(filePath)) {
    return { url: `/uploads/${filename}`, optimized: false, width: dimensions.width, height: dimensions.height, bytes: 0 };
  }
  try {
    const webp = await sharp(filePath)
      .rotate() // honour EXIF orientation before cropping, never after
      .resize(dimensions.width, dimensions.height, { fit: 'cover', position: sharp.strategy.entropy })
      .webp({ quality: kind === 'banner' ? 74 : 78 })
      .toBuffer();
    const webpName = `${path.parse(filename).name}.webp`;
    await fs.promises.writeFile(path.join(getStorageDir(), webpName), webp);
    await fs.promises.unlink(filePath).catch(() => undefined);
    return { url: `/uploads/${webpName}`, optimized: true, width: dimensions.width, height: dimensions.height, bytes: webp.length };
  } catch {
    // A file that survives verification but cannot be re-encoded is still a
    // valid image; serve the stored original rather than failing the upload.
    return { url: `/uploads/${filename}`, optimized: false, width: dimensions.width, height: dimensions.height, bytes: 0 };
  }
}

export async function listCategoriesForAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      search: z.string().trim().max(120).optional(),
      level: z.coerce.number().int().min(1).max(3).optional(),
      parentId: z.coerce.number().int().positive().optional(),
      includeInactive: z.enum(['true', 'false']).default('true'),
    }).parse(req.query);
    const rows = await categoryCatalogueService.listAllCategoriesForAdmin({
      ...(query.search ? { search: query.search } : {}),
      ...(query.level ? { level: query.level } : {}),
      ...(query.parentId ? { parentId: query.parentId } : {}),
      includeInactive: query.includeInactive === 'true',
    });
    successResponse(res, rows);
  } catch (error) {
    next(error);
  }
}

export async function createCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const input = createCategorySchema.parse(req.body);
    const created = await categoryCatalogueService.createCatalogueCategory(toServiceInput(input) as never);
    successResponse(res, created, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const id = categoryIdParam(req);
    const input = adminCategorySchema.parse(req.body);
    const updated = await categoryCatalogueService.updateCatalogueCategory(id, toServiceInput(input));
    successResponse(res, updated);
  } catch (error) {
    next(error);
  }
}

/** Retire a category (soft delete) and re-parent its children. */
export async function deactivateCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const id = categoryIdParam(req);
    const query = z.object({ reparentChildren: z.enum(['true', 'false']).default('true') }).parse(req.query);
    const updated = await categoryCatalogueService.deactivateCatalogueCategory(id, { reparentChildren: query.reparentChildren === 'true' });
    successResponse(res, updated);
  } catch (error) {
    next(error);
  }
}

export async function reorderCategories(req: Request, res: Response, next: NextFunction) {
  try {
    const { orderedIds } = reorderSchema.parse(req.body);
    const result = await categoryCatalogueService.reorderCatalogueCategories(orderedIds);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

/**
 * Upload replacement artwork for one category. `?kind=banner` targets the
 * landing-page hero (8:3); the default is the card image (4:3).
 */
export async function uploadCategoryArtwork(req: Request, res: Response, next: NextFunction) {
  try {
    const id = categoryIdParam(req);
    const { kind } = z.object({ kind: z.enum(['card', 'banner']).default('card') }).parse(req.query);
    const file = (req as { file?: { filename?: string } }).file;
    if (!file?.filename) throw createError(400, 'NO_FILE', 'Choose a JPEG, PNG, WebP or AVIF image to upload');

    const artwork = await optimizeStoredArtwork(file.filename, kind);
    const update = kind === 'banner'
      ? { banner_url: artwork.url, ...(req.body?.bannerAlt ? { banner_alt: String(req.body.bannerAlt).slice(0, 300) } : {}) }
      : { image_url: artwork.url, ...(req.body?.imageAlt ? { image_alt: String(req.body.imageAlt).slice(0, 300) } : {}) };

    const updated = await categoryCatalogueService.updateCatalogueCategory(id, update);
    successResponse(res, { ...artwork, kind, category: updated }, 201);
  } catch (error) {
    next(error);
  }
}

/**
 * Re-apply the canonical catalogue. `fill` (default) only creates what is
 * missing and completes empty columns, so operator edits survive; `force`
 * rewrites catalogue-owned columns on every row. Neither mode deletes a row or
 * touches a product's category link.
 */
export async function syncCatalogue(req: Request, res: Response, next: NextFunction) {
  try {
    const { mode } = syncSchema.parse(req.body ?? {});
    const report = await categoryCatalogueService.syncCategoryCatalogue({ mode });
    successResponse(res, report);
  } catch (error) {
    next(error);
  }
}

/** The declared catalogue, for diffing against what is actually in the database. */
export async function getDeclaredCatalogue(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, {
      counts: CATEGORY_CATALOGUE.counts,
      departments: CATEGORY_CATALOGUE.departments.map(department => ({
        name: department.name,
        slug: department.slug,
        order: department.order,
        featured: department.featured,
        image: department.image,
        banner: department.banner,
        subcategories: department.subcategories.map(sub => ({
          name: sub.name,
          slug: sub.slug,
          image: sub.image,
          children: sub.children.map(child => ({ name: child.name, slug: child.slug })),
        })),
      })),
    });
  } catch (error) {
    next(error);
  }
}
