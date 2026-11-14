// ============================================================
// WMPC — WINDELS Barcode & Label Studio — HTTP controller.
//
// Every route behind `authenticate`: generation is a signed-in
// capability, not an anonymous endpoint. Validation happens in
// the services (single source of truth for symbology rules);
// this layer only authenticates, shape-checks with zod, records
// activity and shapes responses.
// ============================================================

import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import * as studio from '../services/labelStudio.service.js';
import * as barcode from '../services/barcodeStudio.service.js';
import { recordAdminAudit } from '../services/adminAudit.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantContext, getServiceContext } from '../config/database.js';

function userId(req: Request): number {
  if (!req.user?.userId) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user.userId;
}

function isSuperAdmin(req: Request): boolean {
  return req.user?.roleName === 'SUPER_ADMIN';
}

const renderOptionsSchema = z.object({
  scale: z.number().int().min(1).max(10).optional(),
  height: z.number().min(1).max(200).optional(),
  width: z.number().min(10).max(200).optional(),
  margin: z.number().int().min(0).max(20).optional(),
  rotation: z.enum(['N', 'L', 'R', 'B']).optional(),
  humanReadable: z.boolean().optional(),
  foreground: z.string().regex(/^[0-9A-Fa-f]{6}$/).optional(),
  background: z.string().regex(/^[0-9A-Fa-f]{6}$/).optional(),
  errorCorrectionLevel: z.enum(['L', 'M', 'Q', 'H']).optional(),
}).strict().optional();

// ------------------------------------------------------------------
// Caller profile (business-card convenience)
// ------------------------------------------------------------------

export async function studioProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const uid = userId(req);
    const user = await withTenantContext(getServiceContext('barcodeStudio.service'), (tx) =>
      tx.user.findUnique({
        where: { id: uid },
        select: {
          first_name: true,
          last_name: true,
          email: true,
          phone: true,
          vendor_profile: { select: { business_name: true } },
        },
      }),
    );
    if (!user) throw createError(404, 'USER_NOT_FOUND', 'Account not found.');
    successResponse(res, {
      fullName: `${user.first_name} ${user.last_name}`.trim(),
      email: user.email,
      phone: user.phone ?? '',
      company: user.vendor_profile?.business_name ?? null,
      // WMPC storefronts are addressed by vendor user id — only offered when
      // the caller actually has a vendor profile.
      storefrontPath: user.vendor_profile ? `/stores/${uid}` : null,
    });
  } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// Symbologies
// ------------------------------------------------------------------

export async function symbologies(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, { symbologies: barcode.SYMOLOGIES });
  } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// Barcodes
// ------------------------------------------------------------------

export async function validateBarcode(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      symbology: z.string().min(1).max(40),
      data: z.string().max(4000),
    }).strict().parse(req.body);
    successResponse(res, barcode.validateBarcodeInput(body.symbology, body.data));
  } catch (error) { next(error); }
}

export async function generateBarcodeHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      symbology: z.string().min(1).max(40),
      data: z.string().max(4000),
      format: z.enum(['PNG', 'SVG']).default('PNG'),
      options: renderOptionsSchema,
    }).strict().parse(req.body);

    try {
      const result = await barcode.generateBarcode(body);
      await studio.recordGeneration(userId(req), 'BARCODE', result.symbology, {
        format: result.format,
        length: result.encoded.length,
        warnings: result.warnings.length,
      }, result.format, 'SUCCESS');
      successResponse(res, result);
    } catch (error) {
      const appError = error as { code?: string; message?: string };
      if (appError.code === 'INVALID_BARCODE_DATA' || appError.code === 'BARCODE_ENCODING_FAILED' || appError.code === 'INVALID_RENDER_OPTIONS') {
        await studio.recordGeneration(userId(req), 'BARCODE', body.symbology, { format: body.format, reason: appError.code }, body.format, 'FAILED', appError.code);
      }
      throw error;
    }
  } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// QR codes
// ------------------------------------------------------------------

const qrPayloadSchema = z.discriminatedUnion('payloadType', [
  z.object({ payloadType: z.literal('URL'), url: z.string().min(1).max(2048), options: renderOptionsSchema }).strict(),
  z.object({ payloadType: z.literal('TEXT'), text: z.string().min(1).max(4000), options: renderOptionsSchema }).strict(),
  z.object({
    payloadType: z.literal('VCARD'),
    fullName: z.string().min(1).max(120),
    organisation: z.string().max(160).optional(),
    company: z.string().max(160).optional(),
    title: z.string().max(160).optional(),
    phone: z.string().max(40).optional(),
    email: z.string().max(200).optional(),
    website: z.string().max(300).optional(),
    address: z.string().max(300).optional(),
    note: z.string().max(500).optional(),
    options: renderOptionsSchema,
  }).strict(),
  z.object({
    payloadType: z.literal('MECARD'),
    fullName: z.string().min(1).max(120),
    phone: z.string().max(40).optional(),
    email: z.string().max(200).optional(),
    website: z.string().max(300).optional(),
    address: z.string().max(300).optional(),
    options: renderOptionsSchema,
  }).strict(),
  z.object({
    payloadType: z.literal('EMAIL'),
    recipient: z.string().min(3).max(200),
    subject: z.string().max(200).optional(),
    message: z.string().max(2000).optional(),
    options: renderOptionsSchema,
  }).strict(),
  z.object({
    payloadType: z.literal('PHONE'),
    recipient: z.string().min(7).max(40),
    options: renderOptionsSchema,
  }).strict(),
  z.object({
    payloadType: z.literal('SMS'),
    recipient: z.string().min(7).max(40),
    message: z.string().max(1000).optional(),
    options: renderOptionsSchema,
  }).strict(),
  z.object({
    payloadType: z.literal('WIFI'),
    ssid: z.string().min(1).max(100),
    password: z.string().max(120).optional(),
    encryption: z.enum(['WPA', 'WEP', 'nopass']).optional(),
    hidden: z.boolean().optional(),
    options: renderOptionsSchema,
  }).strict(),
  z.object({ payloadType: z.literal('PRODUCT'), productPath: z.string().min(1).max(200), options: renderOptionsSchema }).strict(),
  z.object({ payloadType: z.literal('ORDER'), orderNumber: z.string().min(4).max(40), options: renderOptionsSchema }).strict(),
  z.object({ payloadType: z.literal('PAYMENT_REF'), text: z.string().min(4).max(80), options: renderOptionsSchema }).strict(),
]);

export async function generateQrHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const body = qrPayloadSchema.parse(req.body);
    const format = z.enum(['PNG', 'SVG']).default('PNG').parse((req.body as { format?: string }).format ?? 'PNG');
    try {
      const result = await barcode.generateQr({ ...body, format });
      // History records the PAYLOAD TYPE only — never the payload contents
      // (a vCard or Wi-Fi payload is personal/credential data).
      await studio.recordGeneration(userId(req), 'QR', 'QR_CODE', {
        payloadType: result.payloadType,
        format: result.format,
        ecLevel: result.errorCorrectionLevel,
        payloadLength: result.payload.length,
      }, result.format, 'SUCCESS');
      successResponse(res, result);
    } catch (error) {
      const appError = error as { code?: string };
      if (appError.code && appError.code.startsWith('QR_')) {
        await studio.recordGeneration(userId(req), 'QR', 'QR_CODE', { payloadType: (body as { payloadType: string }).payloadType, reason: appError.code }, format, 'FAILED', appError.code);
      }
      throw error;
    }
  } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// Templates
// ------------------------------------------------------------------

export async function templates(req: Request, res: Response, next: NextFunction) {
  try {
    const policy = await studio.loadStudioPolicy();
    const uid = userId(req);
    const saved = await studio.listSavedTemplates(uid);
    const builtins = studio.BUILTIN_TEMPLATES;
    const planned = policy.show_planned_templates
      ? studio.PLANNED_TEMPLATES.map(({ requires, ...t }) => ({ ...t, requires }))
      : [];
    successResponse(res, { builtins, planned, saved, policy });
  } catch (error) { next(error); }
}

const saveTemplateSchema = z.object({
  name: z.string().min(2).max(80),
  kind: z.string().max(40).default('GENERIC_LABEL'),
  scope: z.enum(['PRIVATE', 'SHARED']).default('PRIVATE'),
  definition: z.unknown(),
  isDefault: z.boolean().optional(),
}).strict();

export async function createTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const body = saveTemplateSchema.parse(req.body);
    const policy = await studio.loadStudioPolicy();
    if (!policy.custom_templates_enabled) {
      throw createError(403, 'CUSTOM_TEMPLATES_DISABLED', 'Saving custom templates is disabled by the platform policy.');
    }
    if (body.scope === 'SHARED') {
      if (!policy.shared_templates_enabled) {
        throw createError(403, 'SHARED_TEMPLATES_DISABLED', 'Shared templates are disabled by the platform policy.');
      }
      if (!isSuperAdmin(req)) throw createError(403, 'SHARED_TEMPLATE_FORBIDDEN', 'Only Super Admins can publish shared templates.');
    }
    successResponse(res, await studio.saveTemplate(userId(req), body), 201);
  } catch (error) { next(error); }
}

export async function deleteTemplateHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw createError(400, 'INVALID_ID', 'Invalid template id.');
    await studio.deleteTemplate(userId(req), id, isSuperAdmin(req));
    successResponse(res, { deleted: true });
  } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// Label rendering
// ------------------------------------------------------------------

export async function renderLabel(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      templateId: z.string().max(80).optional(),
      definition: z.unknown().optional(),
      fields: z.record(z.string(), z.unknown()).optional(),
      format: z.enum(['PDF', 'PNG']).default('PDF'),
      barcodeOptions: renderOptionsSchema,
    }).strict().parse(req.body);

    // Saved-template ids are numeric and resolved through the owner's rows;
    // built-in ids are strings.
    let definition = body.definition;
    let templateId = body.templateId;
    if (!definition && templateId && /^\d+$/.test(templateId)) {
      const saved = await studio.getSavedTemplate(userId(req), Number(templateId));
      if (!saved) throw createError(404, 'TEMPLATE_NOT_FOUND', 'Template not found.');
      definition = saved.definition;
      templateId = undefined;
    }

    const fields: Record<string, string> = {};
    for (const [k, v] of Object.entries(body.fields ?? {})) fields[k] = v === undefined || v === null ? '' : String(v);

    try {
      const rendered = await studio.renderLabelPdf({ templateId, definition, fields, format: body.format, barcodeOptions: body.barcodeOptions });
      await studio.recordGeneration(userId(req), 'LABEL', null, {
        templateId: rendered.templateId ?? (templateId ?? 'custom'),
        format: rendered.format,
        widthMm: rendered.widthMm,
        heightMm: rendered.heightMm,
      }, rendered.format, 'SUCCESS');
      successResponse(res, rendered);
    } catch (error) {
      const appError = error as { code?: string };
      if (appError.code && ['INVALID_TEMPLATE_DEFINITION', 'TEMPLATE_NOT_IMPLEMENTED', 'INVALID_BARCODE_DATA', 'BARCODE_ENCODING_FAILED'].includes(appError.code)) {
        await studio.recordGeneration(userId(req), 'LABEL', null, { templateId: templateId ?? 'custom', reason: appError.code }, body.format, 'FAILED', appError.code);
      }
      throw error;
    }
  } catch (error) { next(error); }
}

export async function renderBusinessCard(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      card: z.object({
        fullName: z.string().min(1).max(120),
        title: z.string().max(160).optional(),
        company: z.string().max(160).optional(),
        phone: z.string().max(40).optional(),
        email: z.string().max(200).optional(),
        website: z.string().max(300).optional(),
        address: z.string().max(300).optional(),
        note: z.string().max(500).optional(),
      }).strict(),
      format: z.enum(['PDF', 'PNG']).default('PDF'),
    }).strict().parse(req.body);

    const rendered = await studio.renderBusinessCard({ card: body.card, format: body.format });
    await studio.recordGeneration(userId(req), 'BUSINESS_CARD', 'QR_CODE', {
      format: rendered.format,
      hasPhone: Boolean(body.card.phone),
      hasEmail: Boolean(body.card.email),
    }, rendered.format, 'SUCCESS');
    successResponse(res, rendered);
  } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// Shipping labels from real orders
// ------------------------------------------------------------------

export async function shippingOrders(req: Request, res: Response, next: NextFunction) {
  try {
    const q = String(req.query.q ?? '').trim().slice(0, 60);
    const uid = userId(req);
    const role = req.user?.roleName ?? 'CUSTOMER';
    const take = Math.min(50, Math.max(1, Number(req.query.take ?? 20) || 20));

    const where: Record<string, unknown> = {};
    if (role === 'VENDOR') where.vendor_id = uid;
    else if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') where.customer_id = uid;
    if (q) where.order_number = { contains: q, mode: 'insensitive' };

    const orders = await withTenantContext(getServiceContext('barcodeStudio.service'), (tx) =>
      tx.order.findMany({
        where,
        orderBy: { created_at: 'desc' },
        take,
        select: {
          id: true,
          order_number: true,
          status: true,
          total_amount: true,
          currency: true,
          shipping_address: true,
          created_at: true,
          customer: { select: { first_name: true, last_name: true, email: true } },
          vendor: { select: { first_name: true, last_name: true, vendor_profile: { select: { business_name: true } } } },
          shipments: { select: { tracking_number: true, provider_tracking_ref: true, tracking_url: true }, take: 1 },
        },
      }),
    );
    successResponse(res, {
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.order_number,
        status: o.status,
        total: `${o.total_amount} ${o.currency}`,
        hasShippingAddress: Boolean(o.shipping_address),
        hasTracking: Boolean(o.shipments?.[0]?.provider_tracking_ref || o.shipments?.[0]?.tracking_number),
        createdAt: o.created_at,
      })),
    });
  } catch (error) { next(error); }
}

async function loadOrderForLabel(req: Request, orderId: number) {
  const uid = userId(req);
  const role = req.user?.roleName ?? 'CUSTOMER';
  return withTenantContext(getServiceContext('barcodeStudio.service'), async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        customer: { select: { first_name: true, last_name: true, email: true, phone: true } },
        vendor: { select: { first_name: true, last_name: true, vendor_profile: { select: { business_name: true } } } },
        shipments: { take: 1 },
      },
    });
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found.');
    const owns = order.customer_id === uid || order.vendor_id === uid;
    const privileged = role === 'ADMIN' || role === 'SUPER_ADMIN';
    if (!owns && !privileged) throw createError(403, 'ORDER_FORBIDDEN', 'You can only label your own orders.');
    return order;
  });
}

export async function createShippingLabel(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      orderId: z.number().int().positive(),
      format: z.enum(['PDF', 'PNG']).default('PDF'),
    }).strict().parse(req.body);

    const order = await loadOrderForLabel(req, body.orderId);
    const fields = studio.buildShippingFields(order as never);
    const rendered = await studio.renderLabelPdf({ templateId: 'shipping_label_4x6', fields, format: body.format });
    await studio.recordGeneration(userId(req), 'SHIPPING_LABEL', null, {
      orderNumber: order.order_number,
      format: rendered.format,
      trackingProvided: fields.tracking !== 'Not assigned — not carrier confirmed',
    }, rendered.format, 'SUCCESS');
    successResponse(res, { ...rendered, orderNumber: order.order_number, tracking: fields.tracking, carrierConfirmed: false });
  } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// Bulk generation
// ------------------------------------------------------------------

const bulkInputSchema = z.object({
  kind: z.enum(['BARCODE', 'LABEL']),
  csv: z.string().min(1).max(2_000_000),
  dataColumn: z.string().max(60).optional(),
  symbology: z.string().max(40).optional(),
  templateId: z.string().max(80).optional(),
  definition: z.unknown().optional(),
  options: renderOptionsSchema,
}).strict();

export async function bulkPreview(req: Request, res: Response, next: NextFunction) {
  try {
    const body = bulkInputSchema.parse(req.body);
    const policy = await studio.loadStudioPolicy();
    if (!policy.bulk_generation_enabled) {
      throw createError(403, 'BULK_GENERATION_DISABLED', 'Bulk generation is disabled by the platform policy.');
    }
    const parsed = studio.parseCsv(body.csv);
    const sample = parsed.rows.slice(0, 10).map((r, i) => ({ row: i + 2, ...r }));
    successResponse(res, {
      headers: parsed.headers,
      rowCount: parsed.rows.length,
      rowErrors: parsed.errors,
      sample,
      maxRows: studio.MAX_BULK_ROWS,
      inlineLimit: policy.max_inline_rows,
    });
  } catch (error) { next(error); }
}

export async function createBulkJob(req: Request, res: Response, next: NextFunction) {
  try {
    const body = bulkInputSchema.parse(req.body);
    const policy = await studio.loadStudioPolicy();
    if (!policy.bulk_generation_enabled) {
      throw createError(403, 'BULK_GENERATION_DISABLED', 'Bulk generation is disabled by the platform policy.');
    }
    const outcome = await studio.createBulkJob(userId(req), body);
    successResponse(res, outcome, outcome.results ? 201 : 202);
  } catch (error) { next(error); }
}

export async function listBulkJobsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, { jobs: await studio.listBulkJobs(userId(req)) });
  } catch (error) { next(error); }
}

export async function getBulkJobHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw createError(400, 'INVALID_ID', 'Invalid job id.');
    successResponse(res, await studio.getBulkJob(userId(req), id));
  } catch (error) { next(error); }
}

export async function processBulkJobHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw createError(400, 'INVALID_ID', 'Invalid job id.');
    successResponse(res, await studio.processBulkJob(id, userId(req)));
  } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// History
// ------------------------------------------------------------------

export async function history(req: Request, res: Response, next: NextFunction) {
  try {
    const limit = Number(req.query.limit ?? 50);
    successResponse(res, { history: await studio.listHistory(userId(req), limit) });
  } catch (error) { next(error); }
}

// ------------------------------------------------------------------
// Super Admin policy
// ------------------------------------------------------------------

export async function getPolicy(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await studio.loadStudioPolicy());
  } catch (error) { next(error); }
}

export async function putPolicy(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      studio_enabled: z.boolean().optional(),
      bulk_generation_enabled: z.boolean().optional(),
      custom_templates_enabled: z.boolean().optional(),
      shared_templates_enabled: z.boolean().optional(),
      show_planned_templates: z.boolean().optional(),
      max_inline_rows: z.number().int().min(10).max(studio.MAX_INLINE_BULK_ROWS).optional(),
      reason: z.string().max(300).optional(),
    }).strict().parse(req.body);
    const { reason, ...patch } = body;
    const uid = userId(req);
    const policy = await studio.saveStudioPolicy(patch, uid);
    await recordAdminAudit(uid, 'barcode_studio_policy_updated', 'platform_setting', null, { reason: reason ?? null, patch });
    successResponse(res, policy);
  } catch (error) { next(error); }
}
