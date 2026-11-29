import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/vendorProduct.service.js';
import * as importSvc from '../services/vendorProductImport.service.js';
import * as warehouseSvc from '../services/warehouse.service.js';
import * as mediaSvc from '../services/productMediaProcessing.service.js';
import * as aiSvc from '../services/productAiAssist.service.js';
import * as barcodeSvc from '../services/productBarcode.service.js';
import { inventoryHistory } from '../services/productInventory.service.js';
import { autoSeoFromProduct } from '../services/productSeo.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

function vendorId(req: Request): number {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user.userId;
}
const idParam = (req: Request, name = 'id') => z.coerce.number().int().positive().parse(req.params[name]);

export async function stats(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.vendorProductStats(vendorId(req))); } catch (e) { next(e); }
}
export async function limits(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getPostingLimits()); } catch (e) { next(e); }
}
export async function categories(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getCategoryTree()); } catch (e) { next(e); }
}
export async function categoryAttributes(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getCategoryAttributes(idParam(req, 'categoryId'))); } catch (e) { next(e); }
}

const listSchema = z.object({
  page: z.coerce.number().int().min(1).optional(), limit: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().max(200).optional(), status: z.string().max(30).optional(),
  categoryId: z.coerce.number().int().positive().optional(), productType: z.string().max(30).optional(),
  sort: z.string().max(20).optional(),
});
export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const q = listSchema.parse(req.query);
    const result = await svc.listVendorProducts(vendorId(req), q);
    successResponse(res, result.items, 200, { pagination: result.meta });
  } catch (e) { next(e); }
}
export async function detail(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getVendorProductDetail(vendorId(req), idParam(req))); } catch (e) { next(e); }
}

const mediaItem = z.object({
  url: z.string().max(2048), type: z.string().max(20).optional(), alt: z.string().max(300).optional(),
  isPrimary: z.boolean().optional(), variants: z.unknown().optional(), contentHash: z.string().max(128).optional(),
  width: z.number().int().optional(), height: z.number().int().optional(), sizeBytes: z.number().int().optional(),
});
export const wizardSchema = z.object({
  productId: z.number().int().positive().optional(),
  name: z.string().min(2).max(200),
  subtitle: z.string().max(300).optional(), shortDescription: z.string().max(500).optional(),
  description: z.string().max(200000).optional(),
  categoryId: z.number().int().positive().optional(), brandId: z.number().int().positive().optional(),
  brandName: z.string().max(120).optional(), manufacturer: z.string().max(160).optional(),
  modelNumber: z.string().max(120).optional(), sku: z.string().max(80).optional(),
  barcode: z.string().max(64).optional(), barcodeFormat: z.string().max(20).optional(),
  productType: z.string().max(30).optional(), condition: z.string().max(30).optional(),
  countryOfOrigin: z.string().max(80).optional(), warrantyInfo: z.string().max(1000).optional(),
  price: z.number().positive(), salePrice: z.number().positive().optional(),
  compareAtPrice: z.number().positive().optional(), costPrice: z.number().min(0).optional(),
  wholesalePrice: z.number().positive().optional(),
  currency: z.string().regex(/^[A-Za-z]{3}$/).optional(),
  promotionStartsAt: z.string().optional(), promotionEndsAt: z.string().optional(),
  minOrderQty: z.number().int().min(1).optional(), maxOrderQty: z.number().int().min(1).optional(),
  taxClass: z.string().max(40).optional(), taxInclusive: z.boolean().optional(), negotiable: z.boolean().optional(),
  pricingTiers: z.array(z.object({ minQty: z.number().int().min(1), maxQty: z.number().int().min(1).optional(), price: z.number().positive() })).max(20).optional(),
  stock: z.number().int().min(0).optional(), lowStockThreshold: z.number().int().min(0).optional(),
  allowBackorder: z.boolean().optional(), allowPreorder: z.boolean().optional(), preorderReleaseAt: z.string().optional(),
  tags: z.array(z.string().max(40)).max(30).optional(),
  media: z.array(mediaItem).max(40).optional(),
  documents: z.array(z.object({ url: z.string().max(2048), name: z.string().max(200), docType: z.string().max(30).optional() })).max(20).optional(),
  videoUrls: z.array(z.string().max(2048)).max(10).optional(),
  images360: z.array(z.object({ url: z.string().max(2048), position: z.number().int().min(0).max(71) })).max(72).optional(),
  variations: z.array(z.object({
    sku: z.string().max(80).optional(), barcode: z.string().max(64).optional(), name: z.string().min(1).max(200),
    attributes: z.record(z.string(), z.string()),
    regularPrice: z.number().positive().optional(), salePrice: z.number().positive().optional(),
    priceAdjustment: z.number().optional(), stock: z.number().int().min(0).optional(),
    weightGrams: z.number().int().min(0).optional(), lengthCm: z.number().min(0).optional(),
    widthCm: z.number().min(0).optional(), heightCm: z.number().min(0).optional(),
    imageUrl: z.string().max(2048).optional(), isActive: z.boolean().optional(),
  })).max(250).optional(),
  attributes: z.array(z.object({ name: z.string().min(1).max(80), value: z.string().min(1).max(500), isFilterable: z.boolean().optional() })).max(100).optional(),
  shipping: z.object({
    weightGrams: z.number().int().min(0).optional(), lengthCm: z.number().min(0).optional(),
    widthCm: z.number().min(0).optional(), heightCm: z.number().min(0).optional(),
    shipClass: z.string().max(40).optional(), packageType: z.string().max(60).optional(),
    hazmat: z.boolean().optional(), temperatureSensitive: z.boolean().optional(),
    rules: z.array(z.object({
      zone: z.string().max(40), baseRate: z.number().min(0), perKgRate: z.number().min(0).optional(),
      freeThreshold: z.number().min(0).optional(), deliveryMin: z.number().int().min(0).optional(), deliveryMax: z.number().int().min(0).optional(),
    })).max(20).optional(),
  }).optional(),
  seo: z.object({
    seoTitle: z.string().max(70).optional(), seoDescription: z.string().max(320).optional(),
    slug: z.string().max(220).optional(), canonicalUrl: z.string().max(2048).optional(),
    metaKeywords: z.array(z.string().max(60)).max(30).optional(),
    ogTitle: z.string().max(120).optional(), ogDescription: z.string().max(320).optional(),
    ogImage: z.string().max(2048).optional(), noIndex: z.boolean().optional(),
  }).optional(),
  digital: z.object({
    fileUrl: z.string().max(2048), fileSizeBytes: z.number().int().optional(),
    contentType: z.string().max(120).optional(), licenseEnabled: z.boolean().optional(),
    maxDownloads: z.number().int().min(1).optional(), expiryDays: z.number().int().min(1).optional(),
  }).optional(),
  draftId: z.number().int().positive().optional(),
});

export async function save(req: Request, res: Response, next: NextFunction) {
  try {
    const input = wizardSchema.parse(req.body);
    successResponse(res, await svc.saveVendorProduct(vendorId(req), input as svc.WizardInput), input.productId ? 200 : 201);
  } catch (e) { next(e); }
}

export async function duplicate(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.duplicateProduct(vendorId(req), idParam(req)), 201); } catch (e) { next(e); }
}

const publishSchema = z.object({
  action: z.enum(['save_draft', 'submit_review', 'publish_now', 'schedule', 'unpublish', 'archive']),
  scheduledAt: z.string().optional(), note: z.string().max(500).optional(),
});
export async function publish(req: Request, res: Response, next: NextFunction) {
  try {
    const body = publishSchema.parse(req.body);
    successResponse(res, await svc.publishAction(vendorId(req), idParam(req), body.action, body));
  } catch (e) { next(e); }
}
export async function publishCheck(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.validateForPublish(vendorId(req), idParam(req))); } catch (e) { next(e); }
}

const bulkSchema = z.object({
  productIds: z.array(z.number().int().positive()).min(1).max(500),
  action: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('archive') }), z.object({ kind: z.literal('delete') }),
    z.object({ kind: z.literal('activate') }), z.object({ kind: z.literal('draft') }),
    z.object({ kind: z.literal('price_percent'), percent: z.number() }),
    z.object({ kind: z.literal('stock_set'), quantity: z.number().int().min(0) }),
    z.object({ kind: z.literal('stock_adjust'), delta: z.number().int() }),
    z.object({ kind: z.literal('category'), categoryId: z.number().int().positive() }),
  ]),
});
export async function bulk(req: Request, res: Response, next: NextFunction) {
  try {
    const body = bulkSchema.parse(req.body);
    successResponse(res, await svc.bulkAction(vendorId(req), body.productIds, body.action as svc.BulkAction));
  } catch (e) { next(e); }
}

// --- Drafts ---
const draftSchema = z.object({
  draftId: z.number().int().positive().optional(), productId: z.number().int().positive().optional(),
  title: z.string().max(200).optional(), step: z.number().int().min(0).max(20).optional(),
  payload: z.record(z.string(), z.unknown()),
});
export async function saveDraft(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.saveDraft(vendorId(req), draftSchema.parse(req.body))); } catch (e) { next(e); }
}
export async function listDrafts(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listDrafts(vendorId(req))); } catch (e) { next(e); }
}
export async function getDraft(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getDraft(vendorId(req), idParam(req))); } catch (e) { next(e); }
}
export async function deleteDraft(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.deleteDraft(vendorId(req), idParam(req))); } catch (e) { next(e); }
}

// --- Variations helper ---
export async function variationCombinations(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ axes: z.array(z.object({ name: z.string().min(1).max(40), values: z.array(z.string().max(80)).min(1).max(30) })).min(1).max(5) }).parse(req.body);
    successResponse(res, svc.generateVariationCombinations(body.axes));
  } catch (e) { next(e); }
}

// --- Media ---
export async function mediaLibrary(req: Request, res: Response, next: NextFunction) {
  try {
    const q = z.object({ page: z.coerce.number().int().optional(), limit: z.coerce.number().int().optional(), search: z.string().optional(), type: z.string().optional() }).parse(req.query);
    const result = await svc.mediaLibrary(vendorId(req), q);
    successResponse(res, result.items, 200, { pagination: result.meta });
  } catch (e) { next(e); }
}
export async function uploadImage(req: Request, res: Response, next: NextFunction) {
  try {
    vendorId(req);
    const file = (req as { file?: { buffer?: Buffer; mimetype?: string; size?: number } }).file;
    if (!file?.buffer) throw createError(400, 'NO_FILE', 'Choose an image file');
    const limits = await svc.getPostingLimits();
    if (file.size && file.size > limits.maxImageMb * 1024 * 1024) throw createError(413, 'UPLOAD_TOO_LARGE', `Images must be ${limits.maxImageMb} MB or smaller.`);
    successResponse(res, await mediaSvc.processProductImage(file.buffer, file.mimetype ?? ''), 201);
  } catch (e) { next(e); }
}
export async function cropImage(req: Request, res: Response, next: NextFunction) {
  try {
    vendorId(req);
    const file = (req as { file?: { buffer?: Buffer; mimetype?: string } }).file;
    if (!file?.buffer) throw createError(400, 'NO_FILE', 'Choose an image file');
    const region = z.object({ x: z.coerce.number().min(0).max(1), y: z.coerce.number().min(0).max(1), width: z.coerce.number().gt(0).max(1), height: z.coerce.number().gt(0).max(1) }).parse(req.body);
    successResponse(res, await mediaSvc.cropProductImage(file.buffer, file.mimetype ?? '', region), 201);
  } catch (e) { next(e); }
}
export async function removeBg(req: Request, res: Response, next: NextFunction) {
  try {
    vendorId(req);
    const file = (req as { file?: { buffer?: Buffer; mimetype?: string } }).file;
    if (!file?.buffer) throw createError(400, 'NO_FILE', 'Choose an image file');
    successResponse(res, await mediaSvc.removeBackground(file.buffer, file.mimetype ?? ''), 201);
  } catch (e) { next(e); }
}
export async function mediaCapabilities(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, {
      backgroundRemovalConfigured: mediaSvc.backgroundRemovalConfigured(),
      barcodeExternalConfigured: Boolean(process.env.BARCODE_LOOKUP_API_URL),
      ai: await aiSvc.aiHealth().catch(() => ({ available: false })),
      limits: await svc.getPostingLimits(),
    });
  } catch (e) { next(e); }
}
export async function uploadFile(req: Request, res: Response, next: NextFunction) {
  try {
    vendorId(req);
    const file = (req as { file?: { filename?: string; mimetype?: string; size?: number; originalname?: string } }).file;
    if (!file?.filename) throw createError(400, 'NO_FILE', 'Choose a file');
    const kind = (req as { body?: { kind?: string } }).body?.kind ?? 'file';
    successResponse(res, { url: `/uploads/${file.filename}`, kind, mimeType: file.mimetype, sizeBytes: file.size, name: file.originalname }, 201);
  } catch (e) { next(e); }
}
export async function reorderMedia(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ orderedMediaIds: z.array(z.number().int().positive()).max(60), primaryMediaId: z.number().int().positive().optional() }).parse(req.body);
    successResponse(res, await svc.reorderMedia(vendorId(req), idParam(req), body.orderedMediaIds, body.primaryMediaId));
  } catch (e) { next(e); }
}
export async function updateMedia(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ alt: z.string().max(300).optional(), isPrimary: z.boolean().optional(), url: z.string().max(2048).optional() }).parse(req.body);
    successResponse(res, await svc.updateMedia(vendorId(req), idParam(req, 'mediaId'), body));
  } catch (e) { next(e); }
}
export async function deleteMedia(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.deleteMedia(vendorId(req), idParam(req, 'mediaId'))); } catch (e) { next(e); }
}

// --- Inventory / warehouses ---
const adjustSchema = z.object({
  type: z.enum(['IN', 'OUT', 'ADJUSTMENT', 'RETURN', 'DAMAGED', 'RESERVED', 'UNRESERVED']),
  quantity: z.number().int().min(0), note: z.string().max(300).optional(),
  reference: z.string().max(120).optional(), lowStockThreshold: z.number().int().min(0).optional(),
});
export async function adjustInventory(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.safeAdjustInventory(vendorId(req), idParam(req), adjustSchema.parse(req.body))); } catch (e) { next(e); }
}
export async function inventoryHistoryHandler(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await inventoryHistory(idParam(req), vendorId(req))); } catch (e) { next(e); }
}
export async function listWarehouses(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await warehouseSvc.listWarehouses(vendorId(req))); } catch (e) { next(e); }
}
export async function createWarehouse(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ name: z.string().min(2).max(120), code: z.string().min(2).max(30), address: z.string().max(300).optional(), region: z.string().max(120).optional() }).parse(req.body);
    successResponse(res, await warehouseSvc.createWarehouse(vendorId(req), body), 201);
  } catch (e) { next(e); }
}
export async function warehouseStock(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await warehouseSvc.listStock(vendorId(req))); } catch (e) { next(e); }
}
export async function upsertWarehouseStock(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ warehouseId: z.number().int().positive(), productId: z.number().int().positive(), quantity: z.number().int().min(0), binLocation: z.string().max(60).optional(), batchCode: z.string().max(60).optional() }).parse(req.body);
    successResponse(res, await warehouseSvc.upsertStock(vendorId(req), body));
  } catch (e) { next(e); }
}
export async function createTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ fromWarehouseId: z.number().int().positive(), toWarehouseId: z.number().int().positive(), items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().min(1) })).min(1).max(100) }).parse(req.body);
    successResponse(res, await warehouseSvc.createTransfer(vendorId(req), body), 201);
  } catch (e) { next(e); }
}
export async function completeTransfer(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await warehouseSvc.completeTransfer(vendorId(req), idParam(req, 'transferId'))); } catch (e) { next(e); }
}
export async function listTransfers(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await warehouseSvc.listTransfers(vendorId(req))); } catch (e) { next(e); }
}

// --- Analytics / reviews / promotions ---
export async function analytics(req: Request, res: Response, next: NextFunction) {
  try {
    const q = z.object({ from: z.string().optional(), to: z.string().optional(), productId: z.coerce.number().int().positive().optional() }).parse(req.query);
    successResponse(res, await svc.vendorAnalytics(vendorId(req), q));
  } catch (e) { next(e); }
}
export async function reviews(req: Request, res: Response, next: NextFunction) {
  try {
    const q = z.object({ page: z.coerce.number().int().optional(), limit: z.coerce.number().int().optional(), productId: z.coerce.number().int().positive().optional() }).parse(req.query);
    const result = await svc.vendorReviews(vendorId(req), q);
    successResponse(res, result.items, 200, { pagination: result.meta, questions: result.questions });
  } catch (e) { next(e); }
}
export async function replyReview(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ reply: z.string().min(1).max(2000) }).parse(req.body);
    successResponse(res, await svc.replyToReview(vendorId(req), idParam(req, 'reviewId'), body.reply));
  } catch (e) { next(e); }
}
export async function createPromotion(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ productId: z.number().int().positive(), kind: z.enum(['FEATURED', 'FLASH_SALE', 'SPONSORED']), note: z.string().max(500).optional(), startsAt: z.string().optional(), endsAt: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createPromotionRequest(vendorId(req), body), 201);
  } catch (e) { next(e); }
}
export async function listPromotions(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPromotionRequests(vendorId(req))); } catch (e) { next(e); }
}

// --- SEO helper ---
export async function seoSuggest(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ name: z.string().min(1), description: z.string().optional(), categoryName: z.string().optional(), brandName: z.string().optional(), tags: z.array(z.string()).optional() }).parse(req.body);
    successResponse(res, autoSeoFromProduct(body));
  } catch (e) { next(e); }
}

// --- AI + barcode ---
const aiSchema = z.object({
  task: z.enum(['improve_title', 'generate_description', 'rewrite_description', 'short_description', 'seo_title', 'meta_description', 'keywords_tags', 'suggest_category', 'suggest_attributes', 'image_alt_text', 'translate', 'missing_info']),
  context: z.object({
    name: z.string().optional(), description: z.string().optional(), shortDescription: z.string().optional(),
    categoryPath: z.string().optional(), brand: z.string().optional(),
    attributes: z.array(z.object({ name: z.string(), value: z.string() })).optional(),
    tags: z.array(z.string()).optional(), tone: z.string().optional(), language: z.string().optional(), imageAlt: z.string().optional(),
  }),
});
export async function aiAssist(req: Request, res: Response, next: NextFunction) {
  try {
    vendorId(req);
    const body = aiSchema.parse(req.body);
    successResponse(res, await aiSvc.aiAssist(body.task, body.context));
  } catch (e) { next(e); }
}
export async function barcodeLookup(req: Request, res: Response, next: NextFunction) {
  try {
    vendorId(req);
    const code = z.string().min(3).max(64).parse(req.params.code);
    successResponse(res, await barcodeSvc.lookupBarcode(code));
  } catch (e) { next(e); }
}

// --- Import / export / sync ---
export async function importTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    vendorId(req);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="wmpc-product-import-template.csv"');
    res.send(importSvc.IMPORT_TEMPLATE_CSV);
  } catch (e) { next(e); }
}
export async function startImport(req: Request, res: Response, next: NextFunction) {
  try {
    const me = vendorId(req);
    const file = (req as { file?: { buffer?: Buffer; originalname?: string; mimetype?: string } }).file;
    const body = (req.body ?? {}) as Record<string, string>;
    const mode = (['create', 'update', 'upsert'].includes(body.mode) ? body.mode : 'create') as 'create' | 'update' | 'upsert';
    const mapping = body.mapping ? JSON.parse(body.mapping) as Record<string, string> : undefined;
    const isXlsx = file?.originalname?.toLowerCase().endsWith('.xlsx') || file?.mimetype?.includes('spreadsheet');
    if (!file?.buffer && !body.csv) throw createError(400, 'NO_FILE', 'Upload a CSV/XLSX file or paste CSV content.');
    const job = await importSvc.startImport(me, {
      format: isXlsx ? 'xlsx' : 'csv', fileName: file?.originalname, mode, mapping,
      csv: file?.buffer && !isXlsx ? file.buffer.toString('utf8') : body.csv,
      buffer: file?.buffer,
    });
    successResponse(res, job, 201);
  } catch (e) { next(e); }
}
export async function confirmImport(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await importSvc.confirmImport(vendorId(req), idParam(req, 'jobId'))); } catch (e) { next(e); }
}
export async function getJob(req: Request, res: Response, next: NextFunction) {
  try {
    const job = await importSvc.getJob(vendorId(req), idParam(req, 'jobId'));
    if (!job) throw createError(404, 'NOT_FOUND', 'Import job not found');
    successResponse(res, job);
  } catch (e) { next(e); }
}
export async function listJobs(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await importSvc.listJobs(vendorId(req))); } catch (e) { next(e); }
}
export async function exportProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ format: z.enum(['csv', 'xlsx']).default('csv'), status: z.string().max(30).optional() }).parse(req.body ?? {});
    successResponse(res, await importSvc.exportProducts(vendorId(req), body.format, body.status), 201);
  } catch (e) { next(e); }
}
export async function startSync(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ sourceUrl: z.string().url(), mapping: z.record(z.string(), z.string()).optional(), mode: z.enum(['create', 'upsert']).default('upsert') }).parse(req.body);
    successResponse(res, await importSvc.startCatalogSync(vendorId(req), body), 201);
  } catch (e) { next(e); }
}
