/**
 * Supplier network (manufacturers, wholesalers, distributors, dropshippers,
 * importers/exporters, brand owners, retail vendors).
 *
 * A supplier is an ordinary vendor account with a verification record. Its
 * catalogue, stock, orders, payments, settlement and messaging are the existing
 * vendor ones; this module adds verification, listing approval and trade terms.
 * Vendors without a supplier profile are not affected.
 */
import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { withFreshTenantContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { storePrivateFile, readPrivateFile } from '../middleware/upload.middleware.js';
import { notify } from './notification.service.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { catalogPlatformContext } from './storefront.service.js';
import { validateForPublish } from './vendorProduct.service.js';

type Tx = Prisma.TransactionClient;
const db = <T>(fn: (tx: Tx) => Promise<T>) => withFreshTenantContext(catalogPlatformContext(), fn);

export const SUPPLIER_TYPES = ['MANUFACTURER', 'WHOLESALE', 'DISTRIBUTOR', 'DROPSHIPPING', 'IMPORTER_EXPORTER', 'BRAND_OWNER', 'RETAIL_VENDOR'] as const;
export type SupplierType = (typeof SUPPLIER_TYPES)[number];
export const SUPPLIER_STATUSES = ['PENDING_VERIFICATION', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'SUSPENDED', 'RESTRICTED'] as const;
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];
export const DOC_TYPES = ['REGISTRATION_CERTIFICATE', 'TAX_DOCUMENT', 'FACTORY_PHOTO', 'BRAND_PROOF', 'PRODUCT_CERTIFICATE', 'INSPECTION_REPORT', 'OTHER'] as const;
type DocType = (typeof DOC_TYPES)[number];

type Field = 'tax_id' | 'manufacturing_categories' | 'capabilities' | 'export_experience' | 'shipping_capabilities';
/** What each supplier type must provide, and whether it may set wholesale prices. */
export const TYPE_RULES: Record<SupplierType, { fields: Field[]; documents: DocType[]; wholesale: boolean }> = {
  MANUFACTURER: { fields: ['tax_id', 'manufacturing_categories', 'capabilities'], documents: ['REGISTRATION_CERTIFICATE', 'FACTORY_PHOTO'], wholesale: true },
  WHOLESALE: { fields: ['tax_id'], documents: ['REGISTRATION_CERTIFICATE'], wholesale: true },
  DISTRIBUTOR: { fields: ['tax_id'], documents: ['REGISTRATION_CERTIFICATE'], wholesale: true },
  DROPSHIPPING: { fields: ['tax_id', 'shipping_capabilities'], documents: ['REGISTRATION_CERTIFICATE'], wholesale: false },
  IMPORTER_EXPORTER: { fields: ['tax_id', 'export_experience'], documents: ['REGISTRATION_CERTIFICATE'], wholesale: true },
  BRAND_OWNER: { fields: ['tax_id'], documents: ['REGISTRATION_CERTIFICATE', 'BRAND_PROOF'], wholesale: true },
  RETAIL_VENDOR: { fields: [], documents: ['REGISTRATION_CERTIFICATE'], wholesale: false },
};

/** Staff decisions. Submitting and resubmitting are supplier actions. */
export const STATUS_TRANSITIONS: Record<SupplierStatus, SupplierStatus[]> = {
  PENDING_VERIFICATION: ['UNDER_REVIEW', 'REJECTED'],
  UNDER_REVIEW: ['VERIFIED', 'REJECTED'],
  VERIFIED: ['RESTRICTED', 'SUSPENDED', 'UNDER_REVIEW'],
  RESTRICTED: ['VERIFIED', 'SUSPENDED'],
  SUSPENDED: ['VERIFIED', 'RESTRICTED', 'REJECTED'],
  REJECTED: [],
};

const LIVE = ['ACTIVE', 'PUBLISHED', 'SCHEDULED', 'FEATURED'];
const ON_SALE = ['ACTIVE', 'PUBLISHED', 'FEATURED'];

/**
 * A suspended supplier cannot sell, nor can one whose verification was taken
 * back. A vendor who was already selling and is applying for the first time
 * keeps the listings that were on sale before.
 */
const blockedFromSale = (s: { status: string; verified_at: Date | null }) =>
  s.status === 'SUSPENDED' || (!!s.verified_at && !['VERIFIED', 'RESTRICTED'].includes(s.status));

const short = z.string().trim().min(1).max(200);
const long = z.string().trim().max(3000).optional();
const list = z.array(z.string().trim().min(1).max(100)).max(30).default([]);
const countryCode = z.string().trim().length(2).regex(/^[A-Za-z]{2}$/, 'Use a two-letter country code').transform((c) => c.toUpperCase());

export const profileSchema = z.object({
  supplierType: z.enum(SUPPLIER_TYPES),
  businessName: short,
  country: countryCode,
  registrationNumber: z.string().trim().min(2).max(80),
  taxId: z.string().trim().max(80).optional(),
  address: z.string().trim().min(5).max(500),
  website: z.string().trim().max(300).url().regex(/^https?:\/\//i, 'Use an http(s) address').optional(),
  businessEmail: z.string().trim().email().max(200),
  businessPhone: z.string().trim().min(5).max(40),
  representativeName: short,
  representativeTitle: z.string().trim().max(120).optional(),
  manufacturingCategories: list,
  productCategories: list,
  capabilities: long,
  exportExperience: long,
  shippingCapabilities: long,
  paymentMethods: list,
}).strict();

export const listingSchema = z.object({
  leadTimeDays: z.number().int().min(0).max(365),
  dispatchDays: z.number().int().min(0).max(90),
  hsCode: z.string().trim().regex(/^[0-9.]{4,14}$/, 'Use digits, e.g. 8708.30').optional(),
  certifications: list,
  shipTo: z.array(countryCode).max(250).default([]),
  returnTerms: z.string().trim().min(5).max(2000),
}).strict();

const event = (actorId: number, action: string, supplierId: number, metadata?: Record<string, unknown>) =>
  recordAdminAudit(actorId, `supplier_${action}`, 'supplier_profile', supplierId, metadata);

async function ownProfile(tx: Tx, userId: number) {
  const profile = await tx.supplierProfile.findUnique({ where: { user_id: userId } });
  if (!profile) throw createError(404, 'SUPPLIER_NOT_REGISTERED', 'Register your business as a supplier first');
  return profile;
}

// ── Supplier side ──────────────────────────────────────────────

export async function saveProfile(userId: number, raw: unknown) {
  const input = profileSchema.parse(raw);
  const data = {
    supplier_type: input.supplierType, business_name: input.businessName, country: input.country,
    registration_number: input.registrationNumber.toUpperCase(), tax_id: input.taxId || null, address: input.address,
    website: input.website ?? null, business_email: input.businessEmail.toLowerCase(), business_phone: input.businessPhone,
    representative_name: input.representativeName, representative_title: input.representativeTitle || null,
    manufacturing_categories: input.manufacturingCategories, product_categories: input.productCategories,
    capabilities: input.capabilities || null, export_experience: input.exportExperience || null,
    shipping_capabilities: input.shippingCapabilities || null, payment_methods: input.paymentMethods,
  };
  try {
    const { profile, created } = await db(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId }, select: { tenant_id: true, vendor_profile: { select: { id: true } } } });
      if (!user?.vendor_profile || user.tenant_id == null) throw createError(403, 'VENDOR_REQUIRED', 'Supplier registration needs a vendor account');
      const current = await tx.supplierProfile.findUnique({ where: { user_id: userId } });
      if (!current) return { profile: await tx.supplierProfile.create({ data: { ...data, user_id: userId, tenant_id: user.tenant_id } }), created: true };
      // Verified identity details cannot be swapped out after the check.
      const locked = !['PENDING_VERIFICATION', 'REJECTED'].includes(current.status);
      const identity = ['supplier_type', 'business_name', 'country', 'registration_number', 'tax_id'] as const;
      if (locked && identity.some((key) => data[key] !== current[key])) {
        throw createError(409, 'IDENTITY_LOCKED', 'Business type, name, country and registration numbers cannot change once review has started. Contact marketplace support.');
      }
      return { profile: await tx.supplierProfile.update({ where: { id: current.id }, data }), created: false };
    });
    await event(userId, created ? 'registered' : 'profile_updated', profile.id);
    return profile;
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') throw createError(409, 'BUSINESS_ALREADY_REGISTERED', 'A supplier with this registration number is already on the marketplace');
    throw err;
  }
}

/** What still blocks submission for review. */
function missingFor(profile: Record<string, unknown> & { supplier_type: string }, documents: Array<{ doc_type: string; status: string }>) {
  const rules = TYPE_RULES[profile.supplier_type as SupplierType];
  const missing = rules.fields.filter((f) => { const v = profile[f]; return Array.isArray(v) ? v.length === 0 : !v; }) as string[];
  for (const type of rules.documents) {
    if (!documents.some((d) => d.doc_type === type && d.status !== 'REJECTED')) missing.push(`document:${type}`);
  }
  return missing;
}

export function myProfile(userId: number) {
  return db(async (tx) => {
    const profile = await tx.supplierProfile.findUnique({ where: { user_id: userId } });
    if (!profile) return { profile: null, documents: [], missing: [], listings: {}, rules: TYPE_RULES };
    const documents = await tx.supplierDocument.findMany({ where: { supplier_id: profile.id }, orderBy: { created_at: 'desc' },
      select: { id: true, doc_type: true, file_name: true, status: true, size: true, created_at: true } });
    const counts = await tx.product.groupBy({ by: ['status'], where: { vendor_id: userId }, _count: { _all: true } });
    return { profile, documents, missing: missingFor(profile, documents), rules: TYPE_RULES,
      listings: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
  });
}

/** Sends a draft or rejected application to the review queue. */
export async function submit(userId: number) {
  const profile = await db(async (tx) => {
    const current = await ownProfile(tx, userId);
    if (current.status !== 'REJECTED' && !(current.status === 'PENDING_VERIFICATION' && !current.submitted_at)) {
      throw createError(409, 'ALREADY_SUBMITTED', 'This application is already with the marketplace');
    }
    const documents = await tx.supplierDocument.findMany({ where: { supplier_id: current.id } });
    const missing = missingFor(current, documents);
    if (missing.length) throw createError(400, 'APPLICATION_INCOMPLETE', `Still needed: ${missing.join(', ')}`);
    return tx.supplierProfile.update({ where: { id: current.id }, data: { status: 'PENDING_VERIFICATION', status_reason: null, submitted_at: new Date() } });
  });
  await event(userId, 'submitted', profile.id);
  return profile;
}

// ── Private verification documents ─────────────────────────────

const DOC_MIME: Record<string, (b: Buffer) => boolean> = {
  'application/pdf': (b) => b.subarray(0, 5).toString() === '%PDF-',
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
};

export async function uploadDocument(userId: number, input: { docType: DocType; fileName: string; mime: string; bytes: Buffer }) {
  if (!DOC_MIME[input.mime]?.(input.bytes)) throw createError(422, 'INVALID_DOCUMENT', 'Upload a PDF, JPEG or PNG whose content matches its type');
  if (input.bytes.length > 8 * 1024 * 1024) throw createError(413, 'UPLOAD_TOO_LARGE', 'Documents are limited to 8 MB');
  const profile = await db(async (tx) => {
    const current = await ownProfile(tx, userId);
    if (await tx.supplierDocument.count({ where: { supplier_id: current.id } }) >= 50) throw createError(429, 'DOCUMENT_LIMIT', 'Document limit reached');
    return current;
  });
  const id = crypto.randomUUID();
  const sha256 = crypto.createHash('sha256').update(input.bytes).digest('hex');
  await storePrivateFile(input.bytes, profile.tenant_id, id, sha256, 'supplier');
  const doc = await db((tx) => tx.supplierDocument.create({
    data: { id, tenant_id: profile.tenant_id, supplier_id: profile.id, doc_type: input.docType,
      file_name: input.fileName.replace(/[^\w.\- ]/g, '_').slice(0, 120), mime_type: input.mime, size: input.bytes.length, sha256 },
    select: { id: true, doc_type: true, file_name: true, status: true },
  }));
  await event(userId, 'document_uploaded', profile.id, { documentId: id, docType: input.docType });
  return doc;
}

export async function downloadDocument(actor: { userId: number; staff?: Staff }, id: string) {
  const doc = await db(async (tx) => {
    const row = await tx.supplierDocument.findUnique({ where: { id } });
    const supplier = row && await tx.supplierProfile.findUnique({ where: { id: row.supplier_id } });
    const staff = actor.staff && (actor.staff.scope === 'all' || actor.staff.scope === supplier?.tenant_id);
    // The same answer whether it is missing or someone else's.
    if (!row || !supplier || (!staff && supplier.user_id !== actor.userId)) throw createError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    return row;
  });
  await event(actor.userId, 'document_accessed', doc.supplier_id, { documentId: id });
  return { doc, bytes: await readPrivateFile(doc.tenant_id, doc.id, doc.sha256, doc.size, 'supplier') };
}

// ── Listings ───────────────────────────────────────────────────

export function myListings(userId: number) {
  return db(async (tx) => {
    const supplier = await ownProfile(tx, userId);
    const products = await tx.product.findMany({ where: { vendor_id: userId, status: { not: 'ARCHIVED' } }, orderBy: { updated_at: 'desc' }, take: 200,
      select: { id: true, name: true, sku: true, status: true, stock: true, price: true, wholesale_price: true, min_order_qty: true, currency: true, country_of_origin: true } });
    const terms = await tx.supplierListing.findMany({ where: { supplier_id: supplier.id } });
    const byId = new Map(terms.map((t) => [t.product_id, t]));
    return products.map((p) => ({ ...p, terms: byId.get(p.id) ?? null }));
  });
}

/** Saves the trade terms of an existing product and queues it for approval. */
export async function submitListing(userId: number, productId: number, raw: unknown) {
  const input = listingSchema.parse(raw);
  const check = await validateForPublish(userId, productId);
  return db(async (tx) => {
    const supplier = await ownProfile(tx, userId);
    const product = await tx.product.findFirst({ where: { id: productId, vendor_id: userId } });
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    if (product.wholesale_price) {
      if (!TYPE_RULES[supplier.supplier_type as SupplierType].wholesale) throw createError(400, 'WHOLESALE_NOT_ALLOWED', 'Your supplier type cannot set a wholesale price');
      // Checkout charges the wholesale price from the minimum quantity upwards.
      if (product.min_order_qty < 2) throw createError(400, 'WHOLESALE_NEEDS_MOQ', 'A wholesale price needs a minimum order quantity of 2 or more');
    }
    const data = { lead_time_days: input.leadTimeDays, dispatch_days: input.dispatchDays, hs_code: input.hsCode ?? null,
      certifications: input.certifications, ship_to: input.shipTo, return_terms: input.returnTerms };
    await tx.supplierListing.upsert({ where: { product_id: productId }, update: data, create: { ...data, product_id: productId, supplier_id: supplier.id, tenant_id: supplier.tenant_id } });
    let status: string = product.status;
    if (['DRAFT', 'REJECTED', 'INACTIVE', 'SUSPENDED'].includes(status)) {
      if (!check.ok) throw createError(400, 'NOT_READY', check.missing.join(' '));
      await tx.product.update({ where: { id: productId }, data: { status: 'PENDING_REVIEW' } });
      await tx.productStatusHistory.create({ data: { product_id: productId, tenant_id: product.tenant_id, from_status: product.status, to_status: 'PENDING_REVIEW', changed_by: userId, note: 'Supplier listing submitted' } });
      status = 'PENDING_REVIEW';
    }
    return { productId, status };
  });
}

/**
 * Called by every vendor path that can put a product on sale. Supplier listings
 * need a verified supplier and marketplace approval.
 */
export async function supplierNeedsReview(tx: Tx, vendorId: number, from: string, to: string): Promise<boolean> {
  if (!LIVE.includes(to)) return false;
  const supplier = await tx.supplierProfile.findUnique({ where: { user_id: vendorId }, select: { status: true, verified_at: true } });
  if (!supplier) return false;
  if (blockedFromSale(supplier)) return true;
  // What is already on sale stays on sale.
  if (ON_SALE.includes(from)) return false;
  // Anything new needs a verified supplier and an approved listing.
  // SCHEDULED was only reachable for a supplier after approval.
  return !(supplier.status === 'VERIFIED' && ['APPROVED', 'SCHEDULED'].includes(from));
}

/** Checkout gate: only approved suppliers sell, and only to countries they ship to. */
export async function assertSuppliersPurchasable(tx: Tx, productIds: number[], shippingCountry?: string | null) {
  const products = await tx.product.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true, vendor_id: true } });
  const suppliers = await db((c) => c.supplierProfile.findMany({ where: { user_id: { in: products.map((p) => p.vendor_id) } }, select: { user_id: true, status: true, verified_at: true } }));
  if (!suppliers.length) return;
  const terms = await db((c) => c.supplierListing.findMany({ where: { product_id: { in: productIds } }, select: { product_id: true, ship_to: true } }));
  for (const product of products) {
    const supplier = suppliers.find((s) => s.user_id === product.vendor_id);
    if (!supplier) continue;
    if (blockedFromSale(supplier)) {
      throw createError(409, 'SUPPLIER_UNAVAILABLE', `${product.name} is not available from this supplier. Remove it to continue.`);
    }
    const shipTo = terms.find((t) => t.product_id === product.id)?.ship_to ?? [];
    if (shipTo.length && !shipTo.includes((shippingCountry ?? '').trim().toUpperCase())) {
      throw createError(409, 'DESTINATION_NOT_SUPPORTED', `${product.name} does not ship to this destination`);
    }
  }
}

// ── Staff side ─────────────────────────────────────────────────

/** Admins act inside their own marketplace tenant; super admins across all. */
export interface Staff { userId: number; scope: number | 'all' }
export async function staffFor(userId: number): Promise<Staff> {
  const user = await db((tx) => tx.user.findUniqueOrThrow({ where: { id: userId }, select: { tenant_id: true, role: { select: { name: true } } } }));
  if (user.role?.name === 'SUPER_ADMIN') return { userId, scope: 'all' };
  if (user.tenant_id == null) throw createError(403, 'FORBIDDEN', 'Your account is not assigned to a marketplace');
  return { userId, scope: user.tenant_id };
}
const scoped = (staff: Staff) => (staff.scope === 'all' ? {} : { tenant_id: staff.scope });

async function staffProfile(tx: Tx, staff: Staff, supplierId: number) {
  const profile = await tx.supplierProfile.findFirst({ where: { id: supplierId, ...scoped(staff) } });
  if (!profile) throw createError(404, 'SUPPLIER_NOT_FOUND', 'Supplier not found');
  return profile;
}

export function listSuppliers(staff: Staff, q: { status?: SupplierStatus; type?: SupplierType; country?: string; search?: string; page: number }) {
  return db(async (tx) => {
    const where: Prisma.SupplierProfileWhereInput = {
      ...scoped(staff), ...(q.status ? { status: q.status } : {}), ...(q.type ? { supplier_type: q.type } : {}),
      ...(q.country ? { country: q.country.toUpperCase() } : {}),
      ...(q.search ? { business_name: { contains: q.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      tx.supplierProfile.findMany({ where, orderBy: { created_at: 'desc' }, skip: (q.page - 1) * 25, take: 25 }),
      tx.supplierProfile.count({ where }),
    ]);
    return { items, total, page: q.page };
  });
}

export function supplierDetail(staff: Staff, supplierId: number) {
  return db(async (tx) => {
    const profile = await staffProfile(tx, staff, supplierId);
    const documents = await tx.supplierDocument.findMany({ where: { supplier_id: profile.id }, orderBy: { created_at: 'desc' },
      select: { id: true, doc_type: true, file_name: true, status: true, size: true, created_at: true } });
    const history = await tx.auditLog.findMany({ where: { entity_type: 'supplier_profile', entity_id: profile.id }, orderBy: { created_at: 'desc' }, take: 50,
      select: { action_type: true, user_id: true, metadata: true, created_at: true } });
    return { profile, documents, history, missing: missingFor(profile, documents), allowed: STATUS_TRANSITIONS[profile.status as SupplierStatus] };
  });
}

export async function reviewDocument(staff: Staff, documentId: string, status: 'APPROVED' | 'REJECTED') {
  const doc = await db(async (tx) => {
    const row = await tx.supplierDocument.findFirst({ where: { id: documentId, ...scoped(staff) } });
    if (!row) throw createError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    return tx.supplierDocument.update({ where: { id: row.id }, data: { status, reviewed_by: staff.userId }, select: { id: true, status: true, supplier_id: true } });
  });
  await event(staff.userId, `document_${status.toLowerCase()}`, doc.supplier_id, { documentId });
  return doc;
}

export async function setStatus(staff: Staff, supplierId: number, status: SupplierStatus, reason?: string) {
  const { profile, from, hidden } = await db(async (tx) => {
    const current = await staffProfile(tx, staff, supplierId);
    if (current.user_id === staff.userId) throw createError(403, 'SELF_REVIEW', 'You cannot review your own business');
    if (!STATUS_TRANSITIONS[current.status as SupplierStatus].includes(status)) {
      throw createError(400, 'INVALID_TRANSITION', `A ${current.status} supplier cannot become ${status}`);
    }
    if (['REJECTED', 'SUSPENDED', 'RESTRICTED'].includes(status) && !reason?.trim()) throw createError(400, 'REASON_REQUIRED', 'Give the supplier a reason');
    if (status === 'VERIFIED') {
      if (!current.submitted_at) throw createError(409, 'NOT_SUBMITTED', 'The supplier has not submitted the application');
      const approved = await tx.supplierDocument.findMany({ where: { supplier_id: current.id, status: 'APPROVED' }, select: { doc_type: true } });
      const unchecked = TYPE_RULES[current.supplier_type as SupplierType].documents.filter((t) => !approved.some((d) => d.doc_type === t));
      if (unchecked.length) throw createError(409, 'DOCUMENTS_NOT_APPROVED', `Approve these documents first: ${unchecked.join(', ')}`);
    }
    // Compare-and-set so two reviewers cannot both decide.
    const changed = await tx.supplierProfile.updateMany({ where: { id: current.id, status: current.status },
      data: { status, status_reason: reason?.trim() || null, reviewed_by: staff.userId, ...(status === 'VERIFIED' ? { verified_at: new Date() } : {}) } });
    if (!changed.count) throw createError(409, 'STATUS_CHANGED', 'Someone else updated this supplier. Reload and try again.');
    const approved = status === 'VERIFIED' || status === 'RESTRICTED';
    // A first application leaves the vendor's existing standing alone.
    if (approved || status === 'SUSPENDED' || current.verified_at) {
      await tx.vendorProfile.updateMany({ where: { user_id: current.user_id }, data: { is_verified: approved } });
    }
    let taken: number[] = [];
    if (status === 'SUSPENDED' || (status === 'REJECTED' && current.verified_at)) {
      const live = await tx.product.findMany({ where: { vendor_id: current.user_id, status: { in: ['ACTIVE', 'PUBLISHED', 'SCHEDULED', 'FEATURED', 'APPROVED', 'OUT_OF_STOCK'] } }, select: { id: true, status: true, tenant_id: true } });
      taken = live.map((p) => p.id);
      if (taken.length) {
        await tx.product.updateMany({ where: { id: { in: taken } }, data: { status: 'SUSPENDED' } });
        await tx.productStatusHistory.createMany({ data: live.map((p) => ({ product_id: p.id, tenant_id: p.tenant_id, from_status: p.status, to_status: 'SUSPENDED' as const, changed_by: staff.userId, note: `Supplier ${status.toLowerCase()}` })) });
      }
    }
    return { profile: { ...current, status }, from: current.status, hidden: taken };
  });
  if (hidden.length) await refreshCatalogue(hidden);
  await event(staff.userId, status.toLowerCase(), profile.id, { from, reason: reason?.trim(), listingsSuspended: hidden.length });
  await notify(profile.user_id, { type: 'SYSTEM', title: `Supplier status: ${status.replace('_', ' ').toLowerCase()}`, body: reason?.trim() || undefined, data: { link: '/supplier' } });
  return { id: profile.id, status, listingsSuspended: hidden.length };
}

/** Drops caches and re-indexes products whose sale state changed. */
async function refreshCatalogue(productIds: number[]) {
  const { invalidateCatalogCaches, reindexProducts } = await import('./product.service.js');
  for (const id of productIds) invalidateCatalogCaches(id);
  await reindexProducts(productIds);
}

export function pendingListings(staff: Staff) {
  return db(async (tx) => {
    const suppliers = await tx.supplierProfile.findMany({ where: scoped(staff), select: { id: true, user_id: true, business_name: true, status: true, country: true } });
    const products = await tx.product.findMany({ where: { status: 'PENDING_REVIEW', vendor_id: { in: suppliers.map((s) => s.user_id) } }, orderBy: { updated_at: 'asc' }, take: 100,
      select: { id: true, name: true, description: true, vendor_id: true, price: true, wholesale_price: true, min_order_qty: true, currency: true, stock: true, images: true, country_of_origin: true } });
    const terms = await tx.supplierListing.findMany({ where: { product_id: { in: products.map((p) => p.id) } } });
    return products.map((p) => ({ ...p, supplier: suppliers.find((s) => s.user_id === p.vendor_id)!, terms: terms.find((t) => t.product_id === p.id) ?? null }));
  });
}

export async function reviewListing(staff: Staff, productId: number, approve: boolean, note?: string) {
  if (!approve && !note?.trim()) throw createError(400, 'REASON_REQUIRED', 'Say why the listing is rejected');
  const { vendorId, name, supplierId } = await db(async (tx) => {
    const product = await tx.product.findUnique({ where: { id: productId } });
    const supplier = product && await tx.supplierProfile.findFirst({ where: { user_id: product.vendor_id, ...scoped(staff) } });
    if (!product || !supplier) throw createError(404, 'LISTING_NOT_FOUND', 'Listing not found');
    if (approve) {
      if (supplier.status !== 'VERIFIED') throw createError(409, 'SUPPLIER_NOT_VERIFIED', 'Verify the supplier before approving its listings');
      if (!await tx.supplierListing.findUnique({ where: { product_id: productId } })) throw createError(409, 'TERMS_MISSING', 'The supplier has not provided trade terms');
    }
    const status = approve ? 'ACTIVE' : 'REJECTED';
    const changed = await tx.product.updateMany({ where: { id: productId, status: 'PENDING_REVIEW' }, data: { status, ...(approve ? { published_at: new Date() } : {}) } });
    if (!changed.count) throw createError(409, 'NOT_PENDING', 'This listing is not awaiting review');
    await tx.productStatusHistory.create({ data: { product_id: productId, tenant_id: product.tenant_id, from_status: 'PENDING_REVIEW', to_status: status, changed_by: staff.userId, note } });
    return { vendorId: product.vendor_id, name: product.name, supplierId: supplier.id };
  });
  await refreshCatalogue([productId]);
  await event(staff.userId, approve ? 'listing_approved' : 'listing_rejected', supplierId, { productId, note });
  await notify(vendorId, { type: 'SYSTEM', title: `${name} was ${approve ? 'approved' : 'rejected'}`, body: note?.trim() || undefined, data: { link: '/supplier' } });
  return { productId, status: approve ? 'ACTIVE' : 'REJECTED' };
}
