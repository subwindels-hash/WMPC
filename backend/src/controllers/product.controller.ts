import { localizePricedItems, markPerVisitor } from '../localization/displayPayload.js';
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as productService from '../services/product.service.js';
import { listProductOffers } from '../services/productOffers.service.js';
import { enrichProductReactions } from '../services/productReaction.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from '../services/adminAudit.service.js';
import { variantOptionsSchema } from '../utils/variantOptions.js';
import { PUBLIC_CACHE_POLICIES, handleConditionalGet, setPublicCache, weakEtagFor } from '../middleware/httpCache.middleware.js';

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
  department: z.enum(['marketplace', 'food', 'services', 'all']).optional(),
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
    const enriched = await enrichProductReactions([product], req.user?.userId ?? null);
    // Currency isolation: a visitor priced in another currency gets a
    // `displayPrice` already converted server-side, and the response becomes
    // private so a shared cache can never replay it to another country. Keep
    // the enriched collection intact here — localizePricedItems expects an
    // array even though this endpoint returns one product.
    const localized = await localizePricedItems(req, enriched as never);
    if (localized.perVisitor) {
      markPerVisitor(res);
      return successResponse(res, localized.items[0]);
    }
    // Anonymous product detail can be browser/CDN-cached (30s fresh, 90s
    // stale-while-revalidate) plus ETag conditional 304. Authenticated
    // views stay no-store so per-user enrichments (isLiked) never leak
    // across accounts.
    if (!req.user) {
      const body = { success: true, data: localized.items[0] };
      const etag = weakEtagFor(body);
      if (handleConditionalGet(req, res, etag)) return;
      setPublicCache(res, { ...PUBLIC_CACHE_POLICIES.productDetail, etag });
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    successResponse(res, localized.items[0]);
  } catch (error) {
    next(error);
  }
}

/**
 * Other sellers' listings of the same product (GTIN or brand + model match).
 * Prices and stock change minute to minute, so the response is never shared-cached.
 */
export async function getProductOffers(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = Number(req.params.id);
    if (!Number.isSafeInteger(productId) || productId <= 0) throw createError(400, 'INVALID_ID', 'Invalid product id');
    const offers = await listProductOffers(productId);
    res.setHeader('Cache-Control', 'no-cache');
    successResponse(res, offers);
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
    const enriched = await enrichProductReactions(result.items, req.user?.userId ?? null);
    const localized = await localizePricedItems(req, enriched as never);
    if (localized.perVisitor) {
      markPerVisitor(res);
      return successResponse(res, localized.items, 200, result.meta);
    }
    if (!req.user) {
      const body = { success: true, data: localized.items, meta: result.meta };
      const etag = weakEtagFor(body);
      if (handleConditionalGet(req, res, etag)) return;
      setPublicCache(res, { ...PUBLIC_CACHE_POLICIES.productList, etag });
    } else {
      res.setHeader('Cache-Control', 'private, no-store');
    }
    successResponse(res, localized.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function listCategories(req: Request, res: Response, next: NextFunction) {
  try {
    const departmentParam = typeof req.query.department === 'string'
      && ['marketplace', 'food', 'services', 'all'].includes(req.query.department)
      ? req.query.department
      : undefined;
    const categories = await productService.listCategories(departmentParam);
    // Category tree changes rarely — 5 min fresh + ETag 304 saves
    // re-downloading the same tree on every navigation.
    {
      const body = { success: true, data: categories };
      const etag = weakEtagFor(body);
      if (handleConditionalGet(req, res, etag)) return;
      setPublicCache(res, { ...PUBLIC_CACHE_POLICIES.categories, etag });
    }
    successResponse(res, categories);
  } catch (error) {
    next(error);
  }
}

const categoryIconSchema = z.enum(['📦', '📱', '💻', '👕', '👟', '👜', '⌚', '💄', '🛋️', '🍳', '🔌', '🛒', '🧸', '⚽', '💊', '🚙', '📚', '🎨', '🏭', '🌱', '🐶', '🎵', '🎧', '🛠️', '🍲', '🏠', '✈️', '👶', '🛡️', '🎁', '☀️', '📿']).nullable();

export async function createCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ name: z.string().trim().min(2).max(120), parentId: z.number().int().positive().optional(), icon: categoryIconSchema.optional() }).strict().parse(req.body);
    const category = await productService.createCategory(data.name, data.parentId, data.icon);
    await recordAdminAudit(req.user?.userId, 'product_category_create', 'product_category', category.id, { name: category.name, parentId: category.parent_id, icon: category.icon });
    successResponse(res, category, 201);
  } catch (error) {
    next(error);
  }
}

export async function listManagedCategories(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await productService.listManagedCategories()); } catch (error) { next(error); }
}

export async function updateCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const data = z.object({ name: z.string().trim().min(2).max(120).optional(), parentId: z.number().int().positive().nullable().optional(), isActive: z.boolean().optional(), icon: categoryIconSchema.optional() }).strict().refine(value => Object.keys(value).length > 0).parse(req.body);
    const category = await productService.updateCategory(id, data);
    await recordAdminAudit(req.user?.userId, 'product_category_update', 'product_category', id, { changes: data });
    successResponse(res, category);
  } catch (error) { next(error); }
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

export async function compareProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const raw = typeof req.query.ids === 'string' ? req.query.ids : '';
    const ids = raw
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isSafeInteger(n) && n > 0)
      .slice(0, 4);
    const items = await productService.compareProducts(ids);
    const localized = await localizePricedItems(req, items as never);
    if (localized.perVisitor) markPerVisitor(res);
    res.setHeader('Cache-Control', 'no-cache');
    successResponse(res, localized.items);
  } catch (error) {
    next(error);
  }
}

export async function getSavedComparison(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await productService.getSavedComparison(req.user.userId);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function addSavedComparison(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { productId } = z.object({ productId: z.number().int().positive() }).parse(req.body);
    const result = await productService.addSavedComparison(req.user.userId, productId);
    successResponse(res, result, 201);
  } catch (error) {
    next(error);
  }
}

export async function removeSavedComparison(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const productId = z.coerce.number().int().positive().parse(req.params.productId);
    const result = await productService.removeSavedComparison(req.user.userId, productId);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function listProductQuestions(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = z.coerce.number().int().positive().parse(req.params.id);
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const items = await productService.listProductQuestions(productId, search);
    res.setHeader('Cache-Control', 'no-cache');
    successResponse(res, items);
  } catch (error) {
    next(error);
  }
}

export async function askProductQuestion(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const productId = z.coerce.number().int().positive().parse(req.params.id);
    const { question } = z.object({ question: z.string().trim().min(5).max(1000) }).parse(req.body);
    const created = await productService.askProductQuestion(productId, req.user.userId, question);
    successResponse(res, created, 201);
  } catch (error) {
    next(error);
  }
}

export async function answerProductQuestion(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const productId = z.coerce.number().int().positive().parse(req.params.id);
    const questionId = z.coerce.number().int().positive().parse(req.params.questionId);
    const { answer } = z.object({ answer: z.string().trim().min(2).max(2000) }).parse(req.body);
    const updated = await productService.answerProductQuestion(
      productId,
      questionId,
      req.user.userId,
      req.user.roleName,
      answer,
    );
    successResponse(res, updated, 201);
  } catch (error) {
    next(error);
  }
}

