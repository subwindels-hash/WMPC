/**
 * Bulk import/export + external catalogue sync (Product Management Engine §7/§15).
 *
 * Every import runs as a tracked ProductImportJob with per-row validation
 * errors persisted for the vendor's report. Update/upsert modes NEVER touch
 * existing products until the vendor confirms the stored preview
 * (AWAITING_CONFIRMATION). Row writes delegate to product.service so slugs,
 * FX price auditing, realtime events and search indexing behave identically
 * to single-product creation.
 */
import ExcelJS from 'exceljs';
import { Prisma } from '@prisma/client';
import { withTenantContext, withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import {
  resolveProductVendor, productVendorContext, splitCsvLines, resolveCategoryIdForImport,
} from './product.service.js';
import { saveVendorProduct } from './vendorProduct.service.js';
import { storePublicBuffer } from '../middleware/upload.middleware.js';

const MAX_IMPORT_ROWS = 5000;

export interface ImportRow {
  rowNumber: number;
  name: string; price: number; salePrice?: number; stock?: number;
  description?: string; category?: string; sku?: string; barcode?: string;
  tags?: string[]; imageUrls?: string[]; currency?: string; productType?: string;
}

async function vendorCtx(vendorId: number) {
  const vendor = await resolveProductVendor(vendorId);
  return productVendorContext(vendor.tenant_id, vendorId);
}

function mapRow(raw: Record<string, string>, mapping: Record<string, string>, rowNumber: number): { row?: ImportRow; error?: string } {
  const get = (...keys: string[]) => {
    for (const target of keys) {
      const source = Object.keys(mapping).find((k) => mapping[k] === target) ?? target;
      const v = raw[source] ?? raw[target];
      if (v !== undefined && String(v).trim() !== '') return String(v).trim();
    }
    return undefined;
  };
  const name = get('name', 'title', 'product_name');
  const priceRaw = get('price', 'regular_price', 'amount');
  if (!name) return { error: 'Missing product name.' };
  const price = Number(priceRaw);
  if (!priceRaw || !Number.isFinite(price) || price <= 0) return { error: 'Price must be a number greater than zero.' };
  const sale = get('sale_price', 'salePrice');
  const stock = get('stock', 'quantity', 'inventory');
  return {
    row: {
      rowNumber, name, price,
      salePrice: sale ? Number(sale) : undefined,
      stock: stock !== undefined ? Math.max(0, Math.trunc(Number(stock)) || 0) : undefined,
      description: get('description'),
      category: get('category', 'category_name'),
      sku: get('sku'),
      barcode: get('barcode', 'ean', 'upc', 'gtin'),
      tags: get('tags')?.split(/[|,]/).map((t) => t.trim()).filter(Boolean),
      imageUrls: (get('image_url', 'image', 'images') ?? '').split(/[|;]/).map((u) => u.trim()).filter(Boolean),
      currency: get('currency')?.toUpperCase(),
      productType: (get('product_type', 'type') ?? 'PHYSICAL').toUpperCase(),
    },
  };
}

export function parseImportCsv(csv: string, mapping: Record<string, string> = {}): { rows: ImportRow[]; errors: Array<{ row: number; error: string; raw?: Record<string, string> }> } {
  const lines = splitCsvLines(csv).filter((l) => l.some((c) => c.trim()));
  if (lines.length < 2) return { rows: [], errors: [{ row: 0, error: 'The file needs a header row and at least one product row.' }] };
  const headers = lines[0].map((h) => h.trim().toLowerCase());
  const rows: ImportRow[] = [];
  const errors: Array<{ row: number; error: string; raw?: Record<string, string> }> = [];
  for (let i = 1; i < lines.length && rows.length + errors.length < MAX_IMPORT_ROWS; i++) {
    const raw: Record<string, string> = {};
    headers.forEach((h, idx) => { raw[h] = lines[i][idx] ?? ''; });
    const mapped = mapRow(raw, mapping, i + 1);
    if (mapped.error) errors.push({ row: i + 1, error: mapped.error, raw });
    else rows.push(mapped.row!);
  }
  return { rows, errors };
}

export async function parseImportXlsx(buffer: Buffer, mapping: Record<string, string> = {}) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as never);
  const ws = wb.worksheets[0];
  if (!ws) return { rows: [] as ImportRow[], errors: [{ row: 0, error: 'The workbook has no sheets.' }] };
  const headers: string[] = [];
  ws.getRow(1).eachCell((cell, col) => { headers[col - 1] = String(cell.value ?? '').trim().toLowerCase(); });
  const rows: ImportRow[] = [];
  const errors: Array<{ row: number; error: string; raw?: Record<string, string> }> = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1 || rows.length + errors.length >= MAX_IMPORT_ROWS) return;
    const raw: Record<string, string> = {};
    row.eachCell((cell, col) => { raw[headers[col - 1]] = String(cell.value ?? ''); });
    if (!Object.values(raw).some((v) => v.trim())) return;
    const mapped = mapRow(raw, mapping, rowNumber);
    if (mapped.error) errors.push({ row: rowNumber, error: mapped.error, raw });
    else rows.push(mapped.row!);
  });
  return { rows, errors };
}

export const IMPORT_TEMPLATE_CSV = [
  'name,price,sale_price,stock,sku,barcode,category,tags,image_url,description,currency,product_type',
  'Ankara Print Dress,25000,21000,40,ANK-DRS-001,6001234567890,"Women\'s Clothing",ankara|dress,/uploads/example.jpg,"Premium cotton Ankara dress",NGN,PHYSICAL',
].join('\n');

async function updateJob(vendorId: number, jobId: number, data: Record<string, unknown>) {
  const ctx = await vendorCtx(vendorId);
  await withTenantContext(ctx, (tx) => tx.productImportJob.update({ where: { id: jobId }, data }));
}

async function recordErrors(vendorId: number, jobId: number, errors: Array<{ row: number; error: string; raw?: unknown }>) {
  if (!errors.length) return;
  const ctx = await vendorCtx(vendorId);
  await withTenantContext(ctx, async (tx) => {
    for (const e of errors.slice(0, 500)) {
      await tx.productImportError.create({
        data: withTenantId({ job_id: jobId, row_number: e.row, message: e.error, raw: (e.raw ?? null) as Prisma.InputJsonValue }),
      });
    }
  });
}

async function createJob(vendorId: number, input: { kind: string; format: string; fileName?: string; sourceUrl?: string; mode: string; mapping?: Record<string, string> }) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, (tx) => tx.productImportJob.create({
    data: withTenantId({
      vendor_id: vendorId, kind: input.kind, format: input.format, file_name: input.fileName ?? null,
      source_url: input.sourceUrl ?? null, mode: input.mode,
      mapping: (input.mapping ?? null) as Prisma.InputJsonValue,
    }),
  }));
}

async function applyRows(vendorId: number, jobId: number, rows: ImportRow[], mode: string) {
  // Parse-stage failures were already counted on the job; row failures add to them.
  const priorJob = await getJob(vendorId, jobId).catch(() => null);
  const priorFailed = priorJob?.failed_rows ?? 0;
  let succeeded = 0;
  const errors: Array<{ row: number; error: string }> = [];
  const ctx = await vendorCtx(vendorId);
  for (const row of rows) {
    try {
      let existingId: number | undefined;
      if (mode !== 'create' && row.sku) {
        existingId = await withTenantContext(ctx, async (tx) => {
          const found = await tx.product.findFirst({ where: { vendor_id: vendorId, sku: row.sku } });
          return found?.id;
        });
        if (mode === 'update' && !existingId) throw new Error(`No existing product with SKU "${row.sku}" to update.`);
      }
      const categoryId = row.category ? await resolveCategoryIdForImport(row.category).catch(() => undefined) : undefined;
      await saveVendorProduct(vendorId, {
        productId: existingId, name: row.name, description: row.description,
        price: row.price, salePrice: row.salePrice, currency: row.currency,
        categoryId, sku: row.sku, barcode: row.barcode, stock: row.stock ?? 0,
        tags: row.tags ?? [], productType: row.productType,
        media: (row.imageUrls ?? []).map((url, i) => ({ url, type: 'image', isPrimary: i === 0 })),
      });
      succeeded++;
    } catch (err) {
      errors.push({ row: row.rowNumber, error: (err as Error).message });
    }
    if ((succeeded + errors.length) % 25 === 0) {
      await updateJob(vendorId, jobId, { processed_rows: succeeded + errors.length, succeeded_rows: succeeded, failed_rows: priorFailed + errors.length });
    }
  }
  await recordErrors(vendorId, jobId, errors);
  await updateJob(vendorId, jobId, {
    status: 'COMPLETED', processed_rows: rows.length, succeeded_rows: succeeded,
    failed_rows: priorFailed + errors.length, finished_at: new Date(),
    report: { succeeded, failed: priorFailed + errors.length, mode } as Prisma.InputJsonValue,
  });
  return { succeeded, failed: errors.length };
}

export async function startImport(vendorId: number, input: {
  format: 'csv' | 'xlsx'; fileName?: string; mode: 'create' | 'update' | 'upsert';
  mapping?: Record<string, string>; csv?: string; buffer?: Buffer;
}) {
  const parsed = input.format === 'csv'
    ? parseImportCsv(input.csv ?? '', input.mapping ?? {})
    : await parseImportXlsx(input.buffer ?? Buffer.alloc(0), input.mapping ?? {});
  if (parsed.errors.length === 1 && parsed.rows.length === 0 && parsed.errors[0].row === 0) {
    throw createError(400, 'INVALID_FILE', parsed.errors[0].error);
  }
  const job = await createJob(vendorId, { kind: 'IMPORT', format: input.format, fileName: input.fileName, mode: input.mode, mapping: input.mapping });
  await recordErrors(vendorId, job.id, parsed.errors);
  await updateJob(vendorId, job.id, { total_rows: parsed.rows.length + parsed.errors.length, failed_rows: parsed.errors.length });

  if (input.mode !== 'create') {
    // Existing products are never overwritten without explicit confirmation.
    await updateJob(vendorId, job.id, {
      status: 'AWAITING_CONFIRMATION',
      preview: parsed.rows.slice(0, 1000) as unknown as Prisma.InputJsonValue,
      report: { message: `${parsed.rows.length} valid row(s) parsed. Review the preview, then confirm to apply.`, parseErrors: parsed.errors.length } as Prisma.InputJsonValue,
    });
    return getJob(vendorId, job.id);
  }
  await updateJob(vendorId, job.id, { status: 'PROCESSING', started_at: new Date() });
  // Background processing: the HTTP response returns immediately; progress is
  // tracked on the job row and polled by the vendor UI. Failures mark the job.
  setImmediate(() => {
    applyRows(vendorId, job.id, parsed.rows, input.mode).catch(async (err) => {
      await updateJob(vendorId, job.id, { status: 'FAILED', error: (err as Error).message, finished_at: new Date() }).catch(() => undefined);
    });
  });
  return getJob(vendorId, job.id);
}

export async function confirmImport(vendorId: number, jobId: number) {
  const job = await getJob(vendorId, jobId);
  if (!job) throw createError(404, 'NOT_FOUND', 'Import job not found');
  if (job.status !== 'AWAITING_CONFIRMATION') throw createError(400, 'NOT_AWAITING', 'This job is not waiting for confirmation.');
  const rows = (job.preview ?? []) as unknown as ImportRow[];
  await updateJob(vendorId, jobId, { status: 'PROCESSING', started_at: new Date(), preview: Prisma.JsonNull });
  setImmediate(() => {
    applyRows(vendorId, jobId, rows, job.mode).catch(async (err) => {
      await updateJob(vendorId, jobId, { status: 'FAILED', error: (err as Error).message, finished_at: new Date() }).catch(() => undefined);
    });
  });
  return getJob(vendorId, jobId);
}

export async function getJob(vendorId: number, jobId: number) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, (tx) =>
    tx.productImportJob.findFirst({
      where: { id: jobId, vendor_id: vendorId },
      include: { errors: { orderBy: { row_number: 'asc' }, take: 200 } },
    }));
}

export async function listJobs(vendorId: number) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, (tx) =>
    tx.productImportJob.findMany({ where: { vendor_id: vendorId }, orderBy: { created_at: 'desc' }, take: 50 }));
}

function csvEscape(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function exportProducts(vendorId: number, format: 'csv' | 'xlsx', status?: string) {
  const job = await createJob(vendorId, { kind: 'EXPORT', format, mode: 'create' });
  const ctx = await vendorCtx(vendorId);
  const products = await withTenantContext(ctx, (tx) => tx.product.findMany({
    where: { vendor_id: vendorId, ...(status && status !== 'ALL' ? { status: status.toUpperCase() as never } : {}) },
    include: { category: { select: { name: true } }, inventory: true },
    orderBy: { id: 'asc' }, take: 10000,
  }));
  const headers = ['id', 'name', 'sku', 'price', 'sale_price', 'currency', 'stock', 'status', 'product_type', 'category', 'tags', 'image_url', 'description', 'updated_at'];
  const rows = products.map((p) => [
    p.id, p.name, p.sku ?? '', Number(p.price), p.sale_price ? Number(p.sale_price) : '', p.currency,
    p.inventory?.available ?? p.stock, p.status, p.product_type, p.category?.name ?? '',
    (p.tags ?? []).join('|'), ((p.images as { images?: string[] } | null)?.images ?? [])[0] ?? '',
    (p.description ?? '').replace(/<[^>]+>/g, ' ').slice(0, 500), p.updated_at.toISOString(),
  ]);
  let url: string;
  if (format === 'csv') {
    const csv = [headers.join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join('\n');
    url = await storePublicBuffer(Buffer.from(csv, 'utf8'), '.csv', 'text/csv');
  } else {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Products');
    ws.addRow(headers);
    for (const r of rows) ws.addRow(r as never[]);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    url = await storePublicBuffer(buffer, '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  await updateJob(vendorId, job.id, {
    status: 'COMPLETED', total_rows: rows.length, processed_rows: rows.length,
    succeeded_rows: rows.length, result_url: url, finished_at: new Date(),
  });
  return { jobId: job.id, url, count: rows.length };
}

/** SSRF guard for catalogue feed URLs. */
function assertSafeFeedUrl(raw: string): URL {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol)) throw createError(400, 'INVALID_FEED', 'Feed URL must use http or https.');
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')
    || /^127\.|^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^169\.254\.|^0\./.test(host) || host === '::1') {
    throw createError(400, 'INVALID_FEED', 'Feed URL must be a public address.');
  }
  return url;
}

export async function startCatalogSync(vendorId: number, input: { sourceUrl: string; mapping?: Record<string, string>; mode: 'create' | 'upsert' }) {
  const url = assertSafeFeedUrl(input.sourceUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  let text: string;
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json,text/csv' } });
    if (!res.ok) throw createError(502, 'FEED_UNREACHABLE', `Feed responded ${res.status}`);
    text = await res.text();
  } catch (err) {
    if ((err as { status?: number }).status) throw err;
    throw createError(502, 'FEED_UNREACHABLE', `Could not read the feed: ${(err as Error).message}`);
  } finally { clearTimeout(timer); }

  let rows: ImportRow[] = [];
  let errors: Array<{ row: number; error: string }> = [];
  const trimmed = text.trimStart();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(text) as unknown;
    const list = Array.isArray(parsed) ? parsed : (parsed as { products?: unknown[] }).products ?? [];
    list.slice(0, MAX_IMPORT_ROWS).forEach((item, i) => {
      const mapped = mapRow(item as Record<string, string>, input.mapping ?? {}, i + 1);
      if (mapped.error) errors.push({ row: i + 1, error: mapped.error });
      else rows.push(mapped.row!);
    });
  } else {
    const parsed = parseImportCsv(text, input.mapping ?? {});
    rows = parsed.rows; errors = parsed.errors;
  }

  // Duplicate/conflict detection against the vendor's own catalogue.
  const ctx = await vendorCtx(vendorId);
  const skus = rows.map((r) => r.sku).filter(Boolean) as string[];
  const existing = skus.length ? await withTenantContext(ctx, (tx) =>
    tx.product.findMany({ where: { vendor_id: vendorId, sku: { in: skus } }, select: { sku: true, name: true, price: true } })) : [];
  const conflicts = existing.map((e) => ({ sku: e.sku, existingName: e.name, existingPrice: Number(e.price) }));

  const job = await createJob(vendorId, { kind: 'SYNC', format: 'json_feed', sourceUrl: input.sourceUrl, mode: input.mode, mapping: input.mapping });
  await recordErrors(vendorId, job.id, errors);
  await updateJob(vendorId, job.id, {
    status: 'AWAITING_CONFIRMATION', total_rows: rows.length + errors.length, failed_rows: errors.length,
    preview: rows.slice(0, 1000) as unknown as Prisma.InputJsonValue,
    report: {
      message: 'Feed parsed. Nothing has been imported yet — review duplicates/conflicts, then confirm.',
      duplicates: conflicts, parseErrors: errors.length,
    } as Prisma.InputJsonValue,
  });
  return getJob(vendorId, job.id);
}
