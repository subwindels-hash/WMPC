import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import multer from 'multer';
import * as searchService from '../services/search.service.js';
import { enrichProductReactions } from '../services/productReaction.service.js';
import * as voiceSearchService from '../services/voiceSearch.service.js';
import * as imageSearchService from '../services/imageSearch.service.js';
import * as barcodeSearchService from '../services/barcodeSearch.service.js';
import * as analyticsService from '../services/analytics.service.js';
import { env } from '../config/env.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { PUBLIC_CACHE_POLICIES, handleConditionalGet, setPublicCache, weakEtagFor } from '../middleware/httpCache.middleware.js';
import { localizePricedItems, markPerVisitor } from '../localization/displayPayload.js';
import { imageReferenceSchema } from '../utils/imageReference.js';

const searchSchema = z.object({
  currency: z.string().regex(/^[A-Za-z]{3}$/).optional(),
  denomination: z.coerce.number().positive().optional(),
  q: z.string().max(200).optional(),
  categoryId: z.coerce.number().int().optional(),
  minPrice: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
  vendorId: z.coerce.number().int().optional(),
  tags: z.string().optional(),
  sort: z.enum(['relevance', 'price_asc', 'price_desc', 'rating', 'newest']).optional(),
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
  productType: z.enum(['PHYSICAL', 'DIGITAL', 'EVENT_TICKET', 'SUBSCRIPTION', 'SERVICE', 'COURSE', 'BOOKING', 'BUNDLE', 'MEMBERSHIP', 'STREAM', 'INSTALLMENT', 'COMMUNITY', 'ANIMAL', 'GIFT_CARD']).optional(),
  vendorType: z.enum(['GENERAL', 'FOOD', 'DIGITAL', 'SERVICE']).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  availableOnly: z.union([z.boolean(), z.enum(['true', 'false']).transform((value) => value === 'true')]).optional(),
  entityType: z.enum(['all', 'product', 'food', 'service', 'vendor']).optional(),
  // Listing department (2026-10-31): marketplace | food | services | all.
  department: z.enum(['marketplace', 'food', 'services', 'all']).optional(),
});

export async function search(req: Request, res: Response, next: NextFunction) {
  const startedAt = Date.now();
  try {
    const query = searchSchema.parse(req.query);

    // Track the search for trending + recommendations (Step 25 pipeline).
    // Best-effort analytics: never block the shopper's search response on an
    // analytics INSERT (which itself opens a full tenant transaction). The
    // promise is intentionally not awaited; errors stay swallowed.
    void analyticsService.trackEvent({
      userId: req.user?.userId ?? null,
      eventType: 'SEARCH',
      metadata: { q: query.q ?? '' },
      ipAddress: req.ip,
    }).catch(() => null);

    const result = await searchService.searchProducts({
      ...query,
      tags: query.tags?.split(',').filter(Boolean),
    });
    const { recordSearchMeasurement } = await import('../services/searchMeasurement.service.js');
    const searchTrackingToken = await recordSearchMeasurement({
      query: query.q ?? '',
      userId: req.user?.userId,
      resultsCount: result.meta.pagination.total,
      durationMs: Date.now() - startedAt,
      resultIds: result.items.map((item) => Number((item as { id: unknown }).id)).filter((id) => Number.isSafeInteger(id) && id > 0),
      searchType: 'FULL_TEXT',
      filters: {
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query.sort ? { sort: query.sort } : {}),
        ...(query.country ? { country: query.country } : {}),
        ...(query.state ? { state: query.state } : {}),
        ...(query.city ? { city: query.city } : {}),
      },
    }).catch(() => null);
    {
      const enriched = await enrichProductReactions(result.items, req.user?.userId ?? null);
      // `country` and `currency` are listing filters on this route. They must
      // not be reinterpreted as visitor market-selection overrides while prices
      // are localized (e.g. `country=Nigeria` is a valid search filter).
      const localized = await localizePricedItems(req, enriched as never, { ignoreQueryOverrides: true });
      const meta = { ...result.meta, ...(searchTrackingToken ? { searchTrackingToken } : {}) };
      if (localized.perVisitor) {
        markPerVisitor(res);
        successResponse(res, localized.items, 200, meta);
        return;
      }
      const body = { success: true as const, data: localized.items, meta };
      // searchTrackingToken is per-request unique — do NOT cache when present
      // (otherwise one user's token would be served to another). Public cache
      // only when the response is fully deterministic for anonymous shoppers.
      if (!req.user && !searchTrackingToken) {
        const etag = weakEtagFor(body);
        if (handleConditionalGet(req, res, etag)) return;
        setPublicCache(res, { ...PUBLIC_CACHE_POLICIES.search, etag });
      } else {
        res.setHeader('Cache-Control', 'private, no-store');
      }
      successResponse(res, localized.items, 200, meta);
      return;
    }
  } catch (error) {
    next(error);
  }
}

export async function unifiedSearch(req: Request, res: Response, next: NextFunction) {
  const startedAt = Date.now();
  try {
    const query = searchSchema.parse(req.query);
    const result = await searchService.searchUnified({
      ...query,
      tags: query.tags?.split(',').filter(Boolean),
    });
    // Best-effort analytics, non-blocking (see /search above).
    void analyticsService.trackEvent({
      userId: req.user?.userId ?? null,
      eventType: 'SEARCH',
      metadata: { q: query.q ?? '', mode: 'unified', entityType: query.entityType ?? 'all' },
      ipAddress: req.ip,
    }).catch(() => null);
    const { recordSearchMeasurement } = await import('../services/searchMeasurement.service.js');
    const resultIds = [...result.products, ...(result.food ?? []), ...result.services]
      .map((item) => Number((item as { id: unknown }).id))
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    const searchTrackingToken = await recordSearchMeasurement({
      query: query.q ?? '', userId: req.user?.userId,
      resultsCount: result.meta.total, durationMs: Date.now() - startedAt,
      resultIds,
      searchType: 'FULL_TEXT',
      filters: { entityType: query.entityType ?? 'all', ...(query.vendorType ? { vendorType: query.vendorType } : {}) },
    }).catch(() => null);
    const [enrichedProducts, enrichedFood, enrichedServices] = await Promise.all([
      enrichProductReactions(result.products, req.user?.userId ?? null),
      enrichProductReactions(result.food ?? [], req.user?.userId ?? null),
      enrichProductReactions(result.services, req.user?.userId ?? null),
    ]);
    // Convert every product group in one batch so all unified results share a
    // single rate snapshot, including food and professional-service listings.
    // Unified-search `country` and `currency` are catalogue filters; visitor
    // currency still comes from the explicit market selector/cookies or geo.
    const localized = await localizePricedItems(req, [
      ...enrichedProducts,
      ...enrichedFood,
      ...enrichedServices,
    ] as never, { ignoreQueryOverrides: true });
    const products = localized.items.slice(0, enrichedProducts.length);
    const food = localized.items.slice(enrichedProducts.length, enrichedProducts.length + enrichedFood.length);
    const services = localized.items.slice(enrichedProducts.length + enrichedFood.length);
    const meta = { ...(searchTrackingToken ? { searchTrackingToken } : {}) };
    if (localized.perVisitor) {
      markPerVisitor(res);
      successResponse(res, { ...result, products, food, services }, 200, meta);
      return;
    }
    {
      const dataBody = { success: true as const, data: { ...result, products, food, services }, meta };
      if (!req.user && !searchTrackingToken) {
        const etag = weakEtagFor(dataBody);
        if (handleConditionalGet(req, res, etag)) return;
        setPublicCache(res, { ...PUBLIC_CACHE_POLICIES.search, etag });
      } else {
        res.setHeader('Cache-Control', 'private, no-store');
      }
    }
    successResponse(res, { ...result, products, food, services }, 200, meta);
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
    const result = await searchService.autocomplete(data.q);
    // Autocomplete is anonymous, tiny and hot — edge-cache 10s with ETag
    {
      const body = { success: true, data: result };
      const etag = weakEtagFor(body);
      if (handleConditionalGet(req, res, etag)) return;
      setPublicCache(res, { maxAgeSeconds: 10, staleWhileRevalidateSeconds: 30, etag });
    }
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function trending(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await searchService.trendingSearches();
    // Trending re-computes from analytics — 60s is fresh enough
    {
      const body = { success: true, data: result };
      const etag = weakEtagFor(body);
      if (handleConditionalGet(req, res, etag)) return;
      setPublicCache(res, { maxAgeSeconds: 60, staleWhileRevalidateSeconds: 120, etag });
    }
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ============================================================
// Unified search — modes 2 (voice), 3 (image) and 4 (barcode/QR)
//
// Shared rules for every mode below:
//  • uploads are validated server-side (magic bytes, size) and re-encoded —
//    the declared mimetype is never trusted (utils/searchUploads.ts);
//  • nothing uploaded is persisted: image search keeps a 64-bit hash, voice
//    keeps the transcript text, barcode keeps the code — never the media;
//  • results always come from the SAME catalogue pipeline as text search, so
//    visibility, tenant isolation and listing status apply identically;
//  • a failure is reported as a failure. No mode ever returns an empty result
//    set with `success: true` while claiming the mode worked.
// ============================================================

/** In-memory image uploads are processed and discarded, never stored. */
const searchUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    // Voice audio is base64 in JSON, not uploaded through this middleware.
    // Keep multipart image requests at the image-specific ceiling.
    fileSize: env.SEARCH_IMAGE_MAX_BYTES,
    files: 1,
    fields: 12,
  },
  fileFilter: (_req, file, cb) => {
    // Cheap pre-filter for honest error messages; prepareSearchImage does the
    // authoritative magic-byte validation after this MIME hint.
    if (/^image\//.test(file.mimetype)) cb(null, true);
    else cb(createError(415, 'UNSUPPORTED_UPLOAD', 'Only image uploads are supported by search.'));
  },
});

/** Translate multer's own failures into the standard WMPC error envelope. */
function uploadHandler(field: 'image') {
  return (req: Request, res: Response, next: NextFunction) => {
    searchUpload.single(field)(req, res, (error: unknown) => {
      if (!error) return next();
      if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
          const imageLimit = env.SEARCH_IMAGE_MAX_BYTES;
          const imageLimitLabel = imageLimit >= 1_048_576
            ? `${(imageLimit / 1_048_576).toFixed(imageLimit % 1_048_576 === 0 ? 0 : 1)} MB`
            : `${Math.round(imageLimit / 1024)} KB`;
          return next(createError(413, 'UPLOAD_TOO_LARGE', `That photo is larger than the ${imageLimitLabel} image search limit.`));
        }
        return next(createError(400, 'UPLOAD_FAILED', error.message));
      }
      return next(error);
    });
  };
}

export const imageSearchUpload = uploadHandler('image');
export const barcodeImageUpload = uploadHandler('image');

// ---- Mode 2: voice search ----

const voiceSchema = z.object({
  /** Recorded audio (base64) — used when the browser cannot transcribe. */
  audioBase64: z.string().max(34_000_000).optional(),
  audioMimeType: z.string().max(80).optional(),
  language: z.string().max(10).optional(),
  /** Transcript produced by the browser's speech recognition (Web Speech API). */
  webSpeechText: z.string().max(500).optional(),
  /** Transcribe a server-recorded clip only; wait for shopper review before search. */
  transcribeOnly: z.boolean().optional(),
  /** Reuse the shared catalogue filters so voice obeys the same rules. */
  categoryId: z.coerce.number().int().optional(),
  minPrice: z.coerce.number().optional(),
  maxPrice: z.coerce.number().optional(),
  entityType: z.enum(['all', 'product', 'service', 'vendor']).optional(),
  sort: z.enum(['relevance', 'price_asc', 'price_desc', 'rating', 'newest']).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  country: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  city: z.string().max(100).optional(),
});

export async function voiceSearch(req: Request, res: Response, next: NextFunction) {
  const startedAt = Date.now();
  try {
    const data = voiceSchema.parse(req.body);

    let transcript: { text: string; provider: string; language?: string };
    if (data.webSpeechText?.trim()) {
      transcript = await voiceSearchService.transcribeAudio(data);
    } else if (data.audioBase64) {
      const audio = Buffer.from(data.audioBase64, 'base64');
      if (!audio.length) throw createError(400, 'EMPTY_AUDIO', 'No audio was received. Record your search and try again.');
      const { prepareSearchAudio } = await import('../utils/searchUploads.js');
      const prepared = prepareSearchAudio(audio, { maxBytes: env.SEARCH_VOICE_MAX_AUDIO_BYTES, declaredMimetype: data.audioMimeType ?? null });
      transcript = await voiceSearchService.transcribeAudio({
        audioBase64: prepared.buffer.toString('base64'),
        audioMimeType: `audio/${prepared.type}`,
        audioFilename: `voice.${prepared.extension}`,
        language: data.language,
      });
    } else {
      throw createError(400, 'NO_VOICE_INPUT', 'Send either a browser transcript (webSpeechText) or a recording (audioBase64).');
    }

    const text = transcript.text.trim();
    if (!text) {
      // Never pretend a silent/failed transcription produced results.
      throw createError(422, 'EMPTY_TRANSCRIPT', 'WMPC could not hear a search in that recording. Tap the microphone and speak your query.');
    }

    if (data.transcribeOnly) {
      // The server-recorded-audio fallback is a transcription step, not a
      // search. The shopper reviews and edits this text before the next request.
      successResponse(res, { transcript, transcriptionOnly: true }, 200, {
        mode: 'voice',
        stage: 'transcription',
        durationMs: Date.now() - startedAt,
      });
      return;
    }

    const result = await searchService.searchUnified({
      q: text,
      limit: data.limit ?? 20,
      ...(data.categoryId ? { categoryId: data.categoryId } : {}),
      ...(data.minPrice !== undefined ? { minPrice: data.minPrice } : {}),
      ...(data.maxPrice !== undefined ? { maxPrice: data.maxPrice } : {}),
      ...(data.entityType ? { entityType: data.entityType } : {}),
      ...(data.sort ? { sort: data.sort } : {}),
      ...(data.country ? { country: data.country } : {}),
      ...(data.state ? { state: data.state } : {}),
      ...(data.city ? { city: data.city } : {}),
    });

    await analyticsService.trackEvent({
      userId: req.user?.userId ?? null,
      eventType: 'SEARCH',
      metadata: { q: text, mode: 'voice', provider: transcript.provider, language: transcript.language ?? data.language ?? null },
      ipAddress: req.ip,
    }).catch(() => null);

    const { recordSearchMeasurement } = await import('../services/searchMeasurement.service.js');
    const resultIds = [...result.products, ...(result.food ?? []), ...result.services]
      .map((item) => Number((item as { id: unknown }).id))
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    const searchTrackingToken = await recordSearchMeasurement({
      query: text,
      userId: req.user?.userId,
      resultsCount: result.meta.total,
      durationMs: Date.now() - startedAt,
      resultIds,
      searchType: 'VOICE',
      filters: { mode: 'voice', provider: transcript.provider },
    }).catch(() => null);

    successResponse(res, {
      transcript,
      /** Unified result schema (same shape as GET /search/unified). */
      results: result,
      /** Backwards-compatible flat list for existing mobile builds. */
      items: [...result.products, ...result.services],
    }, 200, {
      mode: 'voice',
      durationMs: Date.now() - startedAt,
      ...(searchTrackingToken ? { searchTrackingToken } : {}),
    });
  } catch (error) {
    next(error);
  }
}

// ---- Mode 3: image search ----

const imageSearchOptions = z.object({
  limit: z.coerce.number().int().min(1).max(24).optional(),
  maxDistance: z.coerce.number().int().min(1).max(32).optional(),
  /** Opt out of OCR even when the platform has a provider configured. */
  useOcr: z.union([z.boolean(), z.enum(['true', 'false']).transform((value) => value === 'true')]).optional(),
});

export async function imageSearch(req: Request, res: Response, next: NextFunction) {
  const startedAt = Date.now();
  try {
    if (!req.file) throw createError(400, 'NO_IMAGE', 'Upload an image to search');
    const options = imageSearchOptions.parse({
      ...(req.body?.limit !== undefined ? { limit: req.body.limit } : {}),
      ...(req.body?.maxDistance !== undefined ? { maxDistance: req.body.maxDistance } : {}),
      ...(req.body?.useOcr !== undefined ? { useOcr: req.body.useOcr } : {}),
    });

    const { prepareSearchImage } = await import('../utils/searchUploads.js');
    const prepared = await prepareSearchImage(req.file.buffer, {
      maxBytes: env.SEARCH_IMAGE_MAX_BYTES,
      declaredMimetype: req.file.mimetype,
    });

    const [{ searchByImage }, ocrModule, imageRecognitionModule] = await Promise.all([
      import('../services/imageSearch.service.js'),
      options.useOcr === false ? Promise.resolve(null) : import('../services/searchOcr.service.js'),
      import('../services/aiInference.service.js'),
    ]);
    const [visual, recognition, ocr] = await Promise.all([
      searchByImage(prepared.buffer, {
        limit: options.limit ?? 12,
        ...(options.maxDistance ? { maxDistance: options.maxDistance } : {}),
      }),
      imageRecognitionModule.recognizeImageForSearch(prepared.buffer),
      ocrModule?.ocrEnabled() ? ocrModule.extractImageText(prepared.buffer, `image/${prepared.type}`) : Promise.resolve(null),
    ]);

    // A private local vision model turns visible objects/attributes into a
    // same-site text query. Hash and OCR search remain available as fallbacks.
    const contentResult = recognition
      ? await searchService.searchProducts({ q: recognition.query, limit: Math.min(8, options.limit ?? 8) }).catch(() => null)
      : null;
    const contentMatches = ((contentResult?.items ?? []) as unknown as Array<Record<string, unknown>>).map((product) => ({
      product,
      similarity: 0,
      matchedOn: 'image-content',
    }));

    // Optional OCR: text inside the photo becomes real catalogue search terms.
    let ocrMatches: Array<{ product: unknown; similarity: number; matchedOn: string }> = [];
    if (ocr?.terms?.length) {
      const textResult = await searchService.searchProducts({ q: ocr.terms.join(' '), limit: Math.min(8, options.limit ?? 8) }).catch(() => null);
      ocrMatches = ((textResult?.items ?? []) as unknown as Array<Record<string, unknown>>).map((item) => ({
        product: item,
        similarity: 0,
        matchedOn: 'ocr-text',
      }));
    }

    // A failed coverage probe must not masquerade as an empty index: the
    // "nothing is indexed yet" messaging is reserved for a probe that RAN and
    // measured zero. `null` here means "could not check".
    const indexed = await imageSearchService.visualIndexStats().catch(() => null);
    const candidates = [
      ...contentMatches,
      ...visual.matches.map((match: { product: unknown; similarity: number }) => ({ ...match, matchedOn: 'visual-hash' })),
      ...ocrMatches,
    ];
    const seenProductIds = new Set<number>();
    const matches = candidates.filter((entry) => {
      const id = Number((entry.product as { id?: unknown })?.id);
      if (!Number.isSafeInteger(id) || id <= 0) return true;
      if (seenProductIds.has(id)) return false;
      seenProductIds.add(id);
      return true;
    }).slice(0, options.limit ?? 12);

    await analyticsService.trackEvent({
      userId: req.user?.userId ?? null,
      eventType: 'SEARCH',
      // Store only counts and capability usage, never image bytes/captions.
      metadata: { q: '', mode: 'image', matches: matches.length, ocrTerms: ocr?.terms?.length ?? 0, contentRecognition: Boolean(recognition), indexedProducts: indexed?.indexedProducts ?? null },
      ipAddress: req.ip,
    }).catch(() => null);

    const { recordSearchMeasurement } = await import('../services/searchMeasurement.service.js');
    const searchTrackingToken = await recordSearchMeasurement({
      query: ocr?.text?.slice(0, 200) ?? '',
      userId: req.user?.userId,
      resultsCount: matches.length,
      durationMs: Date.now() - startedAt,
      resultIds: matches.map((match) => Number((match.product as { id?: unknown })?.id)).filter((id) => Number.isSafeInteger(id) && id > 0),
      searchType: 'IMAGE',
      filters: { mode: 'image', ocr: Boolean(ocr), contentRecognition: Boolean(recognition) },
    }).catch(() => null);

    successResponse(res, {
      queryHash: visual.queryHash,
      matches,
      recognition: recognition ? { query: recognition.query, model: recognition.model } : null,
      ocr: ocr ? { text: ocr.text, terms: ocr.terms, provider: 'configured' } : null,
      ocrAvailable: ocrModule?.ocrEnabled() ?? false,
      image: { type: prepared.type, width: prepared.width, height: prepared.height, metadataStripped: prepared.metadataStripped },
      index: indexed ?? { indexedProducts: 0, activeProducts: 0 },
      // Honest status instead of a silently empty grid. "Nothing is indexed"
      // is only claimed when the coverage probe ran and measured zero.
      notice: matches.length === 0
        ? indexed === null
          ? 'Your photo was searched, but the visual index coverage could not be checked right now — this is not proof that nothing is indexed. Retry in a moment.'
          : indexed.indexedProducts === 0
            ? 'No listing matched this photo. No product images are indexed yet; publish products with images or run POST /search/image/reindex. Configure a private vision model to search catalog text by visible contents.'
            : recognition
              ? 'WMPC recognized the visible contents but found no published listing matching them. Try a clearer photo or describe the item in text.'
              : 'No published listing looks similar enough to this photo. Try a clearer, closer shot or configure a private vision model to search by visible contents.'
        : undefined,
      retention: 'Your photo was decoded in memory and stripped of EXIF/GPS metadata. If enabled, content recognition uses only WMPC’s private local vision model; the photo is never stored or sent to a third-party AI provider.',
    }, 200, {
      mode: 'image',
      durationMs: Date.now() - startedAt,
      ...(searchTrackingToken ? { searchTrackingToken } : {}),
    });
  } catch (error) {
    next(error);
  }
}

/** Index one product's cover image into the visual index (vendor/admin). */
export async function indexProductImage(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ productId: z.number().int(), imageUrl: imageReferenceSchema }).parse(req.body);
    const result = await imageSearchService.indexProductImage(data.productId, data.imageUrl);
    successResponse(res, result, 201);
  } catch (error) {
    next(error);
  }
}

/** Rebuild the whole visual index (admin). Cover images are also indexed
 * post-commit on every product create/update, so this is a repair tool. */
export async function reindexAllImages(_req: Request, res: Response, next: NextFunction) {
  try {
    const result = await imageSearchService.reindexAllProductImages();
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ---- Mode 4: barcode / QR search ----

const barcodeLookupSchema = z.object({
  /** The decoded value (scanner) or the manually typed identifier. */
  code: z.string().min(1).max(2048),
  /** Symbology reported by the decoder: QR_CODE, EAN_13, CODE_128, … */
  format: z.string().max(20).optional(),
  /** Optional shopper text used for "did you mean" alternatives on a miss. */
  alternativeQuery: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(12).optional(),
});

/** Look a scanned/typed identifier up in the real catalogue. */
export async function barcodeSearch(req: Request, res: Response, next: NextFunction) {
  const startedAt = Date.now();
  try {
    const data = barcodeLookupSchema.parse(req.body);
    const result = await barcodeSearchService.barcodeLookup(data.code, {
      format: data.format ?? null,
      alternativeQuery: data.alternativeQuery ?? null,
      limit: data.limit,
    });

    await analyticsService.trackEvent({
      userId: req.user?.userId ?? null,
      eventType: 'SEARCH',
      // analyticsLabel is a class ("ean_13:barcode", "qr:external_url"), never
      // a raw QR payload — QR codes can carry personal data.
      metadata: { q: result.analyticsLabel, mode: 'barcode', found: result.found, format: result.format },
      ipAddress: req.ip,
    }).catch(() => null);

    const { recordSearchMeasurement } = await import('../services/searchMeasurement.service.js');
    const resultIds = [result.product, ...result.additionalMatches, ...result.alternatives]
      .map((item) => Number((item as { id?: unknown } | null)?.id))
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    const searchTrackingToken = await recordSearchMeasurement({
      query: result.analyticsLabel,
      userId: req.user?.userId,
      resultsCount: result.found ? 1 + result.additionalMatches.length : result.alternatives.length,
      durationMs: Date.now() - startedAt,
      resultIds,
      searchType: 'BARCODE',
      filters: { mode: 'barcode', format: result.format, matchedBy: result.matchedBy },
    }).catch(() => null);

    successResponse(res, result, 200, {
      mode: 'barcode',
      durationMs: Date.now() - startedAt,
      ...(searchTrackingToken ? { searchTrackingToken } : {}),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Server-side decode fallback: an uploaded photo of a barcode/QR symbol.
 * Used when the device cannot decode in the browser (no BarcodeDetector, no
 * camera, a gallery photo, or the mobile image-picker path).
 */
export async function barcodeDecode(req: Request, res: Response, next: NextFunction) {
  const startedAt = Date.now();
  try {
    if (!req.file) throw createError(400, 'NO_IMAGE', 'Upload a photo of the barcode or QR code.');
    const { prepareSearchImage } = await import('../utils/searchUploads.js');
    const prepared = await prepareSearchImage(req.file.buffer, {
      maxBytes: env.SEARCH_IMAGE_MAX_BYTES,
      declaredMimetype: req.file.mimetype,
    });
    const { decodeBarcodesFromImage } = await import('../services/barcodeDecoder.service.js');
    const decoded = await decodeBarcodesFromImage(prepared.buffer);

    // Resolve the strongest code straight away so one round trip answers the
    // scan; the client can still pick another symbol from `codes`.
    const primary = decoded.codes[0] ?? null;
    const lookup = primary
      ? await barcodeSearchService.barcodeLookup(primary.text, { format: primary.format })
      : null;

    successResponse(res, {
      codes: decoded.codes,
      decoded: decoded.decoded,
      message: decoded.decoded ? undefined : decoded.message,
      engine: decoded.engine,
      lookup,
      retention: 'The photo was decoded in memory and discarded. WMPC does not store uploaded barcode images.',
    }, 200, { mode: 'barcode', durationMs: Date.now() - startedAt });
  } catch (error) {
    next(error);
  }
}

/** Cheap pre-flight check for the manual-entry field and the vendor form. */
export async function barcodeValidate(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ code: z.string().min(1).max(2048), format: z.string().max(20).optional() }).parse(req.query);
    const validation = barcodeSearchService.validateBarcodeInput(data.code, data.format ?? null);
    const qr = validation.format === 'QR' ? barcodeSearchService.classifyQrPayload(validation.code) : null;
    successResponse(res, { ...validation, qr, trustedQrHosts: barcodeSearchService.trustedQrHosts() });
  } catch (error) {
    next(error);
  }
}

// ---- Unified search capabilities (what the clients are allowed to render) ----

export async function capabilities(_req: Request, res: Response, next: NextFunction) {
  try {
    const { searchCapabilities } = await import('../services/searchCapabilities.service.js');
    successResponse(res, await searchCapabilities(), 200, { cacheSeconds: 60 });
  } catch (error) {
    next(error);
  }
}

// ---- Vendor barcode (identifier) management ----

const barcodeInputSchema = z.object({
  code: z.string().min(4).max(64),
  label: z.string().max(80).optional(),
  isPrimary: z.boolean().optional(),
});

/** List the identifiers a vendor has published for one of their products. */
export async function listProductBarcodes(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const productId = z.coerce.number().int().positive().parse(req.query.productId);
    successResponse(res, await barcodeSearchService.listProductBarcodes(productId, req.user.userId));
  } catch (error) {
    next(error);
  }
}

/** Publish/replace the identifiers for one of the vendor's own products. */
export async function setProductBarcodes(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      productId: z.number().int().positive(),
      barcodes: z.array(barcodeInputSchema).max(20),
    }).parse(req.body);
    const stored = await barcodeSearchService.setProductBarcodes(data.productId, req.user.userId, data.barcodes);
    successResponse(res, { productId: data.productId, barcodes: stored });
  } catch (error) {
    next(error);
  }
}

/** Is this code free to publish? (vendor form helper — no catalogue data leaks) */
export async function checkBarcodeAvailability(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const code = z.string().min(4).max(64).parse(req.query.code);
    const availability = await barcodeSearchService.barcodeAvailability(code);
    // Only the boolean is public: another tenant's product id is never leaked.
    successResponse(res, { available: availability.available, format: availability.format });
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
