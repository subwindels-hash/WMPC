import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as productService from '../services/product.service.js';
import { enrichProductReactions } from '../services/productReaction.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { variantOptionsSchema } from '../utils/variantOptions.js';

// A product photo/video is either a full http(s) link or a file the upload endpoint stored (/uploads/...).
const mediaUrl = z.string().max(2048).refine(
  (value) => value.startsWith('/uploads/') || z.string().url().safeParse(value).success,
  'Enter a full http or https link',
);

const createProductSchema = z.object({
  name: z.string().min(2).max(200),
  description: z.string().max(5000).optional(),
  price: z.number().positive(),
  /** Listing currency (ISO 4217). Converted to the platform default server-side. */
  currency: z.string().regex(/^[A-Za-z]{3}$/, 'Use a 3-letter ISO currency code').optional(),
  categoryId: z.number().int().optional(),
  stock: z.number().int().min(0).optional(),
  images: z.array(mediaUrl).max(20).optional(),
  videos: z.array(mediaUrl).max(5).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  productType: z.enum(['PHYSICAL', 'DIGITAL', 'EVENT_TICKET', 'SUBSCRIPTION', 'SERVICE', 'COURSE', 'BOOKING', 'BUNDLE', 'MEMBERSHIP', 'STREAM', 'INSTALLMENT', 'COMMUNITY', 'ANIMAL']).optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'INACTIVE', 'OUT_OF_STOCK', 'PENDING_REVIEW', 'REJECTED', 'SUSPENDED', 'SOLD', 'EXPIRED', 'PUBLISHED', 'FEATURED', 'ARCHIVED']).optional(),
  variantOptions: variantOptionsSchema.nullable().optional(),
});

const updateProductSchema = createProductSchema.partial();

const listSchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  categoryId: z.coerce.number().int().optional(),
  vendorId: z.coerce.number().int().optional(),
  search: z.string().optional(),
  minPrice: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
  tags: z.string().optional(),
  productType: z.string().optional(),
  animalCategory: z.string().optional(),
  species: z.string().optional(),
  breed: z.string().optional(),
  sex: z.string().optional(),
});

export async function createProduct(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createProductSchema.parse(req.body);
    const product = await productService.createProduct({ ...data, vendorId: req.user.userId });
    successResponse(res, product, 201);
  } catch (error) {
    next(error);
  }
}

/** Accepts one product image or video (already stored by the upload middleware) and returns its URL. */
export async function uploadProductMedia(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const file = (req as { file?: { filename?: string; mimetype?: string } }).file;
    if (!file?.filename) throw createError(400, 'NO_FILE', 'Choose an image or video file');
    const mime = file.mimetype ?? '';
    if (!/^(image|video)\//.test(mime)) throw createError(400, 'UNSUPPORTED_MEDIA', 'Only image and video files can be added to a product');
    successResponse(res, { url: `/uploads/${file.filename}`, kind: mime.startsWith('video/') ? 'video' : 'image' }, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateProduct(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = updateProductSchema.parse(req.body);
    const product = await productService.updateProduct(Number(req.params.id), req.user.userId, data);
    successResponse(res, product);
  } catch (error) {
    next(error);
  }
}

export async function deleteProduct(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await productService.deleteProduct(Number(req.params.id), req.user.userId);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function getProduct(req: Request, res: Response, next: NextFunction) {
  try {
    // Session 11 — location-based pricing display: the client may pass its
    // stored location (countryId/stateId/cityId, from the LocationSelector)
    // so the product payload carries the effective region price.
    const customerLocation = req.query.countryId
      ? {
          countryId: Number(req.query.countryId),
          stateId: req.query.stateId ? Number(req.query.stateId) : null,
          cityId: req.query.cityId ? Number(req.query.cityId) : null,
        }
      : null;
    const product = await productService.getProduct(Number(req.params.id), false, customerLocation);
    res.setHeader('Cache-Control', 'private, no-store');
    const [withReactions] = await enrichProductReactions([product], req.user?.userId ?? null);
    successResponse(res, withReactions);
  } catch (error) {
    next(error);
  }
}

export async function listProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const query = listSchema.parse(req.query);
    const result = await productService.listProducts({
      ...query,
      tags: query.tags?.split(',').filter(Boolean),
    } as never);
    res.setHeader('Cache-Control', 'private, no-store');
    successResponse(res, await enrichProductReactions(result.items, req.user?.userId ?? null), 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function listCategories(req: Request, res: Response, next: NextFunction) {
  try {
    // Depth controls the payload the surface actually renders: the homepage
    // rail needs departments only, the mega-menu needs two tiers, and the
    // product filter needs the full three-tier tree. All three are trimmed
    // from one cached read, never re-queried.
    const query = z.object({
      depth: z.coerce.number().int().min(1).max(3).default(2),
      featured: z.enum(['true', 'false', '1', '0']).optional(),
    }).parse(req.query);
    const categories = await productService.listCategories({
      depth: query.depth as 1 | 2 | 3,
      featured: query.featured === 'true' || query.featured === '1',
    });
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    successResponse(res, categories);
  } catch (error) {
    next(error);
  }
}

/** Category landing page payload: breadcrumbs, children, related categories. */
export async function getCategoryBySlug(req: Request, res: Response, next: NextFunction) {
  try {
    const slug = String(req.params.slug ?? '').trim().toLowerCase();
    if (!slug || slug.length > 80) throw createError(400, 'INVALID_CATEGORY_SLUG', 'A valid category slug is required');
    const landing = await productService.getCategoryLanding(slug);
    if (!landing) throw createError(404, 'CATEGORY_NOT_FOUND', 'That category is not published');
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    successResponse(res, landing);
  } catch (error) {
    next(error);
  }
}

export async function createCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ name: z.string().min(2), parentId: z.number().int().optional() }).parse(req.body);
    const category = await productService.createCategory(data.name, data.parentId);
    successResponse(res, category, 201);
  } catch (error) {
    next(error);
  }
}

// Session 6 follow-up — Bulk CSV product upload (Step 52)
const bulkCsvSchema = z.object({ csv: z.string().min(1) });

export async function bulkUploadCsv(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { csv } = bulkCsvSchema.parse(req.body);
    const parsed = productService.parseProductCsv(csv);
    // Header errors (missing columns) are fatal.
    if (parsed.errors.length === 1 && parsed.rows.length === 0 && parsed.errors[0].row === 0) {
      throw createError(400, 'INVALID_CSV', parsed.errors[0].error);
    }
    const result = await productService.bulkCreateProducts(req.user.userId, parsed.rows);
    successResponse(res, {
      created: result.created,
      failed: result.failed,
      parseErrors: parsed.errors,
    }, result.created > 0 ? 201 : 200);
  } catch (error) {
    next(error);
  }
}
