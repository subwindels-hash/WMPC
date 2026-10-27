import { describe, expect, it } from 'vitest';
import { computeInvoiceTotals, type InvoiceLineInput } from '../src/services/invoices/invoiceCalc.js';
import { generateInvoicePdf, type InvoicePdfInput } from '../src/services/invoices/invoicePdf.js';

describe('computeInvoiceTotals', () => {
  it('computes line amounts, subtotal, tax, fee and total', () => {
    const items: InvoiceLineInput[] = [
      { description: 'Consultation', quantity: 2, unit_price: 50, tax_rate: 10 },
      { description: 'Report', quantity: 1, unit_price: 80, tax_rate: 0, discount_amount: 10 },
    ];
    const totals = computeInvoiceTotals(items, { feeAmount: 5 });
    // Line 1: 2*50 = 100, tax 10% = 10
    // Line 2: 1*80 - 10 = 70, tax 0
    // subtotal = 170, tax = 10, fee = 5, total = 185
    expect(totals.subtotal).toBe(170);
    expect(totals.discountAmount).toBe(10);
    expect(totals.taxAmount).toBe(10);
    expect(totals.feeAmount).toBe(5);
    expect(totals.totalAmount).toBe(185);
    expect(totals.items).toHaveLength(2);
    expect(totals.items[0].amount).toBe(100);
    expect(totals.items[1].amount).toBe(70);
  });

  it('rounds to 2 decimals without float noise', () => {
    const items: InvoiceLineInput[] = [
      { description: 'Item', quantity: 3, unit_price: 0.1, tax_rate: 7.5 },
    ];
    const totals = computeInvoiceTotals(items);
    expect(totals.subtotal).toBe(0.3);
    expect(totals.taxAmount).toBe(0.02);
    expect(totals.totalAmount).toBe(0.32);
  });

  it('honours invoice-level overrides for tax and discount', () => {
    const items: InvoiceLineInput[] = [{ description: 'A', quantity: 1, unit_price: 100, tax_rate: 10 }];
    const totals = computeInvoiceTotals(items, { taxAmount: 0, discountAmount: 20 });
    expect(totals.subtotal).toBe(100);
    expect(totals.taxAmount).toBe(0);
    expect(totals.discountAmount).toBe(20);
    expect(totals.totalAmount).toBe(100);
  });

  it('treats zero discount and zero tax as valid', () => {
    const items: InvoiceLineInput[] = [{ description: 'Free', quantity: 1, unit_price: 0 }];
    const totals = computeInvoiceTotals(items);
    expect(totals.totalAmount).toBe(0);
  });
});

describe('generateInvoicePdf', () => {
  function sampleInput(overrides: Partial<InvoicePdfInput> = {}): InvoicePdfInput {
    return {
      invoiceNumber: 'INV-1-2026-ABC',
      status: 'SENT',
      currency: 'NGN',
      issueDate: new Date('2026-10-01T00:00:00Z'),
      dueDate: new Date('2026-10-31T00:00:00Z'),
      paymentTerms: 'Net 30',
      vendorBusinessName: 'Acme Clinic',
      vendorContact: 'Acme Clinic',
      vendorAddress: null,
      customerName: 'Jane Doe',
      customerEmail: 'jane@example.com',
      customerPhone: '08000000000',
      customerAddress: null,
      subtotal: 170,
      discountAmount: 10,
      taxAmount: 17,
      feeAmount: 5,
      totalAmount: 182,
      amountPaid: 0,
      balanceAmount: 182,
      notes: null,
      items: [
        { description: 'Consultation', quantity: 2, unit_price: 50, discount_amount: 0, tax_rate: 10, amount: 100 },
        { description: 'Report', quantity: 1, unit_price: 80, discount_amount: 10, tax_rate: 0, amount: 70 },
      ],
      payments: [],
      ...overrides,
    };
  }

  it('produces a non-empty PDF buffer with a PDF header', async () => {
    const buffer = await generateInvoicePdf(sampleInput());
    expect(buffer).toBeInstanceOf(Buffer);
    expect(buffer.length).toBeGreaterThan(500);
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('renders a paid invoice with payment history and zero balance', async () => {
    const buffer = await generateInvoicePdf(
      sampleInput({
        status: 'PAID',
        amountPaid: 182,
        balanceAmount: 0,
        paidAt: new Date('2026-10-10T00:00:00Z'),
        payments: [
          { gateway: 'PAYSTACK', amount: 182, currency: 'NGN', reference: 'INVPAY-1-XXXX', paid_at: new Date('2026-10-10T00:00:00Z') },
        ],
      }),
    );
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('supports USD currency symbol', async () => {
    const buffer = await generateInvoicePdf(sampleInput({ currency: 'USD', totalAmount: 100 }));
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
