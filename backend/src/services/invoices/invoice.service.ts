// ============================================================
// Vendor Invoicing — create, issue, send, track and settle invoices
// for every approved vendor.
//
// Invoices are receivables paid through the SAME payment gateway /
// PaymentTransaction rail as orders. Payments are verified by the shared
// payment verifier (payments/paymentVerification.ts) before the invoice
// balance/status is updated. Paying an invoice records the vendor receivable
// in the existing settlement ledger but NEVER auto-releases vendor funds.
// ============================================================

import crypto from 'crypto';
import { PrismaClient, Prisma } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { authIdentityContext } from '../auth.service.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { notify } from '../notification.service.js';
import { gateways, initializePayment } from '../paymentGateway.service.js';
import { generateInvoicePdf, type InvoicePdfInput } from './invoicePdf.js';
import { computeInvoiceTotals, round2, type InvoiceLineInput } from './invoiceCalc.js';

export { computeInvoiceTotals } from './invoiceCalc.js';
export type { InvoiceLineInput } from './invoiceCalc.js';

const prisma = new PrismaClient(prismaClientOptions());

export type InvoiceStatus = 'DRAFT' | 'SENT' | 'VIEWED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED' | 'REFUNDED';

export interface CreateInvoiceInput {
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  customerAddress?: string | null;
  invoiceNumber?: string;
  issueDate?: string | Date;
  dueDate?: string | Date | null;
  currency?: string;
  paymentTerms?: string | null;
  notes?: string | null;
  items: InvoiceLineInput[];
  discountAmount?: number;
  taxAmount?: number;
  feeAmount?: number;
}

const CURRENCY_RE = /^[A-Z]{3}$/;
const MAX_INVOICE_ITEMS = 200;

function validateInvoiceInput(input: CreateInvoiceInput, currency: string): void {
  if (!input.customerName?.trim()) throw createError(400, 'INVALID_INVOICE', 'Customer name is required');
  if (!input.customerEmail?.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(input.customerEmail)) {
    throw createError(400, 'INVALID_INVOICE', 'A valid customer email is required');
  }
  if (!CURRENCY_RE.test(currency)) throw createError(400, 'INVALID_INVOICE', 'Currency must be a 3-letter ISO 4217 code');
  if (!Array.isArray(input.items) || input.items.length === 0) throw createError(400, 'INVALID_INVOICE', 'At least one invoice line is required');
  if (input.items.length > MAX_INVOICE_ITEMS) throw createError(400, 'INVALID_INVOICE', `At most ${MAX_INVOICE_ITEMS} line items are allowed`);
  for (const item of input.items) {
    if (!item.description?.trim()) throw createError(400, 'INVALID_INVOICE', 'Every line item needs a description');
    if (!Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0) throw createError(400, 'INVALID_INVOICE', 'Line quantity must be a positive number');
    if (!Number.isFinite(Number(item.unit_price)) || Number(item.unit_price) < 0) throw createError(400, 'INVALID_INVOICE', 'Line unit price must be a non-negative number');
    if (Number(item.discount_amount ?? 0) < 0) throw createError(400, 'INVALID_INVOICE', 'Line discount must be non-negative');
    if (Number(item.tax_rate ?? 0) < 0 || Number(item.tax_rate ?? 0) > 100) throw createError(400, 'INVALID_INVOICE', 'Line tax rate must be between 0 and 100');
  }
}

async function resolveVendorProfile(vendorId: number): Promise<{ id: number; user_id: number; tenant_id: number | null; business_name: string; is_verified: boolean }> {
  const profile = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.vendorProfile.findUnique({ where: { user_id: vendorId } }),
  );
  if (!profile) throw createError(403, 'NOT_A_VENDOR', 'Only registered vendors can create invoices');
  return {
    id: profile.id,
    user_id: profile.user_id,
    tenant_id: profile.tenant_id,
    business_name: profile.business_name,
    is_verified: profile.is_verified,
  };
}

function newInvoiceNumber(vendorId: number): string {
  const year = new Date().getFullYear();
  const seq = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INV-${vendorId}-${year}-${seq}`;
}

function newAccessToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function loadInvoiceWithItems(invoiceId: number) {
  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) =>
    dbtx.invoice.findUnique({
      where: { id: invoiceId },
      include: { items: { orderBy: { sort_order: 'asc' } }, payments: { orderBy: { created_at: 'desc' } } },
    }),
  );
}

// ============================================================
// Vendor operations
// ============================================================

export async function createInvoice(vendorId: number, input: CreateInvoiceInput) {
  const profile = await resolveVendorProfile(vendorId);
  const currency = String(input.currency ?? 'NGN').toUpperCase();
  validateInvoiceInput(input, currency);

  const totals = computeInvoiceTotals(input.items, {
    discountAmount: input.discountAmount,
    taxAmount: input.taxAmount,
    feeAmount: input.feeAmount,
  });
  if (totals.totalAmount <= 0) throw createError(400, 'INVALID_INVOICE', 'Invoice total must be greater than zero');

  const invoiceNumber = input.invoiceNumber?.trim() || newInvoiceNumber(vendorId);
  const issueDate = input.issueDate ? new Date(input.issueDate) : new Date();
  const dueDate = input.dueDate ? new Date(input.dueDate) : null;

  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const existing = await dbtx.invoice.findUnique({ where: { vendor_id_invoice_number: { vendor_id: vendorId, invoice_number: invoiceNumber } } });
    if (existing) throw createError(409, 'INVOICE_NUMBER_TAKEN', `Invoice number ${invoiceNumber} is already used`);

    const invoice = await dbtx.invoice.create({
      data: withTenantId({
        vendor_id: vendorId,
        tenant_id: profile.tenant_id ?? null,
        customer_id: null, // resolved below (best-effort)
        customer_name: input.customerName.trim(),
        customer_email: input.customerEmail.trim(),
        customer_phone: input.customerPhone ?? null,
        customer_address: input.customerAddress ?? null,
        invoice_number: invoiceNumber,
        issue_date: issueDate,
        due_date: dueDate,
        currency,
        subtotal: totals.subtotal,
        discount_amount: totals.discountAmount,
        tax_amount: totals.taxAmount,
        fee_amount: totals.feeAmount,
        total_amount: totals.totalAmount,
        amount_paid: 0,
        balance_amount: totals.totalAmount,
        status: 'DRAFT',
        payment_terms: input.paymentTerms ?? null,
        notes: input.notes ?? null,
        vendor_business_name: profile.business_name,
        vendor_contact: profile.business_name,
        vendor_address: null,
        access_token: null,
        metadata: { source: 'vendor_invoice' },
      }),
    });

    // Best-effort customer resolution (a matching registered user by email).
    const customer = await dbtx.user.findFirst({ where: { email: input.customerEmail.trim() }, select: { id: true, tenant_id: true } });
    if (customer) {
      await dbtx.invoice.update({ where: { id: invoice.id }, data: { customer_id: customer.id, tenant_id: customer.tenant_id ?? profile.tenant_id ?? null } });
    }

    await dbtx.invoiceItem.createMany({
      data: totals.items.map((item, index) => ({
        tenant_id: profile.tenant_id ?? null,
        invoice_id: invoice.id,
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
        discount_amount: item.discount_amount,
        tax_rate: item.tax_rate,
        amount: item.amount,
        sort_order: index,
      })),
    });

    await recordAdminAudit(vendorId, 'invoice_created', 'invoice', invoice.id, { invoice_number: invoiceNumber, total: totals.totalAmount, currency });

    return loadInvoiceWithItems(invoice.id);
  });
}

export async function updateInvoice(vendorId: number, invoiceId: number, input: CreateInvoiceInput) {
  const profile = await resolveVendorProfile(vendorId);
  const currency = String(input.currency ?? 'NGN').toUpperCase();
  validateInvoiceInput(input, currency);

  const totals = computeInvoiceTotals(input.items, {
    discountAmount: input.discountAmount,
    taxAmount: input.taxAmount,
    feeAmount: input.feeAmount,
  });
  if (totals.totalAmount <= 0) throw createError(400, 'INVALID_INVOICE', 'Invoice total must be greater than zero');

  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const invoice = await dbtx.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    if (invoice.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Invoice belongs to another vendor');
    if (invoice.status !== 'DRAFT') throw createError(409, 'INVOICE_NOT_EDITABLE', 'Only draft invoices can be edited; issue a credit note for corrections');

    const invoiceNumber = input.invoiceNumber?.trim() || invoice.invoice_number;
    const issueDate = input.issueDate ? new Date(input.issueDate) : invoice.issue_date;
    const dueDate = input.dueDate ? new Date(input.dueDate) : invoice.due_date;

    await dbtx.$transaction(async (tx) => {
      await tx.invoice.update({
        where: { id: invoiceId },
        data: withTenantId({
          customer_name: input.customerName.trim(),
          customer_email: input.customerEmail.trim(),
          customer_phone: input.customerPhone ?? null,
          customer_address: input.customerAddress ?? null,
          invoice_number: invoiceNumber,
          issue_date: issueDate,
          due_date: dueDate,
          currency,
          subtotal: totals.subtotal,
          discount_amount: totals.discountAmount,
          tax_amount: totals.taxAmount,
          fee_amount: totals.feeAmount,
          total_amount: totals.totalAmount,
          balance_amount: round2(totals.totalAmount - Number(invoice.amount_paid)),
          payment_terms: input.paymentTerms ?? null,
          notes: input.notes ?? null,
        }),
      });
      await tx.invoiceItem.deleteMany({ where: { invoice_id: invoiceId } });
      await tx.invoiceItem.createMany({
        data: totals.items.map((item, index) => ({
          tenant_id: invoice.tenant_id ?? null,
          invoice_id: invoiceId,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          discount_amount: item.discount_amount,
          tax_rate: item.tax_rate,
          amount: item.amount,
          sort_order: index,
        })),
      });
    });

    await recordAdminAudit(vendorId, 'invoice_updated', 'invoice', invoiceId, { invoice_number: invoiceNumber });
    return loadInvoiceWithItems(invoiceId);
  });
}

export async function issueInvoice(vendorId: number, invoiceId: number) {
  const profile = await resolveVendorProfile(vendorId);
  if (!profile.is_verified) throw createError(403, 'VENDOR_NOT_APPROVED', 'Only approved vendors can issue invoices');

  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const invoice = await dbtx.invoice.findUnique({ where: { id: invoiceId }, include: { items: true } });
    if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    if (invoice.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Invoice belongs to another vendor');
    if (invoice.status !== 'DRAFT') throw createError(409, 'INVOICE_NOT_ISSUABLE', `Invoice is ${invoice.status} and cannot be issued`);

    const token = newAccessToken();
    const updated = await dbtx.invoice.update({
      where: { id: invoiceId },
      data: {
        status: 'SENT',
        access_token: hashToken(token),
        sent_at: new Date(),
      },
    });

    await recordAdminAudit(vendorId, 'invoice_issued', 'invoice', invoiceId, { invoice_number: updated.invoice_number });

    // Notify the customer (in-app + email where configured).
    await notify(invoice.customer_id ?? 0, {
      type: 'INVOICE',
      title: 'You have a new invoice',
      body: `${updated.vendor_business_name} issued invoice ${updated.invoice_number} for ${updated.currency} ${Number(updated.total_amount).toFixed(2)}.`,
      data: { invoiceId: updated.id, invoiceNumber: updated.invoice_number },
    }).catch(() => undefined);

    return { invoice: await loadInvoiceWithItems(invoiceId), accessToken: token };
  });
}

export async function sendInvoice(vendorId: number, invoiceId: number) {
  return issueInvoice(vendorId, invoiceId);
}

export async function cancelInvoice(vendorId: number, invoiceId: number) {
  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const invoice = await dbtx.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    if (invoice.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Invoice belongs to another vendor');
    if (invoice.status === 'PAID' || invoice.status === 'PARTIALLY_PAID') throw createError(409, 'INVOICE_NOT_CANCELLABLE', 'A paid invoice cannot be cancelled; issue a credit note');

    const updated = await dbtx.invoice.update({ where: { id: invoiceId }, data: { status: 'CANCELLED' } });
    await recordAdminAudit(vendorId, 'invoice_cancelled', 'invoice', invoiceId, { invoice_number: updated.invoice_number });
    return loadInvoiceWithItems(invoiceId);
  });
}

export async function getInvoiceForVendor(vendorId: number, invoiceId: number) {
  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const invoice = await dbtx.invoice.findUnique({ where: { id: invoiceId }, include: { items: { orderBy: { sort_order: 'asc' } }, payments: true } });
    if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    if (invoice.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Invoice belongs to another vendor');
    return invoice;
  });
}

export async function listVendorInvoices(vendorId: number, query: { page?: number; limit?: number; status?: string } = {}) {
  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20)));
    const where = { vendor_id: vendorId, ...(query.status ? { status: query.status as InvoiceStatus } : {}) };
    const [items, total] = await Promise.all([
      dbtx.invoice.findMany({ where, orderBy: { created_at: 'desc' }, skip: (page - 1) * limit, take: limit, include: { items: { orderBy: { sort_order: 'asc' } } } }),
      dbtx.invoice.count({ where }),
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  });
}

// ============================================================
// Customer operations
// ============================================================

export async function getCustomerInvoices(customerId: number, query: { page?: number; limit?: number; status?: string } = {}) {
  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20)));
    const where = { customer_id: customerId, ...(query.status ? { status: query.status as InvoiceStatus } : {}) };
    const [items, total] = await Promise.all([
      dbtx.invoice.findMany({ where, orderBy: { created_at: 'desc' }, skip: (page - 1) * limit, take: limit, include: { items: { orderBy: { sort_order: 'asc' } } } }),
      dbtx.invoice.count({ where }),
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  });
}

export async function getInvoiceForCustomer(customerId: number, invoiceId: number) {
  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const invoice = await dbtx.invoice.findUnique({ where: { id: invoiceId }, include: { items: { orderBy: { sort_order: 'asc' } }, payments: true } });
    if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    // A customer may only see invoices addressed to them.
    if (invoice.customer_id !== customerId) throw createError(403, 'FORBIDDEN', 'Invoice is not addressed to you');
    return invoice;
  });
}

// ============================================================
// Secure public link (token)
// ============================================================

export async function getInvoiceByToken(token: string) {
  const hashed = hashToken(token);
  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const invoice = await dbtx.invoice.findUnique({ where: { access_token: hashed }, include: { items: { orderBy: { sort_order: 'asc' } }, payments: true } });
    if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice link is invalid or has expired');
    return invoice;
  });
}

export async function markInvoiceViewed(token: string) {
  const hashed = hashToken(token);
  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const invoice = await dbtx.invoice.findUnique({ where: { access_token: hashed } });
    if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice link is invalid or has expired');
    if (invoice.status === 'SENT') {
      await dbtx.invoice.update({ where: { id: invoice.id }, data: { status: 'VIEWED', viewed_at: new Date() } });
    }
    return invoice;
  });
}

// ============================================================
// PDF
// ============================================================

function toPdfInput(invoice: Awaited<ReturnType<typeof loadInvoiceWithItems>>): InvoicePdfInput {
  if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
  return {
    invoiceNumber: invoice.invoice_number,
    status: invoice.status,
    currency: invoice.currency,
    issueDate: invoice.issue_date,
    dueDate: invoice.due_date,
    paymentTerms: invoice.payment_terms,
    vendorBusinessName: invoice.vendor_business_name,
    vendorContact: invoice.vendor_contact,
    vendorAddress: invoice.vendor_address,
    customerName: invoice.customer_name,
    customerEmail: invoice.customer_email,
    customerPhone: invoice.customer_phone,
    customerAddress: invoice.customer_address,
    subtotal: Number(invoice.subtotal),
    discountAmount: Number(invoice.discount_amount),
    taxAmount: Number(invoice.tax_amount),
    feeAmount: Number(invoice.fee_amount),
    totalAmount: Number(invoice.total_amount),
    amountPaid: Number(invoice.amount_paid),
    balanceAmount: Number(invoice.balance_amount),
    notes: invoice.notes,
    items: invoice.items.map((item) => ({
      description: item.description,
      quantity: Number(item.quantity),
      unit_price: Number(item.unit_price),
      discount_amount: Number(item.discount_amount),
      tax_rate: Number(item.tax_rate),
      amount: Number(item.amount),
    })),
    payments: invoice.payments.map((payment) => ({
      gateway: payment.gateway,
      amount: Number(payment.amount),
      currency: payment.currency,
      reference: payment.gateway_reference,
      paid_at: payment.created_at,
    })),
  };
}

export async function generateInvoicePdfBuffer(vendorId: number, invoiceId: number): Promise<Buffer> {
  const invoice = await getInvoiceForVendor(vendorId, invoiceId);
  const buffer = await generateInvoicePdf(toPdfInput(invoice));
  await withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    await dbtx.invoice.update({ where: { id: invoiceId }, data: { pdf_generated_at: new Date() } });
  });
  return buffer;
}

export async function generateInvoicePdfByToken(token: string): Promise<Buffer> {
  const invoice = await getInvoiceByToken(token);
  return generateInvoicePdf(toPdfInput(invoice));
}

// ============================================================
// Payment
// ============================================================

export async function initiateInvoicePayment(
  customerId: number,
  invoiceId: number,
  gateway: keyof typeof gateways,
) {
  const invoice = await withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const record = await dbtx.invoice.findUnique({ where: { id: invoiceId } });
    if (!record) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    // The payer must be the addressed customer (or the invoice has no linked customer).
    if (record.customer_id !== null && record.customer_id !== customerId) throw createError(403, 'FORBIDDEN', 'Invoice is not addressed to you');
    if (record.status === 'PAID') throw createError(409, 'INVOICE_ALREADY_PAID', 'Invoice is already fully paid');
    if (record.status === 'CANCELLED') throw createError(409, 'INVOICE_CANCELLED', 'Invoice has been cancelled');
    if (Number(record.balance_amount) <= 0) throw createError(409, 'INVOICE_NO_BALANCE', 'Invoice has no outstanding balance');
    if (!gateways[gateway].isConfigured()) throw createError(503, 'GATEWAY_NOT_CONFIGURED', `${gateway} is not configured`);
    return record;
  });

  const reference = `INVPAY-${invoice.id}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const result = await initializePayment({
    userId: customerId,
    gateway,
    amount: Number(invoice.balance_amount),
    currency: invoice.currency,
    email: invoice.customer_email,
    invoiceId: invoice.id,
    reference,
    metadata: { invoice_id: invoice.id, invoice_number: invoice.invoice_number },
  });

  return { ...result, invoiceId: invoice.id, invoiceNumber: invoice.invoice_number, reference };
}

/**
 * Apply a verified payment to an invoice. Called from the settlement chain
 * (settleSuccessfulPayment) only after the shared payment verifier has
 * confirmed identity + amount + currency against the invoice.
 *
 * Records the vendor receivable in the existing settlement ledger and updates
 * the invoice balance/status. It does NOT auto-release vendor funds.
 */
export async function applyInvoicePayment(input: {
  invoiceId: number;
  paymentTransactionId: number;
  amount: number;
  currency: string;
  gateway: string;
  reference: string;
  paidAt: Date;
}): Promise<void> {
  const { invoiceId, paymentTransactionId, amount, currency, gateway, reference, paidAt } = input;

  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const invoice = await dbtx.invoice.findUnique({ where: { id: invoiceId }, include: { items: true } });
    if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');

    // Cap the applied amount at the outstanding balance so an overpayment can
    // never over-reduce the invoice or mark it paid beyond its total.
    const appliedAmount = round2(Math.min(amount, Math.max(0, Number(invoice.balance_amount))));
    const paid = round2(Number(invoice.amount_paid) + appliedAmount);
    const total = Number(invoice.total_amount);
    const balance = round2(total - paid);
    const status: InvoiceStatus = balance <= 0 ? 'PAID' : 'PARTIALLY_PAID';

    await dbtx.invoice.update({
      where: { id: invoiceId },
      data: {
        amount_paid: paid,
        balance_amount: balance,
        status,
        paid_at: balance <= 0 ? paidAt : invoice.paid_at,
      },
    });

    // Record the vendor receivable in the existing settlement ledger. The
    // settlement_key unique guard makes this exactly-once.
    const settlementRef = `INV-${invoice.invoice_number}-${reference}`;
    await dbtx.vendorSettlement.upsert({
      where: { settlement_key: `invoice:${invoiceId}` },
      create: {
        settlement_ref: settlementRef,
        settlement_key: `invoice:${invoiceId}`,
        vendor_id: invoice.vendor_id,
        tenant_id: invoice.tenant_id ?? null,
        order_id: null,
        intent_id: null,
        vendor_category: 'GENERAL',
        gross_amount: appliedAmount,
        wmpc_fee: 0,
        processing_fee: 0,
        net_amount: appliedAmount,
        currency,
        settlement_currency: currency,
        status: 'PENDING',
        trigger_type: 'PAYMENT_CONFIRMED',
        triggered_at: paidAt,
        evidence: { invoice_id: invoiceId, payment_transaction_id: paymentTransactionId, gateway, reference } as Prisma.InputJsonValue,
      },
      update: {
        gross_amount: appliedAmount,
        net_amount: appliedAmount,
        currency,
        triggered_at: paidAt,
        evidence: { invoice_id: invoiceId, payment_transaction_id: paymentTransactionId, gateway, reference } as Prisma.InputJsonValue,
      },
    });

    await dbtx.financialDomainEvent.create({
      data: withTenantId({
        event_key: `invoice:${invoiceId}:payment:${paymentTransactionId}`,
        event_type: 'payment_intent.succeeded',
        aggregate_type: 'invoice',
        aggregate_id: invoiceId,
        payload: {
          invoice_id: invoiceId,
          invoice_number: invoice.invoice_number,
          vendor_id: invoice.vendor_id,
          vendor_category: 'GENERAL',
          amount: appliedAmount,
          currency,
          gateway,
          reference,
          tenant_id: invoice.tenant_id ?? null,
        } as Prisma.InputJsonValue,
        emitted_by: 'PAYMENT_ENGINE',
        status: 'RECEIVED',
      }),
    }).catch(() => undefined);

    await recordAdminAudit(invoice.vendor_id, 'invoice_payment_received', 'invoice', invoiceId, {
      amount: appliedAmount,
      currency,
      gateway,
      reference,
      payment_transaction_id: paymentTransactionId,
      balance,
    });

    // Notify both parties.
    await notify(invoice.vendor_id, {
      type: 'INVOICE',
      title: status === 'PAID' ? 'Invoice paid' : 'Invoice partially paid',
      body: `Invoice ${invoice.invoice_number} received ${currency} ${appliedAmount.toFixed(2)}.`,
      data: { invoiceId, invoiceNumber: invoice.invoice_number, status },
    }).catch(() => undefined);
    if (invoice.customer_id) {
      await notify(invoice.customer_id, {
        type: 'INVOICE',
        title: status === 'PAID' ? 'Payment receipt' : 'Payment received',
        body: `Your payment of ${currency} ${appliedAmount.toFixed(2)} for invoice ${invoice.invoice_number} was confirmed.`,
        data: { invoiceId, invoiceNumber: invoice.invoice_number, status },
      }).catch(() => undefined);
    }
  });
}

export async function getInvoiceReceipt(vendorId: number, invoiceId: number) {
  const invoice = await getInvoiceForVendor(vendorId, invoiceId);
  return {
    invoiceNumber: invoice.invoice_number,
    status: invoice.status,
    currency: invoice.currency,
    totalAmount: Number(invoice.total_amount),
    amountPaid: Number(invoice.amount_paid),
    balanceAmount: Number(invoice.balance_amount),
    paidAt: invoice.paid_at,
    payments: invoice.payments.map((payment) => ({
      gateway: payment.gateway,
      amount: Number(payment.amount),
      currency: payment.currency,
      reference: payment.gateway_reference,
      paidAt: payment.created_at,
      status: payment.status,
    })),
  };
}
