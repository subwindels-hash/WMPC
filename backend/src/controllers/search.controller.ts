import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import multer from 'multer';
import * as searchService from '../services/search.service.js';
import * as voiceSearchService from '../services/voiceSearch.service.js';
import * as imageSearchService from '../services/imageSearch.service.js';
import * as analyticsService from '../services/analytics.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const searchSchema = z.object({
  q: z.string().max(200).optional(),
  categoryId: z.coerce.number().int().optional(),
  minPrice: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
  vendorId: z.coerce.number().int().optional(),
  tags: z.string().optional(),
  sort: z.enum(['relevance', 'price_asc', 'price_desc', 'rating', 'newest', 'distance', 'availability']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  lat: z.coerce.number().optional(),
  lng: z.coerce.number().optional(),
  radiusKm: z.coerce.number().optional(),
  // Session 6 Deep Batch 2 (Step 55) — location filter by resolved location
  // IDs (same contract as /storefront/feed; frontend passes the IDs stored by
  // the location selector, never raw coordinates of the device).
  countryId: z.coerce.number().int().optional(),
  stateId: z.coerce.number().int().optional(),
  cityId: z.coerce.number().int().optional(),
  country: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  city: z.string().max(100).optional(),
  // ---- Professional-services discovery (Session 40) ---------------------
  // All optional and additive: an existing caller (`?q=&categoryId=`) gets the
  // exact same product response as before, now with `meta.groups` attached.
  productType: z.string().max(40).optional(),
  serviceCategory: z.string().max(60).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  // Query strings are strings: "0"/"false" must mean false, not Boolean("false").
  verifiedOnly: z.enum(['0', '1', 'true', 'false']).transform((value) => value === '1' || value === 'true').optional(),
  availability: z.enum(['today', 'tomorrow', 'weekend', 'week', 'any']).optional(),
  deliveryMode: z.enum(['REMOTE', 'ONSITE', 'HYBRID']).optional(),
  providerKind: z.enum(['FREELANCER', 'BUSINESS', 'AGENCY']).optional(),
  entityTypes: z.string().max(80).optional(),
});

export async function search(req: Request, res: Response, next: NextFunction) {
  const startedAt = Date.now();
  try {
    const query = searchSchema.parse(req.query);

    // Track the search for trending + recommendations (Step 25 pipeline)
    await analyticsService.trackEvent({
      userId: req.user?.userId ?? null,
      eventType: 'SEARCH',
      metadata: { q: query.q ?? '' },
      ipAddress: req.ip,
    }).catch(() => null);

    // Product ordering only understands the catalogue sorts; service-only sorts
    // (distance/availability) still order the service/provider groups below.
    const productSort = query.sort === 'distance' || query.sort === 'availability' ? 'relevance' : query.sort;
    const result = await searchService.searchProducts({
      ...query,
      sort: productSort,
      tags: query.tags?.split(',').filter(Boolean),
    });

    // ---- Professional-services discovery (Session 40) -------------------
    // The main search bar returns products (above, unchanged) PLUS labelled
    // professional services and providers where they match. Same engine,
    // same URL, same response `data`; the mixed groups ride in `meta.groups`.
    const requestedEntityTypes = query.entityTypes
      ? query.entityTypes.split(',').map((value) => value.trim().toUpperCase()).filter((value) => ['PRODUCT', 'SERVICE', 'PROVIDER'].includes(value))
      : [];
    const wantsServices = requestedEntityTypes.length === 0 || requestedEntityTypes.includes('SERVICE') || requestedEntityTypes.includes('PROVIDER');
    const wantsProviders = requestedEntityTypes.length === 0 || requestedEntityTypes.includes('PROVIDER');
    let discovery: Awaited<ReturnType<typeof import('../services/discovery.service.js').searchDiscovery>> | null = null;
    if (wantsServices) {
      const { searchDiscovery } = await import('../services/discovery.service.js');
      discovery = await searchDiscovery({
        ...query,
        entityTypes: [
          ...(requestedEntityTypes.includes('SERVICE') || requestedEntityTypes.length === 0 ? ['SERVICE' as const] : []),
          ...(wantsProviders ? ['PROVIDER' as const] : []),
        ],
        userId: req.user?.userId ?? null,
        role: req.user?.roleName ?? null,
      }).catch(() => null);
    }
    const { recordSearchMeasurement } = await import('../services/searchMeasurement.service.js');
    const searchTrackingToken = await recordSearchMeasurement({
      query: query.q ?? '',
      userId: req.user?.userId,
      resultsCount: result.meta.pagination.total,
      durationMs: Date.now() - startedAt,
      resultIds: result.items.map((item) => Number((item as { id: unknown }).id)).filter((id) => Number.isSafeInteger(id) && id > 0),
      filters: {
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query.sort ? { sort: query.sort } : {}),
        ...(query.country ? { country: query.country } : {}),
        ...(query.state ? { state: query.state } : {}),
        ...(query.city ? { city: query.city } : {}),
      },
    }).catch(() => null);
    const mixedMeta = discovery
      ? {
          groups: {
            products: { label: 'Products', total: result.meta.pagination.total, items: result.items.slice(0, 8) },
            services: discovery.groups.services,
            providers: discovery.groups.providers,
          },
          services: discovery.groups.services.items,
          providers: discovery.groups.providers.items,
          facets: discovery.facets,
          intent: discovery.intent,
          appliedFilters: discovery.appliedFilters,
          correctedQuery: discovery.correctedQuery,
          relatedBookings: discovery.relatedBookings,
          discovery: { ranking: discovery.meta.ranking, tookMs: discovery.meta.tookMs, entityTypes: discovery.meta.entityTypes, labels: discovery.meta.labels },
        }
      : {};
    successResponse(res, result.items, 200, { ...result.meta, ...mixedMeta, ...(searchTrackingToken ? { searchTrackingToken } : {}) });
  } catch (error) {
    next(error);
  }
}

export async function recordClick(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ trackingToken: z.string().min(10).max(2000), productId: z.number().int().positive(), position: z.number().int().min(1).max(100) }).parse(req.body);
    const { recordSearchClick } = await import('../services/searchMeasurement.service.js');
    const recorded = await recordSearchClick(data.trackingToken, data.productId, data.position);
    if (!recorded) throw createError(400, 'INVALID_SEARCH_TRACKING', 'Search click could not be attributed');
    successResponse(res, { recorded: true });
  } catch (error) { next(error); }
}

export async function measurementSummary(req: Request, res: Response, next: NextFunction) {
  try {
    const days = z.coerce.number().int().min(1).max(90).default(30).parse(req.query.days);
    const { getSearchMeasurementSummary } = await import('../services/searchMeasurement.service.js');
    successResponse(res, await getSearchMeasurementSummary(days));
  } catch (error) { next(error); }
}

export async function autocomplete(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ q: z.string().max(100) }).parse(req.query);
    const [result, discovery] = await Promise.all([
      searchService.autocomplete(data.q),
      import('../services/discovery.service.js')
        .then(({ discoveryAutocomplete }) => discoveryAutocomplete(data.q))
        .catch(() => ({ suggestions: [], corrected: null })),
    ]);
    // Additive: the original product/tag/vendor arrays are untouched; services,
    // providers and typo correction are appended for the same search bar.
    successResponse(res, {
      ...result,
      services: discovery.suggestions.filter((suggestion) => suggestion.type === 'service' || suggestion.type === 'category'),
      providers: discovery.suggestions.filter((suggestion) => suggestion.type === 'provider'),
      corrected: discovery.corrected,
    });
  } catch (error) {
    next(error);
  }
}

export async function trending(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await searchService.trendingSearches();
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ---- AI voice search ----

const voiceSchema = z.object({
  audioBase64: z.string().optional(),
  language: z.string().max(10).optional(),
  webSpeechText: z.string().max(500).optional(),
});

export async function voiceSearch(req: Request, res: Response, next: NextFunction) {
  try {
    const data = voiceSchema.parse(req.body);
    const transcript = await voiceSearchService.transcribeAudio(data);

    // Run the transcribed text through the same search pipeline
    const result = await searchService.searchProducts({ q: transcript.text, limit: 20 });

    await analyticsService.trackEvent({
      userId: req.user?.userId ?? null,
      eventType: 'SEARCH',
      metadata: { q: transcript.text, mode: 'voice' },
      ipAddress: req.ip,
    }).catch(() => null);

    successResponse(res, { transcript, results: result.items });
  } catch (error) {
    next(error);
  }
}

// ---- AI image search ----

// In-memory multer for image uploads (max 8MB)
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image uploads are supported'));
  },
});

export const imageSearchUpload = imageUpload.single('image');

export async function imageSearch(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) throw createError(400, 'NO_IMAGE', 'Upload an image to search');
    const result = await imageSearchService.searchByImage(req.file.buffer);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function indexProductImage(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ productId: z.number().int(), imageUrl: z.string().url() }).parse(req.body);
    const result = await imageSearchService.indexProductImage(data.productId, data.imageUrl);
    successResponse(res, result, 201);
  } catch (error) {
    next(error);
  }
}

export async function reindexAllImages(_req: Request, res: Response, next: NextFunction) {
  try {
    const result = await imageSearchService.reindexAllProductImages();
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ============================================================
// Session 6 — Search history (Step 55)
// ============================================================

import * as searchServiceHistory from '../services/search.service.js';

export async function recentSearches(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const limit = req.query.limit ? Number(req.query.limit) : 10;
    const items = await searchServiceHistory.recentSearches(req.user.userId, limit);
    successResponse(res, items);
  } catch (e) { next(e); }
}

export async function clearSearchHistory(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    await searchServiceHistory.clearSearchHistory(req.user.userId);
    successResponse(res, { cleared: true });
  } catch (e) { next(e); }
}
