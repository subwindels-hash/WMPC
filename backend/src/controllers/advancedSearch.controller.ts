import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as semanticSearch from '../services/semanticSearch.service.js';
import * as similarProductsService from '../services/similarProducts.service.js';
import * as frequentlyPurchased from '../services/frequentlyPurchased.service.js';
import * as relatedProductsService from '../services/relatedProducts.service.js';
import * as searchMetadataService from '../services/searchMetadata.service.js';
import * as personalizedSearch from '../services/personalizedSearch.service.js';
import * as searchService from '../services/search.service.js';
import { successResponse } from '../utils/response.js';
import { withTenantContext } from '../config/database.js';

// ---- Semantic / Natural-Language Search ----

export async function semanticSearchHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { q, limit } = z.object({
      q: z.string().max(500),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    }).parse(req.query);

    const results = await semanticSearch.searchByEmbedding(q, { limit });
    const ids = results.map((r) => r.productId);
    if (ids.length === 0) {
      return successResponse(res, { items: [], query: q, mode: 'semantic' });
    }

    const ctx = searchService.searchPlatformContext();
    const products = await withTenantContext(ctx, async (dbtx) => {
      return dbtx.product.findMany({
        where: { id: { in: ids }, status: 'ACTIVE' },
        include: {
          category: { select: { id: true, name: true } },
          vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true } } } },
        },
      });
    });

    const scoreMap = new Map(results.map((r) => [r.productId, r.score]));
    products.sort((a: any, b: any) => (scoreMap.get(b.id) ?? 0) - (scoreMap.get(a.id) ?? 0));

    successResponse(res, {
      items: products,
      query: q,
      mode: 'semantic',
      scores: results.map((r) => ({ productId: r.productId, score: r.score })),
    });
  } catch (e) { next(e); }
}

// ---- Similar Products ----

export async function getSimilarProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = z.number().parse(Number(req.params.productId));
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const results = await similarProductsService.findSimilarByAttributes(productId, { limit });
    successResponse(res, { items: results });
  } catch (e) { next(e); }
}

// ---- Frequently Purchased Together ----

export async function getFrequentlyPurchased(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = z.number().parse(Number(req.params.productId));
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const results = await frequentlyPurchased.findFrequentlyPurchasedWith(productId, { limit });
    successResponse(res, { items: results });
  } catch (e) { next(e); }
}

// ---- Related Products ----

export async function getRelatedProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = z.number().parse(Number(req.params.productId));
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const relationType = typeof req.query.type === 'string' ? req.query.type as any : undefined;
    const results = await relatedProductsService.getRelatedProducts(productId, { limit, relationType });
    successResponse(res, { items: results });
  } catch (e) { next(e); }
}

export async function createRelatedProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      productId: z.number(),
      relatedProductId: z.number(),
      relationType: z.enum(['UPSELL', 'CROSS_SELL', 'ACCESSORY', 'ALTERNATIVE', 'COMPLEMENT']),
      isManual: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await relatedProductsService.createRelatedProduct(data), 201);
  } catch (e) { next(e); }
}

export async function removeRelatedProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await relatedProductsService.removeRelatedProduct(id));
  } catch (e) { next(e); }
}

export async function getAllRelatedByType(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = z.number().parse(Number(req.params.productId));
    successResponse(res, await relatedProductsService.getAllRelatedByType(productId));
  } catch (e) { next(e); }
}

// ---- Search Metadata ----

export async function getSearchMetadata(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = z.number().parse(Number(req.params.productId));
    successResponse(res, await searchMetadataService.getSearchMetadata(productId));
  } catch (e) { next(e); }
}

export async function updateSearchMetadata(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = z.number().parse(Number(req.params.productId));
    const schema = z.object({
      searchKeywords: z.array(z.string()).optional(),
      alternativeNames: z.array(z.string()).optional(),
      boostScore: z.number().int().min(0).max(100).optional(),
      searchVisible: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await searchMetadataService.updateSearchMetadata(productId, data));
  } catch (e) { next(e); }
}

// ---- Personalized Search ----

export async function personalizedSearchHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user!.userId;
    const { q, limit } = z.object({
      q: z.string().max(200).optional().default(''),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    }).parse(req.query);

    const searchResult = await searchService.searchProducts({
      q: q || undefined,
      limit: limit ?? 48,
    });

    const enriched = await personalizedSearch.personalizeResults(userId, searchResult.items, q);

    successResponse(res, enriched.items, 200, {
      ...(searchResult as any).meta,
      personalized: enriched.personalized,
    });
  } catch (e) { next(e); }
}

// ---- Background Jobs ----

export async function reindexAllEmbeddings(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await semanticSearch.reindexAllEmbeddings();
    successResponse(res, result);
  } catch (e) { next(e); }
}

export async function recalcAllSimilar(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await similarProductsService.recalcAllSimilarProducts();
    successResponse(res, result);
  } catch (e) { next(e); }
}

export async function recalcAllFreqPurchased(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await frequentlyPurchased.recalcAllFrequentlyPurchased();
    successResponse(res, result);
  } catch (e) { next(e); }
}