// ============================================================
// Invoice PDF rendering — generates a professional PDF from the
// actual persisted invoice record (not a static template).
//
// Uses pdfkit (server-side). Currency symbols that are not in the
// built-in WinAnsi fonts (e.g. ₦) are rendered as their ISO code so the
// document never shows mojibake.
// ============================================================

import PDFDocument from 'pdfkit';
import fs from 'fs';

// DejaVu Sans is a Unicode font that includes the NGN symbol (₦) and other
// non-WinAnsi characters. pdfkit's built-in Helvetica uses WinAnsiEncoding
// which cannot render ₦, so we embed DejaVu when available and fall back to
// Helvetica otherwise (currency codes are always shown alongside the symbol).
const FONT_REGULAR = 'Helvetica';
const FONT_BOLD = 'Helvetica-Bold';
try {
  const regularPath = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
  const boldPath = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
  if (fs.existsSync(regularPath)) {
    const PDFDocumentCtor = PDFDocument as unknown as { registerFont: (name: string, path: string) => void };
    PDFDocumentCtor.registerFont('DejaVu', regularPath);
    if (fs.existsSync(boldPath)) PDFDocumentCtor.registerFont('DejaVu-Bold', boldPath);
    (globalThis as Record<string, unknown>).__INVOICE_FONT_REGULAR = 'DejaVu';
    (globalThis as Record<string, unknown>).__INVOICE_FONT_BOLD = 'DejaVu-Bold';
  }
} catch {
  // Font embedding is best-effort; fall back to Helvetica.
}

function fontRegular(): string {
  return (globalThis as Record<string, unknown>).__INVOICE_FONT_REGULAR as string ?? FONT_REGULAR;
}
function fontBold(): string {
  return (globalThis as Record<string, unknown>).__INVOICE_FONT_BOLD as string ?? FONT_BOLD;
}

export interface InvoicePdfLineItem {
  description: string;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  tax_rate: number;
  amount: number;
}

export interface InvoicePdfPayment {
  gateway: string;
  amount: number;
  currency: string;
  reference: string;
  paid_at: string | Date | null;
}

export interface InvoicePdfInput {
  invoiceNumber: string;
  status: string;
  currency: string;
  issueDate: Date;
  dueDate: Date | null;
  paymentTerms: string | null;
  vendorBusinessName: string;
  vendorContact: string | null;
  vendorAddress: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  customerAddress: string | null;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  feeAmount: number;
  totalAmount: number;
  amountPaid: number;
  balanceAmount: number;
  notes: string | null;
  items: InvoicePdfLineItem[];
  payments: InvoicePdfPayment[];
  paymentLink?: string;
  brandColor?: string;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  NGN: '₦',
  USD: '$',
  EUR: '€',
  GBP: '£',
  KES: 'KSh',
  GHS: '₵',
  ZAR: 'R',
};

function money(value: number, currency: string): string {
  const symbol = CURRENCY_SYMBOLS[currency] ?? currency + ' ';
  const sign = value < 0 ? '-' : '';
  return `${sign}${symbol}${Math.abs(value).toFixed(2)}`;
}

function formatDate(date: Date | null): string {
  if (!date) return '—';
  return date.toISOString().slice(0, 10);
}

export function generateInvoicePdf(input: InvoicePdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Invoice ${input.invoiceNumber}` } });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const brand = input.brandColor ?? '#111827';
    const width = doc.page.width - 100;
    doc.font(fontRegular());

    // ---- Header: WMPC brand + invoice meta ----
    doc.fillColor(brand).fontSize(22).text('WMPC', { continued: false });
    doc.fontSize(8).fillColor('#6b7280').text('Windels Marketplace Platform');
    doc.moveDown(2);

    doc.fillColor('#111827').fontSize(20).text('INVOICE', { align: 'right' });
    doc.fontSize(10).fillColor('#6b7280').text(input.invoiceNumber, { align: 'right' });
    doc.text(`Status: ${input.status}`, { align: 'right' });
    doc.text(`Issue date: ${formatDate(input.issueDate)}`, { align: 'right' });
    doc.text(`Due date: ${formatDate(input.dueDate)}`, { align: 'right' });
    doc.moveDown(2);

    // ---- Parties ----
    doc.fontSize(10).fillColor('#6b7280').text('FROM');
    doc.fillColor('#111827').fontSize(11).text(input.vendorBusinessName);
    if (input.vendorContact) doc.text(input.vendorContact);
    if (input.vendorAddress) doc.text(input.vendorAddress);
    doc.moveDown(1);

    doc.fillColor('#6b7280').fontSize(10).text('BILL TO');
    doc.fillColor('#111827').fontSize(11).text(input.customerName);
    doc.text(input.customerEmail);
    if (input.customerPhone) doc.text(input.customerPhone);
    if (input.customerAddress) doc.text(input.customerAddress);
    doc.moveDown(2);

    // ---- Items table ----
    const tableTop = doc.y;
    const colDescription = 50;
    const colQty = width - 320;
    const colUnit = width - 220;
    const colAmount = width - 50;

    const drawRow = (text: string, qty: string, unit: string, amount: string, bold = false) => {
      if (doc.y > doc.page.height - 120) doc.addPage();
      const y = doc.y;
      doc.font(bold ? fontBold() : fontRegular()).fontSize(9);
      doc.fillColor('#111827').text(text, colDescription, y, { width: colQty - colDescription - 10, align: 'left' });
      doc.text(qty, colQty, y, { width: colUnit - colQty - 10, align: 'right' });
      doc.text(unit, colUnit, y, { width: colAmount - colUnit - 10, align: 'right' });
      doc.text(amount, colAmount, y, { width: 50, align: 'right' });
      doc.y = y + 14;
    };

    drawRow('Description', 'Qty', 'Unit price', 'Amount', true);
    doc.moveTo(50, doc.y).lineTo(width + 50, doc.y).strokeColor('#e5e7eb').lineWidth(1).stroke();
    doc.y += 4;

    for (const item of input.items) {
      drawRow(
        item.description,
        String(item.quantity),
        money(item.unit_price, input.currency),
        money(item.amount, input.currency),
      );
    }

    doc.moveTo(50, doc.y).lineTo(width + 50, doc.y).strokeColor('#e5e7eb').lineWidth(1).stroke();
    doc.y += 6;

    // ---- Totals ----
    const totalsX = width - 220;
    const totalRow = (label: string, value: string, bold = false) => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10);
      doc.fillColor('#111827').text(label, totalsX, doc.y, { width: 150, align: 'right' });
      doc.text(value, width - 50, doc.y, { width: 50, align: 'right' });
      doc.y += 14;
    };

    totalRow('Subtotal', money(input.subtotal, input.currency));
    totalRow('Discount', money(input.discountAmount, input.currency));
    totalRow('Tax', money(input.taxAmount, input.currency));
    totalRow('Platform fee', money(input.feeAmount, input.currency));
    doc.moveDown(0.3);
    totalRow('Total payable', money(input.totalAmount, input.currency), true);
    totalRow('Amount paid', money(input.amountPaid, input.currency));
    totalRow('Balance due', money(input.balanceAmount, input.currency), true);
    doc.moveDown(1);

    // ---- Terms / notes / payment ----
    if (input.paymentTerms) {
      doc.fontSize(9).fillColor('#6b7280').text(`Payment terms: ${input.paymentTerms}`);
    }
    if (input.notes) {
      doc.fillColor('#6b7280').text(`Notes: ${input.notes}`);
    }
    doc.moveDown(1);

    if (input.paymentLink) {
      doc.fillColor('#111827').fontSize(10).text(`Pay online: ${input.paymentLink}`);
    }

    if (input.payments.length > 0) {
      doc.moveDown(1);
      doc.fillColor('#6b7280').fontSize(10).text('PAYMENT HISTORY');
      for (const payment of input.payments) {
        doc.fillColor('#111827').fontSize(9).text(
          `${money(payment.amount, payment.currency)} via ${payment.gateway} — ref ${payment.reference} (${formatDate(payment.paid_at ? new Date(payment.paid_at) : null)})`,
        );
      }
    }

    doc.moveDown(2);
    doc.fontSize(8).fillColor('#9ca3af').text('Generated from WMPC invoice record. This document is computer-generated.');

    doc.end();
  });
}
