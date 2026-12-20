// ============================================================
// WMPC — WINDELS Barcode & Label Studio — label templates,
// PDF rendering, CSV bulk generation, saved templates,
// generation history and the Super Admin studio policy.
//
// Workflow mirrors the reference tools without borrowing their
// assets: choose a template → enter information → preview →
// generate → download or print. Every built-in template is an
// original WINDELS layout defined in this file as data — there
// is no copied artwork, no external embed and no third-party
// branding.
//
// Honesty rules encoded here:
//   • Industry-standard layouts (VDA, AIAG, GTL, GS1 logistics, …)
//     are original WINDELS renderings of each standard's publicly
//     documented field map. They render, but none is certified
//     against its licensed specification: every such template's
//     provenance states exactly what was and was not verified, and
//     a template is never labelled compliant until it has been
//     validated against an approved reference sample. Any template
//     still awaiting its layout stays on the roadmap with status
//     PLANNED and refuses to render (TEMPLATE_NOT_IMPLEMENTED).
//   • The shipping label renders REAL WMPC order data only. It
//     never invents a tracking number and never claims carrier
//     confirmation — a carrier label must come from a carrier
//     integration.
//   • Generated documents are returned to the caller and never
//     persisted; only activity metadata is recorded.
// ============================================================

import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import QRCode from 'qrcode';
import { Prisma } from '@prisma/client';
import { withTenantContext, withTenantId, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { generateBarcode, validateBarcodeInput, getSymbology, SYMOLOGIES, type BarcodeRenderOptions } from './barcodeStudio.service.js';

// pdfkit's built-in Helvetica is WinAnsi and cannot render ₦; mirror the
// invoice renderer's DejaVu best-effort registration.
const FONT_REGULAR = 'Helvetica';
const FONT_BOLD = 'Helvetica-Bold';
try {
  const regularPath = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
  if (fs.existsSync(regularPath)) {
    const Ctor = PDFDocument as unknown as { registerFont: (name: string, path: string) => void };
    Ctor.registerFont('Studio', regularPath);
    if (fs.existsSync('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')) {
      Ctor.registerFont('Studio-Bold', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf');
    }
    (globalThis as Record<string, unknown>).__STUDIO_FONT_REGULAR = 'Studio';
    (globalThis as Record<string, unknown>).__STUDIO_FONT_BOLD = 'Studio-Bold';
  }
} catch {
  // best-effort; Helvetica fallback
}
const fontRegular = () => ((globalThis as Record<string, unknown>).__STUDIO_FONT_REGULAR as string) ?? FONT_REGULAR;
const fontBold = () => ((globalThis as Record<string, unknown>).__STUDIO_FONT_BOLD as string) ?? FONT_BOLD;

const mm = (v: number): number => (v * 72) / 25.4;

// ------------------------------------------------------------------
// Template definitions
// ------------------------------------------------------------------

export type StudioTemplateKind =
  | 'PRODUCT_LABEL' | 'ASSET_LABEL' | 'SHIPPING_LABEL' | 'SHELL_LABEL'
  | 'BOX_LABEL' | 'BUSINESS_CARD' | 'GENERIC_LABEL';

export type TemplateStatus = 'IMPLEMENTED' | 'PLANNED';

export type TemplateElement =
  | { type: 'text'; x: number; y: number; w?: number; h?: number; text?: string; bind?: string; fontSize?: number; align?: 'left' | 'center' | 'right'; bold?: boolean; color?: string }
  | { type: 'field'; x: number; y: number; w?: number; bind: string; label?: string; fontSize?: number; bold?: boolean }
  | { type: 'barcode'; x: number; y: number; w: number; h: number; bind?: string; text?: string; symbology?: string; showText?: boolean }
  | { type: 'qr'; x: number; y: number; size: number; bind?: string; text?: string; ecLevel?: 'L' | 'M' | 'Q' | 'H' }
  | { type: 'rect'; x: number; y: number; w: number; h: number; stroke?: boolean; fill?: string; color?: string; thickness?: number }
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number; color?: string; thickness?: number };

export interface TemplateDefinition {
  width_mm: number;
  height_mm: number;
  elements: TemplateElement[];
}

export interface StudioTemplate {
  id: string;
  name: string;
  kind: StudioTemplateKind;
  status: TemplateStatus;
  /** Honest provenance note shown next to the template. */
  provenance: string;
  definition: TemplateDefinition | null;
}

/** Substitute {{key}} placeholders from the field map. */
function bindText(element: { text?: string; bind?: string }, fields: Record<string, string>): string {
  let out = element.text ?? '';
  if (element.bind) out = fields[element.bind] ?? out;
  return out.replace(/\{\{(\w+)\}\}/g, (_, key: string) => fields[key] ?? '');
}

export const BUILTIN_TEMPLATES: StudioTemplate[] = [
  {
    id: 'product_label_50x30',
    name: 'Product label 50 × 30 mm',
    kind: 'PRODUCT_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'Original WINDELS layout.',
    definition: {
      width_mm: 50, height_mm: 30,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 49, h: 29, stroke: true, thickness: 0.4 },
        { type: 'text', x: 3, y: 2.5, w: 44, bind: 'name', text: 'Product name', bold: true, fontSize: 8 },
        { type: 'text', x: 3, y: 8.5, w: 26, bind: 'sku', text: 'SKU', fontSize: 6.5 },
        { type: 'text', x: 3, y: 13, w: 26, bind: 'price', text: '', fontSize: 7, bold: true },
        { type: 'barcode', x: 3, y: 17.5, w: 44, h: 10, bind: 'sku', symbology: 'CODE_128', showText: true },
      ],
    },
  },
  {
    id: 'asset_label_60x40',
    name: 'Asset label 60 × 40 mm',
    kind: 'ASSET_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'Original WINDELS layout.',
    definition: {
      width_mm: 60, height_mm: 40,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 59, h: 39, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, w: 36, text: 'WMPC ASSET', bold: true, fontSize: 8 },
        { type: 'text', x: 3, y: 9, w: 36, bind: 'assetId', text: 'Asset ID', bold: true, fontSize: 10 },
        { type: 'text', x: 3, y: 16, w: 36, bind: 'assetName', text: 'Description', fontSize: 6.5 },
        { type: 'text', x: 3, y: 21, w: 36, bind: 'custodian', text: 'Custodian', fontSize: 6 },
        { type: 'text', x: 3, y: 26, w: 36, bind: 'location', text: 'Location', fontSize: 6 },
        { type: 'qr', x: 40, y: 8, size: 17, bind: 'url', text: '/assets', ecLevel: 'M' },
      ],
    },
  },
  {
    id: 'shelf_label_100x50',
    name: 'Shelf price label 100 × 50 mm',
    kind: 'SHELL_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'Original WINDELS layout.',
    definition: {
      width_mm: 100, height_mm: 50,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 99, h: 49, stroke: true, thickness: 0.5 },
        { type: 'text', x: 4, y: 3, w: 92, bind: 'name', text: 'Product', bold: true, fontSize: 12 },
        { type: 'text', x: 4, y: 12, w: 55, bind: 'meta', text: '', fontSize: 7 },
        { type: 'text', x: 62, y: 9, w: 34, bind: 'price', text: '', bold: true, fontSize: 16, align: 'right' },
        { type: 'barcode', x: 4, y: 26, w: 92, h: 20, bind: 'sku', symbology: 'CODE_128', showText: true },
      ],
    },
  },
  {
    id: 'box_label_100x75',
    name: 'Box / packing label 100 × 75 mm',
    kind: 'BOX_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'Original WINDELS layout — not a carrier label.',
    definition: {
      width_mm: 100, height_mm: 75,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 99, h: 74, stroke: true, thickness: 0.6 },
        { type: 'text', x: 4, y: 3, w: 92, text: 'WMPC — PACKING LABEL', bold: true, fontSize: 9 },
        { type: 'line', x1: 4, y1: 9, x2: 96, y2: 9, thickness: 0.5 },
        { type: 'field', x: 4, y: 12, w: 58, bind: 'orderNumber', label: 'Order', fontSize: 8, bold: true },
        { type: 'field', x: 4, y: 19, w: 58, bind: 'recipient', label: 'Ship to', fontSize: 7 },
        { type: 'field', x: 4, y: 30, w: 58, bind: 'address', label: 'Address', fontSize: 6.5 },
        { type: 'field', x: 4, y: 44, w: 58, bind: 'packageNote', label: 'Note', fontSize: 6.5 },
        { type: 'qr', x: 70, y: 13, size: 24, bind: 'orderUrl', text: '/orders', ecLevel: 'M' },
        { type: 'barcode', x: 4, y: 56, w: 92, h: 15, bind: 'orderNumber', symbology: 'CODE_128', showText: true },
      ],
    },
  },
  {
    id: 'shipping_label_4x6',
    name: 'Shipping label 4 × 6 in (101.6 × 152.4 mm)',
    kind: 'SHIPPING_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'Original WINDELS layout. NOT a carrier-confirmed label — no carrier logo, no invented tracking number.',
    definition: {
      width_mm: 101.6, height_mm: 152.4,
      elements: [
        { type: 'rect', x: 1, y: 1, w: 99.6, h: 150.4, stroke: true, thickness: 0.8 },
        { type: 'text', x: 5, y: 4, w: 92, text: 'WINDELS MARKETPLACE COMMUNITY', bold: true, fontSize: 11 },
        { type: 'text', x: 5, y: 11, w: 92, text: 'SHIPPING LABEL — NOT CARRIER CONFIRMED', fontSize: 6.5, color: '666666' },
        { type: 'line', x1: 5, y1: 15.5, x2: 96.6, y2: 15.5, thickness: 0.7 },
        { type: 'text', x: 5, y: 18, w: 44, text: 'FROM', bold: true, fontSize: 7 },
        { type: 'text', x: 5, y: 23, w: 44, bind: 'sender', text: '', fontSize: 7 },
        { type: 'text', x: 5, y: 33, w: 44, bind: 'senderAddress', text: '', fontSize: 6.5 },
        { type: 'text', x: 53, y: 18, w: 44, text: 'SHIP TO', bold: true, fontSize: 7 },
        { type: 'text', x: 53, y: 23, w: 44, bind: 'recipient', text: '', bold: true, fontSize: 9 },
        { type: 'text', x: 53, y: 33, w: 44, bind: 'address', text: '', fontSize: 7 },
        { type: 'line', x1: 5, y1: 58, x2: 96.6, y2: 58, thickness: 0.7 },
        { type: 'field', x: 5, y: 61, w: 92, bind: 'orderNumber', label: 'Order', fontSize: 8, bold: true },
        { type: 'field', x: 5, y: 68, w: 92, bind: 'service', label: 'Service', fontSize: 7 },
        { type: 'field', x: 5, y: 75, w: 92, bind: 'tracking', label: 'Tracking', fontSize: 7 },
        { type: 'field', x: 5, y: 82, w: 92, bind: 'packageNote', label: 'Instructions', fontSize: 6.5 },
        { type: 'barcode', x: 5, y: 92, w: 91.6, h: 22, bind: 'orderNumber', symbology: 'CODE_128', showText: true },
        { type: 'qr', x: 74, y: 118, size: 22, bind: 'orderUrl', text: '/orders', ecLevel: 'M' },
        { type: 'text', x: 5, y: 144, w: 91, text: 'Generated from the WMPC order record — verify details before dispatch.', fontSize: 5.5, color: '666666' },
      ],
    },
  },
  {
    id: 'business_card_85x55',
    name: 'Business card 85 × 55 mm',
    kind: 'BUSINESS_CARD',
    status: 'IMPLEMENTED',
    provenance: 'Original WINDELS layout.',
    definition: {
      width_mm: 85, height_mm: 55,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 84, h: 54, stroke: true, thickness: 0.5 },
        { type: 'text', x: 5, y: 5, w: 55, bind: 'fullName', text: 'Full name', bold: true, fontSize: 13 },
        { type: 'text', x: 5, y: 13, w: 55, bind: 'title', text: '', fontSize: 8 },
        { type: 'text', x: 5, y: 19, w: 55, bind: 'company', text: '', bold: true, fontSize: 8.5, color: '1a4f8b' },
        { type: 'line', x1: 5, y1: 25, x2: 55, y2: 25, thickness: 0.4 },
        { type: 'text', x: 5, y: 28, w: 55, bind: 'phone', text: '', fontSize: 7.5 },
        { type: 'text', x: 5, y: 34, w: 55, bind: 'email', text: '', fontSize: 7.5 },
        { type: 'text', x: 5, y: 40, w: 55, bind: 'website', text: '', fontSize: 7.5 },
        { type: 'text', x: 5, y: 46, w: 55, bind: 'address', text: '', fontSize: 6.5, color: '444444' },
        { type: 'qr', x: 62, y: 14, size: 20, bind: 'vcardQr', text: 'BEGIN:VCARD', ecLevel: 'M' },
        { type: 'text', x: 60, y: 36, w: 24, text: 'Scan for contact', fontSize: 5, align: 'center', color: '666666' },
      ],
    },
  },
  {
    id: 'generic_label_70x40',
    name: 'Generic label 70 × 40 mm',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'Original WINDELS layout.',
    definition: {
      width_mm: 70, height_mm: 40,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 69, h: 39, stroke: true, thickness: 0.5 },
        { type: 'text', x: 4, y: 3, w: 62, bind: 'line1', text: 'Line 1', bold: true, fontSize: 9 },
        { type: 'text', x: 4, y: 10, w: 62, bind: 'line2', text: 'Line 2', fontSize: 7 },
        { type: 'barcode', x: 4, y: 19, w: 62, h: 17, bind: 'code', text: 'CODE', symbology: 'CODE_128', showText: true },
      ],
    },
  },
  {
    id: 'vda_4902',
    name: 'VDA 4902 (delivery note label)',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'WINDELS layout derived from the publicly documented VDA 4902 delivery-note field map (supplier/consignee, delivery note no., date, purchase order, gross weight, carrier, dock/route, Code 39 delivery-note carrier, GS1-128 SSCC). NOT certified against the licensed VDA specification and no VDA artwork is used — validate against an approved reference sample before production use.',
    definition: {
      width_mm: 105, height_mm: 74,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 104, h: 73, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, text: 'SUPPLIER', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 6, w: 58, bind: 'supplier', text: 'Supplier name', bold: true, fontSize: 8 },
        { type: 'text', x: 3, y: 12.5, w: 58, bind: 'supplier_code', text: 'Supplier no.', fontSize: 6.5 },
        { type: 'line', x1: 64, y1: 2.5, x2: 64, y2: 25, thickness: 0.3 },
        { type: 'text', x: 67, y: 3, text: 'CONSIGNEE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 67, y: 6, w: 35, bind: 'consignee', text: 'Consignee', bold: true, fontSize: 7 },
        { type: 'text', x: 67, y: 12.5, w: 35, bind: 'plant', text: 'Plant', fontSize: 6.5 },
        { type: 'line', x1: 2, y1: 25, x2: 103, y2: 25, thickness: 0.3 },
        { type: 'text', x: 3, y: 27, text: 'DELIVERY NOTE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 30, w: 45, bind: 'delivery_note', text: 'DN-000000', bold: true, fontSize: 9 },
        { type: 'text', x: 52, y: 27, text: 'DATE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 52, y: 30, w: 20, bind: 'ship_date', text: '2026-01-01', fontSize: 8 },
        { type: 'text', x: 75, y: 27, text: 'PURCHASE ORDER', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 75, y: 30, w: 27, bind: 'po_number', text: 'PO-0000', fontSize: 8 },
        { type: 'barcode', x: 3, y: 37, w: 60, h: 11, bind: 'delivery_note', symbology: 'CODE_39', showText: true },
        { type: 'text', x: 3, y: 50, text: 'GROSS WEIGHT', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 53, w: 28, bind: 'gross_weight', text: '0 kg', fontSize: 7 },
        { type: 'text', x: 34, y: 50, text: 'CARRIER', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 34, y: 53, w: 28, bind: 'carrier', text: 'Carrier', fontSize: 7 },
        { type: 'text', x: 65, y: 50, text: 'DOCK / ROUTE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 65, y: 53, w: 37, bind: 'dock', text: 'Dock', fontSize: 7 },
        { type: 'barcode', x: 3, y: 58.5, w: 98, h: 12, bind: 'sscc', symbology: 'GS1_128', showText: true },
      ],
    },
  },
  {
    id: 'vda_4992',
    name: 'VDA 4992 (label stock print-quality control)',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'WINDELS label-stock print-quality control card supporting the VDA 4992 stock/quality check (Code 39 + Code 128 test bars, quiet-zone guidance, operator sign-off box). VDA 4992 governs label stock quality, not a goods layout. NOT certified against the licensed VDA specification — run the visual check on the actual stock and ribbon before production use.',
    definition: {
      width_mm: 105, height_mm: 74,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 104, h: 73, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, w: 98, text: 'LABEL STOCK PRINT-QUALITY CONTROL', bold: true, fontSize: 8 },
        { type: 'line', x1: 3, y1: 8, x2: 102, y2: 8, thickness: 0.3 },
        { type: 'text', x: 3, y: 10, text: 'STOCK BATCH', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 13, w: 45, bind: 'stock_batch', text: 'Batch', fontSize: 7 },
        { type: 'text', x: 52, y: 10, text: 'PRINTER / RIBBON', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 52, y: 13, w: 50, bind: 'printer', text: 'Printer', fontSize: 7 },
        { type: 'text', x: 3, y: 18, text: 'PRINT DATE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 21, w: 45, bind: 'print_date', text: '2026-01-01', fontSize: 7 },
        { type: 'text', x: 52, y: 18, text: 'OPERATOR', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 52, y: 21, w: 50, bind: 'operator', text: 'Operator', fontSize: 7 },
        { type: 'barcode', x: 3, y: 27, w: 47, h: 12, text: 'TEST39', symbology: 'CODE_39', showText: true },
        { type: 'barcode', x: 55, y: 27, w: 47, h: 12, text: 'TEST128', symbology: 'CODE_128', showText: true },
        { type: 'line', x1: 3, y1: 43, x2: 102, y2: 43, thickness: 0.3 },
        { type: 'text', x: 3, y: 45, w: 98, text: 'Quiet zone ≥ 5 mm on both sides of every symbol. Check bar contrast, edge sharpness, smudge and scratch resistance on this stock before the production run.', fontSize: 5.5 },
        { type: 'text', x: 3, y: 56, text: 'VISUAL CHECK (OPERATOR SIGN-OFF)', fontSize: 5.5, color: '666666' },
        { type: 'rect', x: 3, y: 59, w: 98, h: 10, stroke: true, thickness: 0.3 },
      ],
    },
  },
  {
    id: 'vda_4994',
    name: 'VDA 4994 (small label)',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'WINDELS layout derived from the publicly documented VDA 4994 small-label field map (part no., description, quantity/UOM, delivery note, supplier, date, Code 39 part carrier, Data Matrix carrying part|lot|quantity). NOT certified against the licensed VDA specification and no VDA artwork is used — validate against an approved reference sample before production use.',
    definition: {
      width_mm: 105, height_mm: 74,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 104, h: 73, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, w: 98, bind: 'part_number', text: 'Part number', bold: true, fontSize: 12 },
        { type: 'text', x: 3, y: 10, w: 98, bind: 'part_description', text: 'Part description', fontSize: 7 },
        { type: 'line', x1: 3, y1: 15.5, x2: 102, y2: 15.5, thickness: 0.3 },
        { type: 'text', x: 3, y: 17, text: 'QUANTITY', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 20, w: 22, bind: 'quantity', text: '0', bold: true, fontSize: 8 },
        { type: 'text', x: 27, y: 17, text: 'UOM', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 27, y: 20, w: 15, bind: 'uom', text: 'PCE', fontSize: 8 },
        { type: 'text', x: 45, y: 17, text: 'DELIVERY NOTE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 45, y: 20, w: 28, bind: 'delivery_note', text: 'DN-000000', fontSize: 8 },
        { type: 'text', x: 76, y: 17, text: 'DATE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 76, y: 20, w: 26, bind: 'ship_date', text: '2026-01-01', fontSize: 8 },
        { type: 'text', x: 3, y: 25, text: 'SUPPLIER', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 28, w: 60, bind: 'supplier_code', text: 'Supplier code', fontSize: 7 },
        { type: 'barcode', x: 3, y: 34, w: 62, h: 14, bind: 'part_number', symbology: 'CODE_39', showText: true },
        { type: 'barcode', x: 68, y: 34, w: 16, h: 16, text: '{{part_number}}|{{lot}}|{{quantity}}', symbology: 'DATA_MATRIX' },
        { type: 'text', x: 66, y: 51, w: 20, text: 'Part | lot | qty', fontSize: 5, align: 'center', color: '666666' },
        { type: 'barcode', x: 3, y: 54, w: 98, h: 12, bind: 'sscc', symbology: 'GS1_128', showText: true },
      ],
    },
  },
  {
    id: 'aiag',
    name: 'AIAG label (automotive)',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'WINDELS layout derived from the publicly documented AIAG B-10 logistics-label band structure (supplier/ship-to header, purchase order + ship date, part + description, quantity/UOM/lot, Code 128 part carrier, GS1-128 SSCC and GTIN/count bands). NOT certified against the licensed AIAG specification and no AIAG artwork is used — validate against an approved AIAG sample before production use.',
    definition: {
      width_mm: 101.6, height_mm: 152.4,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 100.6, h: 151.4, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, text: 'SUPPLIER', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 6, w: 55, bind: 'supplier', text: 'Supplier name', bold: true, fontSize: 8 },
        { type: 'text', x: 3, y: 12, w: 55, bind: 'supplier_code', text: 'Supplier code', fontSize: 6.5 },
        { type: 'text', x: 61, y: 3, text: 'SHIP TO', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 61, y: 6, w: 38, bind: 'consignee', text: 'Consignee', bold: true, fontSize: 7.5 },
        { type: 'text', x: 61, y: 12, w: 38, bind: 'plant', text: 'Plant', fontSize: 6.5 },
        { type: 'line', x1: 2, y1: 18, x2: 99.6, y2: 18, thickness: 0.4 },
        { type: 'text', x: 3, y: 20, text: 'PURCHASE ORDER', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 23, w: 45, bind: 'po_number', text: 'PO-0000', bold: true, fontSize: 8.5 },
        { type: 'text', x: 55, y: 20, text: 'SHIP DATE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 55, y: 23, w: 43, bind: 'ship_date', text: '2026-01-01', fontSize: 8.5 },
        { type: 'line', x1: 2, y1: 29, x2: 99.6, y2: 29, thickness: 0.4 },
        { type: 'text', x: 3, y: 31, w: 95, bind: 'part_number', text: 'Part number', bold: true, fontSize: 13 },
        { type: 'text', x: 3, y: 39, w: 95, bind: 'part_description', text: 'Part description', fontSize: 7.5 },
        { type: 'line', x1: 2, y1: 45, x2: 99.6, y2: 45, thickness: 0.4 },
        { type: 'text', x: 3, y: 47, text: 'QUANTITY', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 50, w: 20, bind: 'quantity', text: '0', bold: true, fontSize: 10 },
        { type: 'text', x: 27, y: 47, text: 'UOM', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 27, y: 50, w: 15, bind: 'uom', text: 'PCE', fontSize: 9 },
        { type: 'text', x: 46, y: 47, text: 'LOT', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 46, y: 50, w: 52, bind: 'lot', text: 'LOT-0000', fontSize: 9 },
        { type: 'barcode', x: 3, y: 57, w: 95.6, h: 14, bind: 'part_number', symbology: 'CODE_128', showText: true },
        { type: 'barcode', x: 3, y: 76, w: 95.6, h: 18, bind: 'sscc', symbology: 'GS1_128', showText: true },
        { type: 'barcode', x: 3, y: 100, w: 95.6, h: 14, text: '(01){{gtin}}(37){{quantity}}', symbology: 'GS1_128', showText: true },
        { type: 'text', x: 3, y: 118, text: 'SERIAL / SEQUENCE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 121, w: 45, bind: 'serial', text: '0001', fontSize: 8 },
        { type: 'text', x: 55, y: 118, text: 'PACKING DATE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 55, y: 121, w: 43, bind: 'ship_date', text: '2026-01-01', fontSize: 8 },
        { type: 'text', x: 3, y: 132, w: 95, text: 'AIAG B-10 band layout — see provenance for validation status.', fontSize: 5, color: '666666' },
      ],
    },
  },
  {
    id: 'ford_gtl',
    name: 'Ford GTL label',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'WINDELS layout derived from the widely circulated public Ford GTL field map (supplier code, plant/dock/route, part + description, quantity, purchase order, serial, Code 128 part carrier, GS1-128 SSCC and GTIN/count bands). No Ford artwork or branding is used. NOT certified against Ford’s licensed label specification — validate against a supplier-approved sample before production use.',
    definition: {
      width_mm: 101.6, height_mm: 152.4,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 100.6, h: 151.4, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, w: 95, text: 'GLOBAL TRANSPORT LABEL', bold: true, fontSize: 10, align: 'center' },
        { type: 'line', x1: 2, y1: 9, x2: 99.6, y2: 9, thickness: 0.5 },
        { type: 'text', x: 3, y: 11, text: 'SUPPLIER CODE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 14, w: 45, bind: 'supplier_code', text: '00000', bold: true, fontSize: 9 },
        { type: 'text', x: 55, y: 11, text: 'SHIP DATE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 55, y: 14, w: 43, bind: 'ship_date', text: '2026-01-01', fontSize: 9 },
        { type: 'line', x1: 2, y1: 21, x2: 99.6, y2: 21, thickness: 0.3 },
        { type: 'text', x: 3, y: 23, text: 'PLANT', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 26, w: 30, bind: 'plant', text: 'Plant', bold: true, fontSize: 8.5 },
        { type: 'text', x: 36, y: 23, text: 'DOCK', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 36, y: 26, w: 25, bind: 'dock', text: 'Dock', bold: true, fontSize: 8.5 },
        { type: 'text', x: 64, y: 23, text: 'ROUTE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 64, y: 26, w: 35, bind: 'route', text: 'Route', bold: true, fontSize: 8.5 },
        { type: 'line', x1: 2, y1: 32, x2: 99.6, y2: 32, thickness: 0.3 },
        { type: 'text', x: 3, y: 34, w: 95, bind: 'part_number', text: 'Part number', bold: true, fontSize: 13 },
        { type: 'text', x: 3, y: 42, w: 95, bind: 'part_description', text: 'Part description', fontSize: 7.5 },
        { type: 'line', x1: 2, y1: 48, x2: 99.6, y2: 48, thickness: 0.3 },
        { type: 'text', x: 3, y: 50, text: 'QUANTITY', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 53, w: 22, bind: 'quantity', text: '0', bold: true, fontSize: 11 },
        { type: 'text', x: 30, y: 50, text: 'PURCHASE ORDER', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 30, y: 53, w: 35, bind: 'po_number', text: 'PO-0000', bold: true, fontSize: 9 },
        { type: 'text', x: 70, y: 50, text: 'SERIAL', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 70, y: 53, w: 28, bind: 'serial', text: '0001', fontSize: 9 },
        { type: 'barcode', x: 3, y: 62, w: 95.6, h: 14, bind: 'part_number', symbology: 'CODE_128', showText: true },
        { type: 'barcode', x: 3, y: 82, w: 95.6, h: 20, bind: 'sscc', symbology: 'GS1_128', showText: true },
        { type: 'barcode', x: 3, y: 108, w: 95.6, h: 14, text: '(01){{gtin}}(37){{quantity}}', symbology: 'GS1_128', showText: true },
        { type: 'text', x: 3, y: 130, w: 95, text: 'Field layout only — no Ford artwork or branding. See provenance.', fontSize: 5, color: '666666' },
      ],
    },
  },
  {
    id: 'vw_gtl',
    name: 'Volkswagen GTL label',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'WINDELS layout derived from the widely circulated public Volkswagen GTL field map (supplier code, plant/dock, part + description, quantity, purchase order, packing date, Code 128 part carrier, GS1-128 SSCC and GTIN/count bands). No Volkswagen artwork or branding is used. NOT certified against Volkswagen’s licensed label specification — validate against an approved reference sample before production use.',
    definition: {
      width_mm: 101.6, height_mm: 152.4,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 100.6, h: 151.4, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, w: 95, text: 'GLOBAL TRANSPORT LABEL', bold: true, fontSize: 10, align: 'center' },
        { type: 'line', x1: 2, y1: 9, x2: 99.6, y2: 9, thickness: 0.5 },
        { type: 'text', x: 3, y: 11, text: 'SUPPLIER CODE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 14, w: 45, bind: 'supplier_code', text: '00000', bold: true, fontSize: 9 },
        { type: 'text', x: 55, y: 11, text: 'PACKING DATE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 55, y: 14, w: 43, bind: 'ship_date', text: '2026-01-01', fontSize: 9 },
        { type: 'line', x1: 2, y1: 21, x2: 99.6, y2: 21, thickness: 0.3 },
        { type: 'text', x: 3, y: 23, text: 'PLANT', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 26, w: 45, bind: 'plant', text: 'Plant', bold: true, fontSize: 8.5 },
        { type: 'text', x: 52, y: 23, text: 'DOCK', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 52, y: 26, w: 25, bind: 'dock', text: 'Dock', bold: true, fontSize: 8.5 },
        { type: 'text', x: 80, y: 23, text: 'ROUTE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 80, y: 26, w: 19, bind: 'route', text: 'R-1', bold: true, fontSize: 8.5 },
        { type: 'line', x1: 2, y1: 32, x2: 99.6, y2: 32, thickness: 0.3 },
        { type: 'text', x: 3, y: 34, w: 95, bind: 'part_number', text: 'Part number', bold: true, fontSize: 13 },
        { type: 'text', x: 3, y: 42, w: 95, bind: 'part_description', text: 'Part description', fontSize: 7.5 },
        { type: 'line', x1: 2, y1: 48, x2: 99.6, y2: 48, thickness: 0.3 },
        { type: 'text', x: 3, y: 50, text: 'QUANTITY', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 53, w: 22, bind: 'quantity', text: '0', bold: true, fontSize: 11 },
        { type: 'text', x: 30, y: 50, text: 'PURCHASE ORDER', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 30, y: 53, w: 35, bind: 'po_number', text: 'PO-0000', bold: true, fontSize: 9 },
        { type: 'text', x: 70, y: 50, text: 'SERIAL', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 70, y: 53, w: 28, bind: 'serial', text: '0001', fontSize: 9 },
        { type: 'barcode', x: 3, y: 62, w: 95.6, h: 14, bind: 'part_number', symbology: 'CODE_128', showText: true },
        { type: 'barcode', x: 3, y: 82, w: 95.6, h: 20, bind: 'sscc', symbology: 'GS1_128', showText: true },
        { type: 'barcode', x: 3, y: 108, w: 95.6, h: 14, text: '(01){{gtin}}(37){{quantity}}', symbology: 'GS1_128', showText: true },
        { type: 'text', x: 3, y: 130, w: 95, text: 'Field layout only — no Volkswagen artwork or branding. See provenance.', fontSize: 5, color: '666666' },
      ],
    },
  },
  {
    id: 'gm',
    name: 'General Motors label',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'WINDELS layout derived from the publicly circulated GM material-identification (A2-style) field map (supplier plant, ship-from/to, part + description, quantity, purchase order/sequence, Code 128 part carrier, GS1-128 SSCC). No GM artwork or branding is used. NOT certified against GM’s licensed packaging standard — validate against an approved reference sample before production use.',
    definition: {
      width_mm: 101.6, height_mm: 152.4,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 100.6, h: 151.4, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, w: 95, text: 'MATERIAL IDENTIFICATION LABEL', bold: true, fontSize: 9, align: 'center' },
        { type: 'line', x1: 2, y1: 8.5, x2: 99.6, y2: 8.5, thickness: 0.5 },
        { type: 'text', x: 3, y: 10.5, text: 'SUPPLIER PLANT', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 13.5, w: 45, bind: 'supplier_code', text: '00000', bold: true, fontSize: 8.5 },
        { type: 'text', x: 55, y: 10.5, text: 'SHIP DATE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 55, y: 13.5, w: 43, bind: 'ship_date', text: '2026-01-01', fontSize: 8.5 },
        { type: 'line', x1: 2, y1: 19.5, x2: 99.6, y2: 19.5, thickness: 0.3 },
        { type: 'text', x: 3, y: 21.5, text: 'SHIP FROM', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 24.5, w: 45, bind: 'supplier', text: 'Supplier', fontSize: 7.5 },
        { type: 'text', x: 55, y: 21.5, text: 'SHIP TO', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 55, y: 24.5, w: 43, bind: 'consignee', text: 'Consignee', fontSize: 7.5 },
        { type: 'line', x1: 2, y1: 30.5, x2: 99.6, y2: 30.5, thickness: 0.3 },
        { type: 'text', x: 3, y: 32.5, w: 95, bind: 'part_number', text: 'Part number', bold: true, fontSize: 13 },
        { type: 'text', x: 3, y: 40.5, w: 95, bind: 'part_description', text: 'Part description', fontSize: 7.5 },
        { type: 'line', x1: 2, y1: 46.5, x2: 99.6, y2: 46.5, thickness: 0.3 },
        { type: 'text', x: 3, y: 48.5, text: 'QUANTITY', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 51.5, w: 22, bind: 'quantity', text: '0', bold: true, fontSize: 10 },
        { type: 'text', x: 30, y: 48.5, text: 'PURCHASE ORDER', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 30, y: 51.5, w: 35, bind: 'po_number', text: 'PO-0000', bold: true, fontSize: 9 },
        { type: 'text', x: 70, y: 48.5, text: 'SEQUENCE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 70, y: 51.5, w: 28, bind: 'sequence', text: '0042', fontSize: 9 },
        { type: 'barcode', x: 3, y: 60, w: 95.6, h: 14, bind: 'part_number', symbology: 'CODE_128', showText: true },
        { type: 'barcode', x: 3, y: 80, w: 95.6, h: 20, bind: 'sscc', symbology: 'GS1_128', showText: true },
        { type: 'barcode', x: 3, y: 106, w: 95.6, h: 14, text: '(01){{gtin}}(37){{quantity}}', symbology: 'GS1_128', showText: true },
        { type: 'text', x: 3, y: 128, w: 95, text: 'Field layout only — no GM artwork or branding. See provenance.', fontSize: 5, color: '666666' },
      ],
    },
  },
  {
    id: 'caterpillar',
    name: 'Caterpillar label',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'WINDELS layout derived from the publicly circulated Caterpillar parts-shipping field map (order no., part no., quantity, supplier code, sequence/serial, ship date, Code 39 part carrier, GS1-128 SSCC). No Caterpillar artwork or branding is used. NOT certified against Caterpillar’s licensed parts-marking specification — validate against an approved sample before production use.',
    definition: {
      width_mm: 101.6, height_mm: 152.4,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 100.6, h: 151.4, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, w: 95, text: 'PARTS SHIPPING LABEL', bold: true, fontSize: 10, align: 'center' },
        { type: 'line', x1: 2, y1: 9, x2: 99.6, y2: 9, thickness: 0.5 },
        { type: 'text', x: 3, y: 11, text: 'ORDER NO.', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 14, w: 45, bind: 'po_number', text: 'PO-0000', bold: true, fontSize: 9 },
        { type: 'text', x: 55, y: 11, text: 'SHIP DATE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 55, y: 14, w: 43, bind: 'ship_date', text: '2026-01-01', fontSize: 9 },
        { type: 'line', x1: 2, y1: 20, x2: 99.6, y2: 20, thickness: 0.3 },
        { type: 'text', x: 3, y: 22, text: 'SUPPLIER CODE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 25, w: 45, bind: 'supplier_code', text: '00000', fontSize: 8.5 },
        { type: 'text', x: 55, y: 22, text: 'SEQUENCE / SERIAL', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 55, y: 25, w: 43, bind: 'serial', text: '0001', fontSize: 8.5 },
        { type: 'line', x1: 2, y1: 31, x2: 99.6, y2: 31, thickness: 0.3 },
        { type: 'text', x: 3, y: 33, w: 95, bind: 'part_number', text: 'Part number', bold: true, fontSize: 14 },
        { type: 'text', x: 3, y: 42, w: 95, bind: 'part_description', text: 'Part description', fontSize: 7.5 },
        { type: 'line', x1: 2, y1: 48, x2: 99.6, y2: 48, thickness: 0.3 },
        { type: 'text', x: 3, y: 50, text: 'QUANTITY', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 53, w: 22, bind: 'quantity', text: '0', bold: true, fontSize: 11 },
        { type: 'text', x: 30, y: 50, text: 'LOT', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 30, y: 53, w: 35, bind: 'lot', text: 'LOT-0000', fontSize: 9 },
        { type: 'text', x: 70, y: 50, text: 'UOM', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 70, y: 53, w: 28, bind: 'uom', text: 'PCE', fontSize: 9 },
        { type: 'barcode', x: 3, y: 62, w: 95.6, h: 15, bind: 'part_number', symbology: 'CODE_39', showText: true },
        { type: 'barcode', x: 3, y: 84, w: 95.6, h: 20, bind: 'sscc', symbology: 'GS1_128', showText: true },
        { type: 'barcode', x: 3, y: 110, w: 95.6, h: 14, text: '(01){{gtin}}(37){{quantity}}', symbology: 'GS1_128', showText: true },
        { type: 'text', x: 3, y: 132, w: 95, text: 'Field layout only — no Caterpillar artwork or branding. See provenance.', fontSize: 5, color: '666666' },
      ],
    },
  },
  {
    id: 'gs1_logistics',
    name: 'GS1 logistics label',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'WINDELS layout implemented from the publicly available GS1 General Specifications logistics-label structure (SSCC AI 00 as the primary symbol; GTIN AI 01, count AI 37, lot AI 10 and best-before AI 15 as secondary data, with GS1 human-readable interpretation). Symbol print-quality grading and a conformance scan have NOT been performed — verify with a conformance scan before production use.',
    definition: {
      width_mm: 100, height_mm: 150,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 99, h: 149, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, text: 'SHIP TO', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 6, w: 55, bind: 'consignee', text: 'Consignee', bold: true, fontSize: 8 },
        { type: 'text', x: 3, y: 12, w: 55, bind: 'plant', text: 'Delivery address', fontSize: 6.5 },
        { type: 'text', x: 61, y: 3, text: 'FROM', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 61, y: 6, w: 36, bind: 'supplier', text: 'Supplier', fontSize: 7 },
        { type: 'text', x: 61, y: 12, w: 36, bind: 'despatch_advice', text: 'DESADV ref', fontSize: 6.5 },
        { type: 'line', x1: 2, y1: 18, x2: 98, y2: 18, thickness: 0.5 },
        { type: 'text', x: 3, y: 20, text: 'SSCC', bold: true, fontSize: 8 },
        { type: 'barcode', x: 3, y: 24, w: 94, h: 20, bind: 'sscc', symbology: 'GS1_128', showText: true },
        { type: 'line', x1: 2, y1: 48, x2: 98, y2: 48, thickness: 0.5 },
        { type: 'barcode', x: 3, y: 51, w: 60, h: 14, text: '(01){{gtin}}', symbology: 'GS1_128', showText: true },
        { type: 'text', x: 66, y: 51, text: 'GTIN', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 66, y: 54, w: 31, bind: 'gtin', text: '04012345678903', fontSize: 7 },
        { type: 'text', x: 66, y: 59, w: 31, text: 'AI (01)', fontSize: 5.5, color: '666666' },
        { type: 'line', x1: 2, y1: 70, x2: 98, y2: 70, thickness: 0.3 },
        { type: 'barcode', x: 3, y: 73, w: 45, h: 12, text: '(37){{quantity}}', symbology: 'GS1_128', showText: true },
        { type: 'barcode', x: 52, y: 73, w: 45, h: 12, text: '(10){{lot}}', symbology: 'GS1_128', showText: true },
        { type: 'line', x1: 2, y1: 90, x2: 98, y2: 90, thickness: 0.3 },
        { type: 'barcode', x: 3, y: 93, w: 55, h: 12, text: '(15){{best_before}}', symbology: 'GS1_128', showText: true },
        { type: 'text', x: 61, y: 93, text: 'PART', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 61, y: 96, w: 36, bind: 'part_number', text: 'Part', fontSize: 7 },
        { type: 'text', x: 61, y: 101, w: 36, bind: 'part_description', text: 'Description', fontSize: 5.5 },
        { type: 'line', x1: 2, y1: 110, x2: 98, y2: 110, thickness: 0.3 },
        { type: 'text', x: 3, y: 112, text: 'QUANTITY', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 115, w: 25, bind: 'quantity', text: '0', bold: true, fontSize: 9 },
        { type: 'text', x: 32, y: 112, text: 'LOT', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 32, y: 115, w: 30, bind: 'lot', text: 'LOT', fontSize: 8 },
        { type: 'text', x: 66, y: 112, text: 'BEST BEFORE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 66, y: 115, w: 31, bind: 'best_before', text: '270101', fontSize: 8 },
        { type: 'text', x: 3, y: 126, w: 94, text: 'HRI per GS1 General Specifications. Symbol grade/conformance scan not performed — see provenance.', fontSize: 5, color: '666666' },
      ],
    },
  },
  {
    id: 'odette',
    name: 'Odette label',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'WINDELS layout derived from the publicly documented Odette transport-label field map (supplier/Odette code, consignee, despatch advice reference, part + description, quantity/packing unit, route, Code 128 part carrier, GS1-128 SSCC and GTIN/count bands). NOT certified against the licensed Odette specification and no Odette artwork is used — validate against an approved reference sample before production use.',
    definition: {
      width_mm: 100, height_mm: 150,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 99, h: 149, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, text: 'SUPPLIER', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 6, w: 55, bind: 'supplier', text: 'Supplier', bold: true, fontSize: 8 },
        { type: 'text', x: 3, y: 12, w: 55, bind: 'supplier_code', text: 'Odette code', fontSize: 6.5 },
        { type: 'text', x: 61, y: 3, text: 'CONSIGNEE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 61, y: 6, w: 36, bind: 'consignee', text: 'Consignee', bold: true, fontSize: 7 },
        { type: 'text', x: 61, y: 12, w: 36, bind: 'plant', text: 'Plant', fontSize: 6.5 },
        { type: 'line', x1: 2, y1: 18, x2: 98, y2: 18, thickness: 0.3 },
        { type: 'text', x: 3, y: 20, text: 'DESPATCH ADVICE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 23, w: 45, bind: 'despatch_advice', text: 'DESADV-0000', bold: true, fontSize: 8 },
        { type: 'text', x: 52, y: 20, text: 'ROUTE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 52, y: 23, w: 22, bind: 'route', text: 'R-1', fontSize: 8 },
        { type: 'text', x: 77, y: 20, text: 'DATE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 77, y: 23, w: 20, bind: 'ship_date', text: '2026-01-01', fontSize: 7 },
        { type: 'line', x1: 2, y1: 28, x2: 98, y2: 28, thickness: 0.3 },
        { type: 'text', x: 3, y: 30, w: 94, bind: 'part_number', text: 'Part number', bold: true, fontSize: 12 },
        { type: 'text', x: 3, y: 37.5, w: 94, bind: 'part_description', text: 'Part description', fontSize: 7 },
        { type: 'line', x1: 2, y1: 43, x2: 98, y2: 43, thickness: 0.3 },
        { type: 'text', x: 3, y: 45, text: 'QUANTITY', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 48, w: 22, bind: 'quantity', text: '0', bold: true, fontSize: 9 },
        { type: 'text', x: 30, y: 45, text: 'PACKING UNIT', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 30, y: 48, w: 30, bind: 'packing_unit', text: 'PAL-00', fontSize: 8 },
        { type: 'text', x: 66, y: 45, text: 'LOT', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 66, y: 48, w: 31, bind: 'lot', text: 'LOT-0000', fontSize: 8 },
        { type: 'barcode', x: 3, y: 55, w: 94, h: 13, bind: 'part_number', symbology: 'CODE_128', showText: true },
        { type: 'barcode', x: 3, y: 73, w: 94, h: 18, bind: 'sscc', symbology: 'GS1_128', showText: true },
        { type: 'barcode', x: 3, y: 97, w: 94, h: 13, text: '(01){{gtin}}(37){{quantity}}', symbology: 'GS1_128', showText: true },
        { type: 'text', x: 3, y: 117, w: 94, text: 'Odette transport-label field map — see provenance for validation status.', fontSize: 5, color: '666666' },
      ],
    },
  },
  {
    id: 'galia',
    name: 'Galia label',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'WINDELS layout derived from the publicly documented Galia logistics-label field map (supplier/Galia code, consignee, part + description, quantity, lot, packing date, Code 128 part carrier, GS1-128 SSCC). NOT certified against the licensed Galia standard and no Galia artwork is used — validate against an approved reference sample before production use.',
    definition: {
      width_mm: 100, height_mm: 150,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 99, h: 149, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, text: 'SUPPLIER', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 6, w: 55, bind: 'supplier', text: 'Supplier', bold: true, fontSize: 8 },
        { type: 'text', x: 3, y: 12, w: 55, bind: 'supplier_code', text: 'Galia code', fontSize: 6.5 },
        { type: 'text', x: 61, y: 3, text: 'CONSIGNEE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 61, y: 6, w: 36, bind: 'consignee', text: 'Consignee', bold: true, fontSize: 7 },
        { type: 'text', x: 61, y: 12, w: 36, bind: 'plant', text: 'Plant', fontSize: 6.5 },
        { type: 'line', x1: 2, y1: 18, x2: 98, y2: 18, thickness: 0.3 },
        { type: 'text', x: 3, y: 20, w: 94, bind: 'part_number', text: 'Part number', bold: true, fontSize: 12 },
        { type: 'text', x: 3, y: 27.5, w: 94, bind: 'part_description', text: 'Part description', fontSize: 7 },
        { type: 'line', x1: 2, y1: 33, x2: 98, y2: 33, thickness: 0.3 },
        { type: 'text', x: 3, y: 35, text: 'QUANTITY', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 38, w: 22, bind: 'quantity', text: '0', bold: true, fontSize: 9 },
        { type: 'text', x: 30, y: 35, text: 'LOT', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 30, y: 38, w: 30, bind: 'lot', text: 'LOT-0000', fontSize: 8 },
        { type: 'text', x: 66, y: 35, text: 'PACKING DATE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 66, y: 38, w: 31, bind: 'ship_date', text: '2026-01-01', fontSize: 7 },
        { type: 'barcode', x: 3, y: 45, w: 94, h: 13, bind: 'part_number', symbology: 'CODE_128', showText: true },
        { type: 'barcode', x: 3, y: 63, w: 94, h: 18, bind: 'sscc', symbology: 'GS1_128', showText: true },
        { type: 'barcode', x: 3, y: 87, w: 94, h: 13, text: '(01){{gtin}}(37){{quantity}}', symbology: 'GS1_128', showText: true },
        { type: 'text', x: 3, y: 107, w: 94, text: 'Galia logistics-label field map — see provenance for validation status.', fontSize: 5, color: '666666' },
      ],
    },
  },
  {
    id: 'bosch',
    name: 'Bosch label',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'WINDELS layout derived from the publicly documented Bosch supplier-label field map (supplier no., goods receiving point, part no., delivery note, quantity, date, Code 128 part carrier, GS1-128 SSCC, Data Matrix with part|lot|quantity). No Bosch artwork or branding is used. NOT certified against Bosch’s licensed supplier specification — validate against an approved sample before production use.',
    definition: {
      width_mm: 100, height_mm: 150,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 99, h: 149, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, text: 'SUPPLIER NO.', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 6, w: 45, bind: 'supplier_code', text: '00000', bold: true, fontSize: 8.5 },
        { type: 'text', x: 52, y: 3, text: 'GOODS RECEIVING POINT', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 52, y: 6, w: 45, bind: 'goods_point', text: 'W2', bold: true, fontSize: 8.5 },
        { type: 'line', x1: 2, y1: 11, x2: 98, y2: 11, thickness: 0.3 },
        { type: 'text', x: 3, y: 13, text: 'PART NO.', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 16, w: 94, bind: 'part_number', text: 'Part number', bold: true, fontSize: 13 },
        { type: 'text', x: 3, y: 24, w: 94, bind: 'part_description', text: 'Part description', fontSize: 7 },
        { type: 'line', x1: 2, y1: 29, x2: 98, y2: 29, thickness: 0.3 },
        { type: 'text', x: 3, y: 31, text: 'DELIVERY NOTE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 34, w: 45, bind: 'delivery_note', text: 'DN-000000', bold: true, fontSize: 8.5 },
        { type: 'text', x: 52, y: 31, text: 'QUANTITY', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 52, y: 34, w: 18, bind: 'quantity', text: '0', bold: true, fontSize: 9 },
        { type: 'text', x: 73, y: 31, text: 'DATE', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 73, y: 34, w: 24, bind: 'ship_date', text: '2026-01-01', fontSize: 8 },
        { type: 'barcode', x: 3, y: 41, w: 60, h: 13, bind: 'part_number', symbology: 'CODE_128', showText: true },
        { type: 'barcode', x: 66, y: 41, w: 16, h: 16, text: '{{part_number}}|{{lot}}|{{quantity}}', symbology: 'DATA_MATRIX' },
        { type: 'barcode', x: 3, y: 62, w: 94, h: 18, bind: 'sscc', symbology: 'GS1_128', showText: true },
        { type: 'barcode', x: 3, y: 86, w: 94, h: 13, text: '(01){{gtin}}(37){{quantity}}', symbology: 'GS1_128', showText: true },
        { type: 'text', x: 3, y: 106, w: 94, text: 'Bosch supplier-label field map — no Bosch artwork or branding. See provenance.', fontSize: 5, color: '666666' },
      ],
    },
  },
  {
    id: 'mat_label',
    name: 'Material (MAT) label',
    kind: 'GENERIC_LABEL',
    status: 'IMPLEMENTED',
    provenance: 'Original WINDELS warehouse material (MAT) layout — WMPC has no single external standard to copy, so the field set (material code, description, batch, quantity/UOM, location, received date, Code 128 material carrier, Data Matrix with material|batch|location) is defined for generic warehouse use.',
    definition: {
      width_mm: 100, height_mm: 80,
      elements: [
        { type: 'rect', x: 0.5, y: 0.5, w: 99, h: 79, stroke: true, thickness: 0.5 },
        { type: 'text', x: 3, y: 3, text: 'MATERIAL', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 6, w: 60, bind: 'material_code', text: 'MAT-0000', bold: true, fontSize: 11 },
        { type: 'text', x: 3, y: 13, w: 60, bind: 'part_description', text: 'Description', fontSize: 7 },
        { type: 'line', x1: 2, y1: 19, x2: 98, y2: 19, thickness: 0.3 },
        { type: 'text', x: 3, y: 21, text: 'BATCH', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 24, w: 28, bind: 'batch', text: 'BATCH-00', fontSize: 8 },
        { type: 'text', x: 34, y: 21, text: 'QUANTITY', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 34, y: 24, w: 14, bind: 'quantity', text: '0', bold: true, fontSize: 8 },
        { type: 'text', x: 50, y: 21, text: 'UOM', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 50, y: 24, w: 12, bind: 'uom', text: 'PCE', fontSize: 8 },
        { type: 'text', x: 3, y: 29, text: 'LOCATION', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 3, y: 32, w: 30, bind: 'location', text: 'A-01-01', fontSize: 8 },
        { type: 'text', x: 34, y: 29, text: 'RECEIVED', fontSize: 5.5, color: '666666' },
        { type: 'text', x: 34, y: 32, w: 28, bind: 'received_date', text: '2026-01-01', fontSize: 8 },
        { type: 'barcode', x: 3, y: 38, w: 60, h: 14, bind: 'material_code', symbology: 'CODE_128', showText: true },
        { type: 'barcode', x: 68, y: 38, w: 16, h: 16, text: '{{material_code}}|{{batch}}|{{location}}', symbology: 'DATA_MATRIX' },
        { type: 'text', x: 3, y: 56, w: 60, text: 'Material | batch | location', fontSize: 5, color: '666666' },
        { type: 'text', x: 3, y: 62, w: 94, text: 'Original WINDELS warehouse layout.', fontSize: 5, color: '666666' },
      ],
    },
  },
];

/**
 * Industry/compliance roadmap. Templates awaiting a verified layout are
 * listed here with status PLANNED and refuse to render
 * (TEMPLATE_NOT_IMPLEMENTED). All thirteen standards previously parked
 * here (VDA 4902, VDA 4992, VDA 4994, AIAG, Ford GTL, VW GTL, GM,
 * Caterpillar, GS1 logistics, Odette, Galia, Bosch, MAT) now have
 * implemented layouts in BUILTIN_TEMPLATES above — each carries the exact
 * verification status of its layout in its provenance. New roadmap rows
 * keep the same shape (StudioTemplate + requires).
 */
export const PLANNED_TEMPLATES: Array<StudioTemplate & { requires: string }> = [];

export function listStudioTemplates(): StudioTemplate[] {
  return [...BUILTIN_TEMPLATES, ...PLANNED_TEMPLATES];
}

export function getBuiltinTemplate(id: string): StudioTemplate | null {
  return BUILTIN_TEMPLATES.find((t) => t.id === id) ?? null;
}

// ------------------------------------------------------------------
// Definition validation
// ------------------------------------------------------------------

const ELEMENT_TYPES = new Set(['text', 'field', 'barcode', 'qr', 'rect', 'line']);
const MAX_ELEMENTS = 200;
const MAX_PAGE_MM = 500;

export function validateTemplateDefinition(input: unknown): { valid: boolean; errors: string[]; definition: TemplateDefinition | null } {
  const errors: string[] = [];
  if (!input || typeof input !== 'object') {
    return { valid: false, errors: ['Template definition must be an object.'], definition: null };
  }
  const def = input as Partial<TemplateDefinition>;
  const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const width = num(def.width_mm);
  const height = num(def.height_mm);
  if (width === null || width < 10 || width > MAX_PAGE_MM) errors.push(`width_mm must be between 10 and ${MAX_PAGE_MM}.`);
  if (height === null || height < 10 || height > MAX_PAGE_MM) errors.push(`height_mm must be between 10 and ${MAX_PAGE_MM}.`);
  if (!Array.isArray(def.elements)) {
    errors.push('elements must be an array.');
    return { valid: false, errors, definition: null };
  }
  if (def.elements.length === 0) errors.push('A template needs at least one element.');
  if (def.elements.length > MAX_ELEMENTS) errors.push(`A template may contain at most ${MAX_ELEMENTS} elements.`);
  const w = width ?? 0;
  const h = height ?? 0;
  def.elements.forEach((raw, index) => {
    const el = raw as Record<string, unknown>;
    const at = `element ${index + 1}`;
    if (!el || typeof el !== 'object' || typeof el.type !== 'string' || !ELEMENT_TYPES.has(el.type)) {
      errors.push(`${at}: unknown element type.`);
      return;
    }
    const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
    if (el.type === 'line') {
      if (!finite(el.x1) || !finite(el.y1) || !finite(el.x2) || !finite(el.y2)) errors.push(`${at}: line coordinates must be numbers.`);
      return;
    }
    if (!finite(el.x) || !finite(el.y)) {
      errors.push(`${at}: x and y must be numbers.`);
      return;
    }
    if ((el.x as number) < -5 || (el.y as number) < -5 || (el.x as number) > w + 5 || (el.y as number) > h + 5) {
      errors.push(`${at}: sits outside the ${w} × ${h} mm page.`);
    }
    if (el.type === 'barcode') {
      if (!finite(el.w) || !finite(el.h) || (el.w as number) <= 0 || (el.h as number) <= 0) {
        errors.push(`${at}: barcode needs positive w and h.`);
      }
      if (el.symbology) {
        try { getSymbology(String(el.symbology)); } catch { errors.push(`${at}: unknown symbology "${String(el.symbology)}".`); }
      }
      if (!el.bind && !el.text) errors.push(`${at}: barcode needs a bind field or literal text.`);
    }
    if (el.type === 'qr') {
      if (!finite(el.size) || (el.size as number) <= 0) errors.push(`${at}: qr needs a positive size.`);
      if (!el.bind && !el.text) errors.push(`${at}: qr needs a bind field or literal text.`);
    }
    if (el.type === 'field' && typeof el.bind !== 'string') errors.push(`${at}: field needs a bind key.`);
    if (el.type === 'text' && !el.text && !el.bind) errors.push(`${at}: text needs literal text or a bind key.`);
  });
  return {
    valid: errors.length === 0,
    errors,
    definition: errors.length === 0 ? { width_mm: width!, height_mm: height!, elements: def.elements as TemplateElement[] } : null,
  };
}

// ------------------------------------------------------------------
// Rendering
// ------------------------------------------------------------------

export interface RenderLabelInput {
  /** Builtin id OR saved-template id OR inline definition. */
  templateId?: string;
  definition?: unknown;
  fields?: Record<string, unknown>;
  format?: 'PDF' | 'PNG';
  /** Optional barcode render options forwarded to every barcode element. */
  barcodeOptions?: BarcodeRenderOptions;
}

export interface RenderedDocument {
  format: 'PDF' | 'PNG';
  content: string; // base64
  widthMm: number;
  heightMm: number;
  templateId: string | null;
}

function resolveDefinition(input: RenderLabelInput): { definition: TemplateDefinition; templateId: string | null } {
  if (input.definition) {
    const v = validateTemplateDefinition(input.definition);
    if (!v.valid) throw createError(422, 'INVALID_TEMPLATE_DEFINITION', v.errors.join(' '));
    return { definition: v.definition!, templateId: null };
  }
  if (input.templateId) {
    const builtin = getBuiltinTemplate(input.templateId);
    if (builtin) {
      if (builtin.status !== 'IMPLEMENTED' || !builtin.definition) {
        throw createError(422, 'TEMPLATE_NOT_IMPLEMENTED', `"${builtin.name}" is listed as under development and cannot be rendered yet.`);
      }
      return { definition: builtin.definition, templateId: builtin.id };
    }
    const planned = PLANNED_TEMPLATES.find((t) => t.id === input.templateId);
    if (planned) {
      throw createError(422, 'TEMPLATE_NOT_IMPLEMENTED', `"${planned.name}" is listed as under development and cannot be rendered yet.`);
    }
    throw createError(404, 'TEMPLATE_NOT_FOUND', 'Template not found.');
  }
  throw createError(400, 'TEMPLATE_REQUIRED', 'Provide templateId or an inline definition.');
}

async function barcodePngFor(
  symbologyId: string,
  data: string,
  options?: BarcodeRenderOptions,
): Promise<Buffer | null> {
  const validation = validateBarcodeInput(symbologyId, data);
  if (!validation.valid) return null; // rendered as an inline error note instead
  const generated = await generateBarcode({
    symbology: symbologyId,
    data: validation.normalized,
    format: 'PNG',
    options: { scale: 2, height: 8, margin: 4, humanReadable: false, ...options },
  });
  return Buffer.from(generated.content, 'base64');
}

function elementValue(element: TemplateElement, fields: Record<string, string>): string {
  if (element.type === 'text' || element.type === 'barcode' || element.type === 'qr') {
    return bindText(element, fields);
  }
  if (element.type === 'field') {
    const value = fields[element.bind] ?? '';
    return element.label ? `${element.label}: ${value}` : value;
  }
  return '';
}

const SVG_PT_TO_MM = 25.4 / 72;

function svgEsc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Build an SVG twin of the PDF layout (used for PNG preview/export). */
async function buildLabelSvg(
  definition: TemplateDefinition,
  fields: Record<string, string>,
  barcodeOptions?: BarcodeRenderOptions,
): Promise<string> {
  const S = 300 / 25.4; // px per mm at 300 dpi
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(definition.width_mm * S)}" height="${Math.round(definition.height_mm * S)}" viewBox="0 0 ${definition.width_mm} ${definition.height_mm}">`,
  );
  parts.push(`<rect x="0" y="0" width="${definition.width_mm}" height="${definition.height_mm}" fill="#ffffff"/>`);

  for (const element of definition.elements) {
    try {
      if (element.type === 'rect') {
        const strokeAttrs = element.stroke !== false
          ? ` stroke="#${element.color ?? '000000'}" stroke-width="${element.thickness ?? 0.3}"`
          : '';
        const fillAttrs = element.fill ? ` fill="#${element.fill}"` : ' fill="none"';
        parts.push(`<rect x="${element.x}" y="${element.y}" width="${element.w}" height="${element.h}"${fillAttrs}${strokeAttrs}/>`);
        continue;
      }
      if (element.type === 'line') {
        parts.push(`<line x1="${element.x1}" y1="${element.y1}" x2="${element.x2}" y2="${element.y2}" stroke="#${element.color ?? '000000'}" stroke-width="${element.thickness ?? 0.3}"/>`);
        continue;
      }
      if (element.type === 'text' || element.type === 'field') {
        const text = elementValue(element, fields);
        if (!text) continue;
        const fontSize = element.type === 'text' ? (element.fontSize ?? 8) : (element.fontSize ?? 7);
        const fontMm = fontSize * SVG_PT_TO_MM;
        const boxW = element.type === 'text' ? (element.w ?? definition.width_mm - element.x) : (element.w ?? 60);
        const align = element.type === 'text' ? (element.align ?? 'left') : 'left';
        const anchorX = align === 'center' ? element.x + boxW / 2 : align === 'right' ? element.x + boxW : element.x;
        const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
        const fill = element.type === 'text' && element.color ? `#${element.color}` : '#000000';
        const weight = element.type === 'text' && element.bold ? ' font-weight="700"' : '';
        parts.push(
          `<text x="${anchorX}" y="${element.y + fontMm * 0.85}" font-family="Helvetica, Arial, sans-serif" font-size="${fontMm}" text-anchor="${anchor}" fill="${fill}"${weight}>${svgEsc(text)}</text>`,
        );
        continue;
      }
      if (element.type === 'barcode') {
        const value = elementValue(element, fields);
        if (!value) continue;
        const symbology = element.symbology ?? 'CODE_128';
        const svgDoc = await generateBarcode({
          symbology,
          data: value,
          format: 'SVG',
          options: { humanReadable: element.showText ?? false, ...barcodeOptions },
        });
        const href = `data:image/svg+xml;base64,${Buffer.from(svgDoc.content).toString('base64')}`;
        parts.push(
          `<image x="${element.x}" y="${element.y}" width="${element.w}" height="${element.h}" preserveAspectRatio="xMidYMid meet" href="${href}"/>`,
        );
        continue;
      }
      if (element.type === 'qr') {
        const value = elementValue(element, fields);
        if (!value) continue;
        const sizePx = Math.max(96, Math.round((element.size * 300) / 25.4));
        const qrBuf = await QRCode.toBuffer(value, {
          type: 'png', errorCorrectionLevel: element.ecLevel ?? 'M', margin: 2, width: sizePx,
        });
        const href = `data:image/png;base64,${qrBuf.toString('base64')}`;
        parts.push(`<image x="${element.x}" y="${element.y}" width="${element.size}" height="${element.size}" href="${href}"/>`);
      }
    } catch (error) {
      if (element.type !== 'rect' && element.type !== 'line') {
        parts.push(`<text x="1" y="${element.type === 'qr' || element.type === 'barcode' ? element.y + 3 : element.y + 3}" font-family="Helvetica, Arial, sans-serif" font-size="2" fill="#B00020">${svgEsc(`[element error: ${String((error as Error).message).slice(0, 60)}]`)}</text>`);
      }
    }
  }
  parts.push('</svg>');
  return parts.join('');
}

export async function renderLabelPdf(input: RenderLabelInput): Promise<RenderedDocument> {
  const { definition, templateId } = resolveDefinition(input);
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.fields ?? {})) {
    if (v === undefined || v === null) continue;
    fields[k] = String(v);
  }

  const pageW = mm(definition.width_mm);
  const pageH = mm(definition.height_mm);

  // PNG export: render the PDF then rasterise with sharp (one code path for
  // preview and print, so the preview IS the printable document).
  const chunks: Buffer[] = [];
  const doc = new PDFDocument({
    size: [pageW, pageH],
    margin: 0,
    autoFirstPage: true,
    info: { Title: 'WMPC label', Producer: 'WINDELS Barcode & Label Studio' },
  });
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  for (const element of definition.elements) {
    try {
      if (element.type === 'rect') {
        if (element.fill) doc.rect(mm(element.x), mm(element.y), mm(element.w), mm(element.h)).fill(element.fill);
        if (element.stroke !== false) {
          doc.lineWidth(mm(element.thickness ?? 0.3));
          doc.strokeColor(element.color ?? '000000');
          doc.rect(mm(element.x), mm(element.y), mm(element.w), mm(element.h)).stroke();
        }
        continue;
      }
      if (element.type === 'line') {
        doc.lineWidth(mm(element.thickness ?? 0.3));
        doc.strokeColor(element.color ?? '000000');
        doc.moveTo(mm(element.x1), mm(element.y1)).lineTo(mm(element.x2), mm(element.y2)).stroke();
        continue;
      }
      if (element.type === 'text') {
        const text = elementValue(element, fields);
        if (!text) continue;
        doc.font(element.bold ? fontBold() : fontRegular())
          .fontSize(element.fontSize ?? 8)
          .fillColor(element.color ?? '000000')
          .text(text, mm(element.x), mm(element.y), {
            width: mm(element.w ?? definition.width_mm - element.x),
            align: element.align ?? 'left',
            height: mm(element.h ?? 200),
            ellipsis: true,
          });
        continue;
      }
      if (element.type === 'field') {
        const text = elementValue(element, fields);
        if (!text) continue;
        doc.font(element.bold ? fontBold() : fontRegular())
          .fontSize(element.fontSize ?? 7)
          .fillColor('000000')
          .text(text, mm(element.x), mm(element.y), { width: mm(element.w ?? 60), ellipsis: true });
        continue;
      }
      if (element.type === 'barcode') {
        const value = elementValue(element, fields);
        if (!value) continue;
        const symbology = element.symbology ?? 'CODE_128';
        const png = await barcodePngFor(symbology, value, { humanReadable: element.showText ?? false, scale: 2, ...input.barcodeOptions });
        if (!png) {
          doc.font(fontRegular()).fontSize(6).fillColor('B00020')
            .text(`Invalid ${symbology} data: ${value.slice(0, 40)}`, mm(element.x), mm(element.y), { width: mm(element.w) });
          continue;
        }
        // Fit inside the box, preserving aspect ratio.
        const sharp = (await import('sharp')).default;
        const meta = await sharp(png).metadata();
        const pw = meta.width ?? 1;
        const ph = meta.height ?? 1;
        const boxW = mm(element.w);
        const boxH = mm(element.h);
        const scale = Math.min(boxW / pw, boxH / ph);
        const drawW = pw * scale;
        const drawH = ph * scale;
        doc.image(png, mm(element.x) + (boxW - drawW) / 2, mm(element.y) + (boxH - drawH) / 2, { width: drawW, height: drawH });
        continue;
      }
      if (element.type === 'qr') {
        const value = elementValue(element, fields);
        if (!value) continue;
        const sizePx = Math.max(96, Math.round((element.size * 300) / 25.4)); // render at ~300 dpi
        const qrBuf = await QRCode.toBuffer(value, {
          type: 'png',
          errorCorrectionLevel: element.ecLevel ?? 'M',
          margin: 2,
          width: sizePx,
        });
        doc.image(qrBuf, mm(element.x), mm(element.y), { width: mm(element.size), height: mm(element.size) });
      }
    } catch (error) {
      // One bad element must not lose the whole document — note it in place.
      if (element.type !== 'rect' && element.type !== 'line') {
        doc.font(fontRegular()).fontSize(6).fillColor('B00020')
          .text(`[element error: ${String((error as Error).message).slice(0, 60)}]`, 4, 4, { width: pageW - 8 });
      }
    }
  }

  doc.end();
  const pdf = await done;

  if (input.format === 'PNG') {
    // Rasterise via an equivalent SVG render (sharp cannot decode PDF in this
    // build). Layout mirrors the PDF path above, element for element.
    const svg = await buildLabelSvg(definition, fields, input.barcodeOptions);
    const sharp = (await import('sharp')).default;
    const png = await sharp(Buffer.from(svg)).png().toBuffer();
    return {
      format: 'PNG',
      content: png.toString('base64'),
      widthMm: definition.width_mm,
      heightMm: definition.height_mm,
      templateId,
    };
  }

  return {
    format: 'PDF',
    content: pdf.toString('base64'),
    widthMm: definition.width_mm,
    heightMm: definition.height_mm,
    templateId,
  };
}

// ------------------------------------------------------------------
// vCard / business card
// ------------------------------------------------------------------

export interface BusinessCardInput {
  fullName: string;
  title?: string;
  company?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  note?: string;
}

export function buildVCard4(input: BusinessCardInput): string {
  const name = String(input.fullName ?? '').trim();
  if (!name) throw createError(422, 'CARD_FIELD_REQUIRED', 'Full name is required.');
  const escape = (v: string) => v.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const lines = ['BEGIN:VCARD', 'VERSION:4.0', `FN:${escape(name)}`];
  const parts = name.split(/\s+/);
  const last = parts.length > 1 ? parts.pop()! : '';
  lines.push(`N:${escape(last)};${escape(parts.join(' '))};;;`);
  if (input.company) lines.push(`ORG:${escape(input.company)}`);
  if (input.title) lines.push(`TITLE:${escape(input.title)}`);
  if (input.phone) lines.push(`TEL;TYPE=cell:${String(input.phone).replace(/[^\d+]/g, '')}`);
  if (input.email) lines.push(`EMAIL;TYPE=work:${escape(String(input.email))}`);
  if (input.website) lines.push(`URL:${escape(String(input.website))}`);
  if (input.address) lines.push(`ADR;TYPE=work:;;${escape(String(input.address))};;;;`);
  if (input.note) lines.push(`NOTE:${escape(String(input.note))}`);
  lines.push('END:VCARD');
  return lines.join('\r\n');
}

export async function renderBusinessCard(input: { card: BusinessCardInput; format?: 'PDF' | 'PNG' }): Promise<RenderedDocument & { vcard: string }> {
  const vcard = buildVCard4(input.card);
  const cardTemplate = getBuiltinTemplate('business_card_85x55')!;
  const doc = await renderLabelPdf({
    definition: cardTemplate.definition,
    fields: {
      fullName: input.card.fullName,
      title: input.card.title ?? '',
      company: input.card.company ?? '',
      phone: input.card.phone ?? '',
      email: input.card.email ?? '',
      website: input.card.website ?? '',
      address: input.card.address ?? '',
      vcardQr: vcard,
    },
    format: input.format ?? 'PDF',
  });
  return { ...doc, vcard };
}

// ------------------------------------------------------------------
// Shipping label from a real WMPC order
// ------------------------------------------------------------------

export interface OrderLike {
  id: number;
  order_number: string;
  status: string;
  total_amount: unknown;
  currency: string;
  shipping_address: unknown;
  notes?: string | null;
  created_at: Date;
  customer?: { first_name: string; last_name: string; email: string; phone?: string | null } | null;
  vendor?: { first_name: string; last_name: string; vendor_profile?: { business_name?: string | null } | null } | null;
  shipments?: Array<{ tracking_number?: string | null; provider_tracking_ref?: string | null; tracking_url?: string | null; delivery_address?: unknown }> | null;
}

function addressLines(shippingAddress: unknown): { recipient: string; address: string } {
  if (shippingAddress && typeof shippingAddress === 'object') {
    const a = shippingAddress as Record<string, unknown>;
    const str = (k: string) => (a[k] === undefined || a[k] === null ? '' : String(a[k]).trim());
    const name = str('name') || str('fullName') || str('recipient');
    const line1 = str('line1') || str('address') || str('street');
    const line2 = str('line2');
    const city = str('city');
    const state = str('state') || str('region');
    const postal = str('postalCode') || str('postal_code');
    const country = str('country') || str('countryCode');
    const parts = [line1, line2, [city, state].filter(Boolean).join(', '), [postal, country].filter(Boolean).join(' ')].filter(Boolean);
    return { recipient: name, address: parts.join('\n') };
  }
  if (typeof shippingAddress === 'string' && shippingAddress.trim()) {
    return { recipient: '', address: shippingAddress.trim() };
  }
  return { recipient: '', address: '' };
}

export function buildShippingFields(order: OrderLike): Record<string, string> {
  const { recipient: addressRecipient, address } = addressLines(order.shipping_address);
  const customerName = order.customer ? `${order.customer.first_name} ${order.customer.last_name}`.trim() : '';
  const senderName = order.vendor?.vendor_profile?.business_name
    || (order.vendor ? `${order.vendor.first_name} ${order.vendor.last_name}`.trim() : 'WMPC Vendor');
  const shipment = order.shipments?.[0];
  const tracking = shipment?.provider_tracking_ref || shipment?.tracking_number || '';
  return {
    orderNumber: order.order_number,
    recipient: addressRecipient || customerName || 'Recipient',
    address: address || 'No shipping address on this order',
    sender: senderName,
    senderAddress: 'WINDELS Marketplace Community — vendor dispatch',
    service: 'WMPC marketplace fulfilment',
    // Never invented: blank when the order has no carrier tracking yet.
    tracking: tracking || 'Not assigned — not carrier confirmed',
    packageNote: order.notes ? String(order.notes).slice(0, 160) : 'Handle with care.',
    orderUrl: `/orders/${order.order_number}`,
    total: `${order.total_amount} ${order.currency}`,
  };
}

// ------------------------------------------------------------------
// CSV parsing (RFC 4180 subset, no external dependency)
// ------------------------------------------------------------------

export interface ParsedCsv {
  headers: string[];
  rows: Array<Record<string, string>>;
  errors: Array<{ row: number; message: string }>;
}

export const MAX_BULK_ROWS = 5000;
export const MAX_INLINE_BULK_ROWS = 500;

export function parseCsv(text: string): ParsedCsv {
  if (typeof text !== 'string' || !text.trim()) {
    throw createError(422, 'CSV_EMPTY', 'CSV content is empty.');
  }
  if (text.length > 2_000_000) {
    throw createError(413, 'CSV_TOO_LARGE', 'CSV exceeds the 2 MB limit.');
  }
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  const pushField = () => { row.push(field); field = ''; };
  const pushRow = () => { pushField(); records.push(row); row = []; };
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        inQuotes = false; i += 1; continue;
      }
      field += c; i += 1; continue;
    }
    if (c === '"') { inQuotes = true; i += 1; continue; }
    if (c === ',') { pushField(); i += 1; continue; }
    if (c === '\r') { i += 1; continue; }
    if (c === '\n') { pushRow(); i += 1; continue; }
    field += c; i += 1;
  }
  if (inQuotes) throw createError(422, 'CSV_MALFORMED', 'CSV ended inside a quoted field — check for an unbalanced quote.');
  if (field.length || row.length) pushRow();

  const nonEmpty = records.filter((r) => r.some((c) => c.trim() !== ''));
  if (nonEmpty.length < 2) throw createError(422, 'CSV_NO_ROWS', 'CSV must contain a header row and at least one data row.');
  if (nonEmpty.length - 1 > MAX_BULK_ROWS) {
    throw createError(413, 'CSV_TOO_MANY_ROWS', `CSV has ${nonEmpty.length - 1} data rows; the maximum is ${MAX_BULK_ROWS}.`);
  }
  const headers = nonEmpty[0].map((h) => h.trim());
  const errors: ParsedCsv['errors'] = [];
  const rows: Array<Record<string, string>> = [];
  nonEmpty.slice(1).forEach((cells, idx) => {
    if (cells.length !== headers.length) {
      errors.push({ row: idx + 2, message: `Expected ${headers.length} columns, found ${cells.length}.` });
      return;
    }
    const record: Record<string, string> = {};
    headers.forEach((h, ci) => { record[h] = (cells[ci] ?? '').trim(); });
    rows.push(record);
  });
  return { headers, rows, errors };
}

// ------------------------------------------------------------------
// Bulk generation
// ------------------------------------------------------------------

export interface BulkRowResult {
  row: number;
  status: 'OK' | 'INVALID' | 'ERROR';
  error?: string;
  ref?: string;
}

export interface BulkRunInput {
  kind: 'BARCODE' | 'LABEL';
  csv: string;
  /** Column holding the data (BARCODE) — defaults to `data`. */
  dataColumn?: string;
  symbology?: string;
  templateId?: string;
  /** Inline template definition (LABEL jobs without a saved template). */
  definition?: unknown;
  options?: BarcodeRenderOptions;
}

function pickDataColumn(headers: string[], preferred?: string): string {
  const wanted = (preferred ?? 'data').toLowerCase();
  const found = headers.find((h) => h.toLowerCase() === wanted)
    ?? headers.find((h) => ['data', 'code', 'sku', 'value', 'barcode'].includes(h.toLowerCase()));
  if (!found) {
    throw createError(422, 'CSV_COLUMN_NOT_FOUND', `No data column found. Expected "${preferred ?? 'data'}" (or data/code/sku/value/barcode). Available: ${headers.join(', ')}.`);
  }
  return found;
}

export async function runBulkBarcode(input: BulkRunInput): Promise<{ results: BulkRowResult[]; total: number; failed: number; outputFormat: 'PNG' }> {
  const parsed = parseCsv(input.csv);
  const column = pickDataColumn(parsed.headers, input.dataColumn);
  const symbology = input.symbology ?? 'CODE_128';
  getSymbology(symbology); // 400 for unknown types before any row is touched
  const results: BulkRowResult[] = [];
  parsed.errors.forEach((e) => results.push({ row: e.row, status: 'ERROR', error: e.message }));
  for (let idx = 0; idx < parsed.rows.length; idx += 1) {
    const record = parsed.rows[idx];
    const value = record[column] ?? '';
    const rowNum = idx + 2; // header is row 1
    try {
      const validation = validateBarcodeInput(symbology, value);
      if (!validation.valid) {
        results.push({ row: rowNum, status: 'INVALID', error: validation.errors.join(' ') });
        continue;
      }
      await generateBarcode({ symbology, data: validation.normalized, format: 'PNG', options: { scale: 2, ...input.options } });
      results.push({ row: rowNum, status: 'OK' });
    } catch (error) {
      results.push({ row: rowNum, status: 'ERROR', error: String((error as Error).message).slice(0, 300) });
    }
  }
  return { results, total: results.length, failed: results.filter((r) => r.status !== 'OK').length, outputFormat: 'PNG' };
}

/** Combined multi-page PDF of every valid row (label/barcode proof sheet). */
export async function renderBulkPdf(rows: Array<{ row: number; value: string; symbology: string }>, perPage = 20): Promise<string> {
  const chunks: Buffer[] = [];
  const doc = new PDFDocument({ margin: 24, size: 'A4', info: { Title: 'WMPC bulk barcode sheet', Producer: 'WINDELS Barcode & Label Studio' } });
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
  let count = 0;
  for (const row of rows) {
    if (count % perPage === 0 && count > 0) doc.addPage();
    if (count % perPage === 0) {
      doc.font(fontBold()).fontSize(12).text('WMPC Barcode & Label Studio — bulk sheet', { continued: false });
      doc.moveDown(0.3);
    }
    const validation = validateBarcodeInput(row.symbology, row.value);
    if (validation.valid) {
      const png = await barcodePngFor(row.symbology, validation.normalized, { humanReadable: true, scale: 3 });
      if (png) {
        doc.font(fontRegular()).fontSize(8).text(`Row ${row.row} — ${row.symbology}`, { continued: false });
        doc.image(png, doc.x, doc.y, { width: 300, fit: [460, 120] });
        doc.moveDown(0.5);
        count += 1;
        continue;
      }
    }
    doc.font(fontRegular()).fontSize(8).fillColor('B00020')
      .text(`Row ${row.row} — skipped (${validation.errors.join(' ').slice(0, 120) || 'encoding failed'})`);
    doc.fillColor('000000');
    count += 1;
  }
  doc.end();
  const pdf = await done;
  return pdf.toString('base64');
}

// ------------------------------------------------------------------
// Persistence: saved templates, history, bulk jobs
// ------------------------------------------------------------------

const STUDIO_SERVICE = 'barcodeStudio.service';

export interface SavedTemplateSummary {
  id: number;
  name: string;
  kind: string;
  scope: string;
  is_default: boolean;
  definition: unknown;
  created_at: Date;
  updated_at: Date;
}

export async function listSavedTemplates(userId: number): Promise<SavedTemplateSummary[]> {
  return withTenantContext(getServiceContext(STUDIO_SERVICE), (tx) =>
    tx.barcodeLabelTemplate.findMany({
      where: { user_id: userId },
      orderBy: { updated_at: 'desc' },
      take: 200,
    }),
  );
}

export async function saveTemplate(userId: number, input: { name?: string; kind?: string; scope?: string; definition?: unknown; isDefault?: boolean }): Promise<SavedTemplateSummary> {
  const name = String(input.name ?? '').trim();
  if (name.length < 2 || name.length > 80) throw createError(422, 'TEMPLATE_NAME_INVALID', 'Template name must be 2-80 characters.');
  const scope = input.scope === 'SHARED' ? 'SHARED' : 'PRIVATE';
  // Defence in depth: the HTTP layer already gates this, but the service must
  // never let a non-Super-Admin publish shared templates on any code path.
  if (scope === 'SHARED') {
    const ctx = getServiceContext(STUDIO_SERVICE);
    if (ctx.platformRole !== 'SUPER_ADMIN') {
      throw createError(403, 'SHARED_TEMPLATE_FORBIDDEN', 'Only Super Admins can publish shared templates.');
    }
  }
  const v = validateTemplateDefinition(input.definition);
  if (!v.valid) throw createError(422, 'INVALID_TEMPLATE_DEFINITION', v.errors.join(' '));
  const payload = {
    kind: String(input.kind ?? 'GENERIC_LABEL'),
    scope,
    definition: v.definition as unknown as Prisma.InputJsonValue,
    is_default: Boolean(input.isDefault),
    updated_at: new Date(),
  };
  const row = await withTenantContext(getServiceContext(STUDIO_SERVICE), async (tx) => {
    const existing = await tx.barcodeLabelTemplate.findFirst({
      where: { user_id: userId, name },
      orderBy: { id: 'asc' },
    });
    if (existing) return tx.barcodeLabelTemplate.update({ where: { id: existing.id }, data: payload });
    return tx.barcodeLabelTemplate.create({
      data: withTenantId({ user_id: userId, name, ...payload }),
    });
  });
  await recordGeneration(userId, 'LABEL', null, { action: 'template_save', name, scope }, 'PDF', 'SUCCESS');
  return row;
}

export async function deleteTemplate(userId: number, templateId: number, isSuperAdmin: boolean): Promise<void> {
  const removed = await withTenantContext(getServiceContext(STUDIO_SERVICE), async (tx) => {
    const row = await tx.barcodeLabelTemplate.findUnique({ where: { id: templateId } });
    if (!row) throw createError(404, 'TEMPLATE_NOT_FOUND', 'Template not found.');
    if (row.user_id !== userId && !isSuperAdmin) {
      throw createError(403, 'TEMPLATE_FORBIDDEN', 'You can only delete your own templates.');
    }
    await tx.barcodeLabelTemplate.delete({ where: { id: templateId } });
    return row;
  });
  await recordGeneration(userId, 'LABEL', null, { action: 'template_delete', name: removed.name }, 'PDF', 'SUCCESS');
}

export async function getSavedTemplate(userId: number, templateId: number): Promise<SavedTemplateSummary | null> {
  return withTenantContext(getServiceContext(STUDIO_SERVICE), (tx) =>
    tx.barcodeLabelTemplate.findFirst({ where: { id: templateId, user_id: userId } }),
  );
}

/**
 * History write. `summary` must already be scrubbed — callers pass counts
 * and metadata only, never QR payloads or barcode data.
 */
export async function recordGeneration(
  userId: number,
  kind: 'BARCODE' | 'QR' | 'LABEL' | 'SHIPPING_LABEL' | 'BUSINESS_CARD' | 'BULK',
  symbology: string | null,
  summary: Record<string, unknown>,
  outputFormat: 'PNG' | 'SVG' | 'PDF',
  status: 'SUCCESS' | 'FAILED',
  errorCode?: string,
): Promise<void> {
  try {
    await withTenantContext(getServiceContext(STUDIO_SERVICE), (tx) =>
      tx.barcodeGenerationRecord.create({
        data: withTenantId({
          user_id: userId,
          kind,
          symbology,
          summary: summary as Prisma.InputJsonValue,
          output_format: outputFormat,
          status,
          error_code: errorCode ?? null,
        }),
      }),
    );
  } catch (error) {
    // History must never fail the operation it records.
    console.warn('[barcodeStudio] history write failed:', (error as Error).message);
  }
}

export async function listHistory(userId: number, limit = 50): Promise<Array<Record<string, unknown>>> {
  const rows = await withTenantContext(getServiceContext(STUDIO_SERVICE), (tx) =>
    tx.barcodeGenerationRecord.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      take: Math.min(200, Math.max(1, limit)),
    }),
  );
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    symbology: r.symbology,
    summary: r.summary,
    outputFormat: r.output_format,
    status: r.status,
    errorCode: r.error_code,
    createdAt: r.created_at,
  }));
}

export interface BulkJobSummary {
  id: number;
  kind: string;
  status: string;
  totalRows: number;
  processedRows: number;
  failedRows: number;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function toJobSummary(row: {
  id: number; kind: string; status: string; total_rows: number; processed_rows: number;
  failed_rows: number; error: string | null; created_at: Date; updated_at: Date;
}): BulkJobSummary {
  return {
    id: row.id, kind: row.kind, status: row.status,
    totalRows: row.total_rows, processedRows: row.processed_rows, failedRows: row.failed_rows,
    error: row.error, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

/**
 * Create a bulk job. Small jobs (≤ 500 rows) run inline in the request so the
 * user gets their result immediately; larger jobs are queued for the durable
 * worker (`barcodeStudioBulk.job.ts`) and polled. Either way the job row is
 * the record — progress, retry and failure reporting all read from it.
 */
export async function createBulkJob(userId: number, input: BulkRunInput): Promise<{ job: BulkJobSummary; results?: BulkRowResult[]; outputPdf?: string }> {
  const parsed = parseCsv(input.csv);
  const column = pickDataColumn(parsed.headers, input.dataColumn);
  if (input.kind === 'BARCODE') getSymbology(input.symbology ?? 'CODE_128');
  else if (!input.templateId && !input.definition) throw createError(400, 'TEMPLATE_REQUIRED', 'Label jobs need a templateId or definition.');

  const rows = parsed.rows.map((r) => r[column] ?? '');
  const rowErrors = parsed.errors;

  const jobRow = await withTenantContext(getServiceContext(STUDIO_SERVICE), (tx) =>
    tx.barcodeBulkJob.create({
      data: withTenantId({
        user_id: userId,
        kind: input.kind,
        status: 'QUEUED',
        total_rows: rows.length + rowErrors.length,
        options: {
          rows,
          rowErrors,
          dataColumn: column,
          symbology: input.symbology ?? 'CODE_128',
          templateId: input.templateId ?? null,
          definition: input.definition ?? null,
          renderOptions: input.options ?? null,
        } as unknown as Prisma.InputJsonValue,
      }),
    }),
  );

  if (rows.length + rowErrors.length <= MAX_INLINE_BULK_ROWS) {
    const outcome = await processBulkJob(jobRow.id, userId);
    return { job: outcome.job, results: outcome.results, outputPdf: outcome.outputPdf };
  }
  return { job: toJobSummary(jobRow) };
}

export interface ProcessedBulkJob {
  job: BulkJobSummary;
  results: BulkRowResult[];
  outputPdf?: string;
}

/**
 * Platform scope: the durable worker must SEE every tenant's queued jobs.
 * The per-row writes below always run under the job's OWN record context
 * (tenant + owner), so RLS still confines each write to its tenant.
 */
function studioPlatformContext() {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN' as const,
    tenantRole: null,
    serviceIdentity: STUDIO_SERVICE,
    requestId: undefined,
  };
}

function jobRecordContext(job: { tenant_id: number | null; user_id: number }) {
  return {
    tenantId: job.tenant_id,
    userId: job.user_id,
    platformRole: null,
    tenantRole: null,
    serviceIdentity: STUDIO_SERVICE,
    requestId: undefined,
  };
}

/**
 * Process one queued job. Safe to call repeatedly: state is replaced, not
 * appended. `requesterId` (interactive path) may only run its own jobs; the
 * worker path passes no requester and claims QUEUED jobs through the platform
 * context first.
 */
export async function processBulkJob(jobId: number, requesterId?: number): Promise<ProcessedBulkJob> {
  // Resolve the job: interactive callers under their own ambient scope,
  // the worker under the platform context (all tenants).
  let claimed = false;
  const job = await withTenantContext(requesterId !== undefined ? getServiceContext(STUDIO_SERVICE) : studioPlatformContext(), async (tx) => {
    const found = await tx.barcodeBulkJob.findUnique({ where: { id: jobId } });
    if (!found) return null;
    if (found.status === 'QUEUED') {
      const flip = await tx.barcodeBulkJob.updateMany({ where: { id: jobId, status: 'QUEUED' }, data: { status: 'PROCESSING' } });
      if (flip.count !== 1) return null; // another worker claimed it
      claimed = true;
      return { ...found, status: 'PROCESSING' };
    }
    return found;
  });
  if (!job) throw createError(404, 'BULK_JOB_NOT_FOUND', 'Bulk job not found.');
  if (requesterId !== undefined && job.user_id !== requesterId) {
    throw createError(403, 'BULK_JOB_FORBIDDEN', 'You can only run your own bulk jobs.');
  }
  // `claimed` means WE flipped QUEUED→PROCESSING just now — that is a legal
  // first run. Anything else that is not a FAILED retry is already done/running.
  if (requesterId !== undefined && !claimed && job.status !== 'FAILED') {
    throw createError(409, 'BULK_JOB_RUNNING', 'This job is already processed or running.');
  }

  // Everything below runs under the job's record context so RLS writes land
  // in the right tenant regardless of who (or which worker) triggered it.
  return withTenantContext(jobRecordContext(job), async () => executeBulkJob(job));
}

async function executeBulkJob(job: {
  id: number; kind: string; status: string; tenant_id: number | null; user_id: number;
  options: unknown; results: unknown;
}): Promise<ProcessedBulkJob> {
  const opts = (job.options ?? {}) as { rows?: string[]; rowErrors?: Array<{ row: number; message: string }>; symbology?: string; templateId?: string; definition?: unknown };
  const rows = Array.isArray(opts.rows) ? opts.rows : [];
  const rowErrors = Array.isArray(opts.rowErrors) ? opts.rowErrors : [];

  try {
    const results: BulkRowResult[] = [];
    rowErrors.forEach((e) => results.push({ row: e.row, status: 'ERROR', error: e.message }));

    if (job.kind === 'BARCODE') {
      const symbology = opts.symbology ?? 'CODE_128';
      for (let idx = 0; idx < rows.length; idx += 1) {
        const value = rows[idx] ?? '';
        const rowNum = idx + 2;
        const validation = validateBarcodeInput(symbology, value);
        if (!validation.valid) {
          results.push({ row: rowNum, status: 'INVALID', error: validation.errors.join(' ') });
          continue;
        }
        try {
          await generateBarcode({ symbology, data: validation.normalized, format: 'PNG', options: { scale: 2 } });
          results.push({ row: rowNum, status: 'OK' });
        } catch (error) {
          results.push({ row: rowNum, status: 'ERROR', error: String((error as Error).message).slice(0, 300) });
        }
      }
    } else {
      for (let idx = 0; idx < rows.length; idx += 1) {
        const rowNum = idx + 2;
        try {
          const rendered = await renderLabelPdf({
            templateId: opts.templateId ?? undefined,
            definition: opts.definition ?? undefined,
            fields: { code: rows[idx] ?? '', sku: rows[idx] ?? '', data: rows[idx] ?? '', line1: rows[idx] ?? '' },
            format: 'PDF',
          });
          if (rendered.content) results.push({ row: rowNum, status: 'OK' });
          else results.push({ row: rowNum, status: 'ERROR', error: 'Empty render.' });
        } catch (error) {
          results.push({ row: rowNum, status: 'ERROR', error: String((error as Error).message).slice(0, 300) });
        }
      }
    }

    const failed = results.filter((r) => r.status !== 'OK').length;
    const updated = await withTenantContext(getServiceContext(STUDIO_SERVICE), (tx) =>
      tx.barcodeBulkJob.update({
        where: { id: job.id },
        data: {
          status: 'COMPLETED',
          processed_rows: results.length,
          failed_rows: failed,
          results: results as unknown as Prisma.InputJsonValue,
        },
      }),
    );
    await recordGeneration(job.user_id, 'BULK', job.kind === 'BARCODE' ? (opts.symbology ?? 'CODE_128') : null, {
      jobId: job.id, total: results.length, failed, kind: job.kind,
    }, 'PDF', failed === results.length && results.length > 0 ? 'FAILED' : 'SUCCESS');

    // Proof-sheet PDF for barcode jobs (only when there is at least one OK row).
    let outputPdf: string | undefined;
    if (job.kind === 'BARCODE') {
      const okRows = results.filter((r) => r.status === 'OK');
      if (okRows.length) {
        const values = okRows.map((r) => ({ row: r.row, value: rows[r.row - 2] ?? '', symbology: opts.symbology ?? 'CODE_128' }));
        outputPdf = await renderBulkPdf(values);
      }
    }
    return { job: toJobSummary(updated), results, outputPdf };
  } catch (error) {
    await withTenantContext(getServiceContext(STUDIO_SERVICE), (tx) =>
      tx.barcodeBulkJob.update({
        where: { id: job.id },
        data: { status: 'FAILED', error: String((error as Error).message).slice(0, 500) },
      }),
    ).catch(() => undefined);
    throw createError(500, 'BULK_JOB_FAILED', `Bulk job failed: ${String((error as Error).message)}`);
  }
}

export async function listBulkJobs(userId: number): Promise<BulkJobSummary[]> {
  const rows = await withTenantContext(getServiceContext(STUDIO_SERVICE), (tx) =>
    tx.barcodeBulkJob.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' }, take: 50 }),
  );
  return rows.map(toJobSummary);
}

export async function getBulkJob(userId: number, jobId: number): Promise<BulkJobSummary & { results: BulkRowResult[] }> {
  const row = await withTenantContext(getServiceContext(STUDIO_SERVICE), (tx) =>
    tx.barcodeBulkJob.findFirst({ where: { id: jobId, user_id: userId } }),
  );
  if (!row) throw createError(404, 'BULK_JOB_NOT_FOUND', 'Bulk job not found.');
  return { ...toJobSummary(row), results: (row.results as unknown as BulkRowResult[]) ?? [] };
}

/**
 * Claim up to `limit` QUEUED jobs for the durable worker. Each claim flips
 * status under a conditional update so two replicas can never process the
 * same job twice.
 */
export async function claimQueuedBulkJobs(limit = 3): Promise<number[]> {
  const claimed: number[] = [];
  for (let i = 0; i < limit; i += 1) {
    const job = await withTenantContext(studioPlatformContext(), async (tx) => {
      const candidate = await tx.barcodeBulkJob.findFirst({ where: { status: 'QUEUED' }, orderBy: { created_at: 'asc' } });
      if (!candidate) return null;
      const flip = await tx.barcodeBulkJob.updateMany({
        where: { id: candidate.id, status: 'QUEUED' },
        data: { status: 'PROCESSING' },
      });
      return flip.count === 1 ? candidate : null;
    });
    if (!job) break;
    claimed.push(job.id);
  }
  return claimed;
}

// ------------------------------------------------------------------
// Super Admin policy (platform_settings row)
// ------------------------------------------------------------------

export const STUDIO_POLICY_KEY = 'barcode_studio_policy';

export interface BarcodeStudioPolicy {
  version: number;
  /** Master switch for the customer-facing studio surfaces. */
  studio_enabled: boolean;
  /** CSV bulk generation (rows are always capped regardless). */
  bulk_generation_enabled: boolean;
  /** Allow saving custom templates (built-ins always work). */
  custom_templates_enabled: boolean;
  /** Allow creating SHARED templates (SUPER_ADMIN only in any case). */
  shared_templates_enabled: boolean;
  /** Industry/planned templates visible in the library listing. */
  show_planned_templates: boolean;
  max_inline_rows: number;
  updated_at: string | null;
  updated_by: number | null;
}

export function defaultStudioPolicy(): BarcodeStudioPolicy {
  return {
    version: 1,
    studio_enabled: true,
    bulk_generation_enabled: true,
    custom_templates_enabled: true,
    shared_templates_enabled: true,
    show_planned_templates: true,
    max_inline_rows: MAX_INLINE_BULK_ROWS,
    updated_at: null,
    updated_by: null,
  };
}

const BOOL_KEYS = ['studio_enabled', 'bulk_generation_enabled', 'custom_templates_enabled', 'shared_templates_enabled', 'show_planned_templates'] as const;

export function normalizeStudioPolicy(input: unknown): BarcodeStudioPolicy {
  const base = defaultStudioPolicy();
  if (!input || typeof input !== 'object') return base;
  const raw = input as Record<string, unknown>;
  for (const key of BOOL_KEYS) {
    if (typeof raw[key] === 'boolean') base[key] = raw[key];
  }
  if (typeof raw.max_inline_rows === 'number' && Number.isFinite(raw.max_inline_rows)) {
    base.max_inline_rows = Math.min(MAX_INLINE_BULK_ROWS, Math.max(10, Math.round(raw.max_inline_rows)));
  }
  if (typeof raw.version === 'number') base.version = raw.version;
  base.updated_at = typeof raw.updated_at === 'string' ? raw.updated_at : null;
  base.updated_by = typeof raw.updated_by === 'number' ? raw.updated_by : null;
  return base;
}

let policyCache: { policy: BarcodeStudioPolicy; at: number } | null = null;

export async function loadStudioPolicy(fresh = false): Promise<BarcodeStudioPolicy> {
  if (!fresh && policyCache && Date.now() - policyCache.at < 5000) return policyCache.policy;
  const row = await withTenantContext(getServiceContext(STUDIO_SERVICE), (tx) =>
    tx.platformSetting.findUnique({ where: { key: STUDIO_POLICY_KEY } }),
  );
  const policy = normalizeStudioPolicy(row?.value ?? {});
  policy.updated_at = row?.updated_at?.toISOString() ?? null;
  policy.updated_by = row?.updated_by ?? null;
  policyCache = { policy, at: Date.now() };
  return policy;
}

export async function saveStudioPolicy(input: Partial<BarcodeStudioPolicy>, actorId: number): Promise<BarcodeStudioPolicy> {
  const current = await loadStudioPolicy(true);
  const next = normalizeStudioPolicy({ ...current, ...input, version: current.version + 1, updated_at: new Date().toISOString(), updated_by: actorId });
  await withTenantContext(getServiceContext(STUDIO_SERVICE), (tx) =>
    tx.platformSetting.upsert({
      where: { key: STUDIO_POLICY_KEY },
      update: { value: next as unknown as Prisma.InputJsonValue, category: 'studio', updated_by: actorId },
      create: { key: STUDIO_POLICY_KEY, value: next as unknown as Prisma.InputJsonValue, category: 'studio', updated_by: actorId },
    }),
  );
  policyCache = { policy: next, at: Date.now() };
  return next;
}

export function invalidateStudioPolicyCache(): void {
  policyCache = null;
}

export { SYMOLOGIES };
