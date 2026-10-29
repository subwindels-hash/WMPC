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
import { env } from '../../config/env.js';
import { sendEmail } from '../../utils/email.js';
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

async function resolveVendorProfile(vendorId: number): Promise<{ id: number; user_id: number; tenant_id: number | null; business_name: string; is_verified: boolean; contact: string | null }> {
  return withTenantContext(authIdentityContext(), async (dbtx) => {
    const profile = await dbtx.vendorProfile.findUnique({ where: { user_id: vendorId } });
    if (!profile) throw createError(403, 'NOT_A_VENDOR', 'Only registered vendors can create invoices');
    // The invoice's "from" contact is the vendor's real account contact — the
    // profile itself stores no phone/address. Copying the business name into
    // vendor_contact (as this used to) printed the business name twice and
    // left customers with no way to reply.
    const user = await dbtx.user.findUnique({ where: { id: vendorId }, select: { email: true, phone: true } });
    return {
      id: profile.id,
      user_id: profile.user_id,
      tenant_id: profile.tenant_id,
      business_name: profile.business_name,
      is_verified: profile.is_verified,
      contact: user?.phone ?? user?.email ?? null,
    };
  });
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
        vendor_contact: profile.contact,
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

    // NOTE: no nested `$transaction` here. `dbtx` is ALREADY a transaction
    // client (withTenantContext opened it), and Prisma transaction clients do
    // not expose $transaction — the call threw "dbtx.$transaction is not a
    // function" on every invoice edit. The two statements below run inside the
    // existing scoped transaction, which is the same atomicity the nested call
    // was reaching for.
    {
      await dbtx.invoice.update({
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
      await dbtx.invoiceItem.deleteMany({ where: { invoice_id: invoiceId } });
      await dbtx.invoiceItem.createMany({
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
    }

    await recordAdminAudit(vendorId, 'invoice_updated', 'invoice', invoiceId, { invoice_number: invoiceNumber });
    return loadInvoiceWithItems(invoiceId);
  });
}

/** The customer-facing secure link for an invoice token. */
function invoiceLink(token: string): string {
  return `${env.FRONTEND_URL.replace(/\/+$/, '')}/invoice/${token}`;
}

/**
 * Deliver an invoice to its customer: an in-app notification when the
 * invoice is linked to a registered account, plus an email carrying the
 * secure link to the address the vendor entered.
 *
 * Both channels are best-effort and never fail the issue/resend that
 * produced them. Previously the only delivery was
 * `notify(invoice.customer_id ?? 0, ...)`: for a GUEST invoice (customer_id
 * NULL, the normal case — the vendor types an email that need not belong to
 * an account) that enqueued a notification for user 0, which the worker
 * drops because no such user exists, so the customer never learned the
 * invoice existed and the caller still reported success.
 */
async function deliverInvoice(
  invoice: { id: number; customer_id: number | null; customer_email: string; customer_name: string; invoice_number: string; vendor_business_name: string; currency: string; total_amount: unknown; due_date: Date | null; balance_amount: unknown },
  token: string,
  options: { resent?: boolean } = {},
): Promise<{ inApp: boolean; emailed: boolean }> {
  const link = invoiceLink(token);
  const amount = `${invoice.currency} ${Number(invoice.total_amount).toFixed(2)}`;
  const balance = Number(invoice.balance_amount);
  const due = invoice.due_date ? ` It is due by ${invoice.due_date.toISOString().slice(0, 10)}.` : '';
  const title = options.resent ? 'Reminder: invoice awaiting payment' : 'You have a new invoice';
  const body = `${invoice.vendor_business_name} ${options.resent ? 'resent' : 'issued'} invoice ${invoice.invoice_number} for ${amount}.${due}`
    + (balance > 0 && balance !== Number(invoice.total_amount) ? ` Outstanding balance: ${invoice.currency} ${balance.toFixed(2)}.` : '');

  let inApp = false;
  if (invoice.customer_id) {
    inApp = await notify(invoice.customer_id, {
      type: 'INVOICE',
      title,
      body: `${body} View it: ${link}`,
      // The email below already carries the message, so a linked customer gets
      // one email and one in-app copy rather than two emails.
      channels: ['IN_APP'],
      data: { invoiceId: invoice.id, invoiceNumber: invoice.invoice_number, secureLink: link },
    }).then(() => true).catch(() => false);
  }

  const emailed = await sendEmail({
    to: invoice.customer_email,
    subject: `${title} — ${invoice.invoice_number}`,
    text: `Hello ${invoice.customer_name},\n\n${body}\n\nPay securely: ${link}\n\nThank you,\n${invoice.vendor_business_name}`,
  }).catch(() => false);

  return { inApp, emailed };
}

export async function issueInvoice(vendorId: number, invoiceId: number) {
  const profile = await resolveVendorProfile(vendorId);
  if (!profile.is_verified) throw createError(403, 'VENDOR_NOT_APPROVED', 'Only approved vendors can issue invoices');

  const issued = await withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const invoice = await dbtx.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    if (invoice.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Invoice belongs to another vendor');
    if (invoice.status !== 'DRAFT') throw createError(409, 'INVOICE_NOT_ISSUABLE', `Invoice is ${invoice.status} and cannot be issued; use resend to re-send it`);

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
    return { invoice: updated, token };
  });

  // Delivery runs AFTER the issue transaction commits: an SMTP or queue
  // failure must never roll back (or wedge) an issued invoice.
  const delivery = await deliverInvoice(issued.invoice, issued.token);
  return { invoice: await loadInvoiceWithItems(invoiceId), accessToken: issued.token, delivery };
}

/**
 * (Re)send an invoice to its customer.
 *
 * A DRAFT is issued. An already-issued invoice is re-sent with a FRESH secure
 * link — the previous token hash is overwritten, so a link forwarded to the
 * wrong mailbox stops working. The invoice status is preserved (a VIEWED or
 * PARTIALLY_PAID invoice must not regress to SENT).
 *
 * `sendInvoice` used to be a bare alias of `issueInvoice`, so POST
 * /invoices/:id/send returned 409 INVOICE_NOT_ISSUABLE for every invoice that
 * had already been issued — which is exactly when a vendor presses "send
 * again" because the customer says they never received it.
 */
export async function sendInvoice(vendorId: number, invoiceId: number) {
  const profile = await resolveVendorProfile(vendorId);
  if (!profile.is_verified) throw createError(403, 'VENDOR_NOT_APPROVED', 'Only approved vendors can send invoices');

  const found = await withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const invoice = await dbtx.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    if (invoice.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Invoice belongs to another vendor');
    if (invoice.status === 'DRAFT') return { draft: true as const };
    if (invoice.status === 'CANCELLED' || invoice.status === 'PAID' || invoice.status === 'REFUNDED') {
      throw createError(409, 'INVOICE_NOT_SENDABLE', `A ${invoice.status.toLowerCase()} invoice cannot be sent to the customer`);
    }

    const token = newAccessToken();
    const updated = await dbtx.invoice.update({
      where: { id: invoiceId },
      data: { access_token: hashToken(token), sent_at: new Date() },
    });
    await recordAdminAudit(vendorId, 'invoice_resent', 'invoice', invoiceId, {
      invoice_number: updated.invoice_number,
      status: updated.status,
    });
    return { draft: false as const, invoice: updated, token };
  });

  if (found.draft) return issueInvoice(vendorId, invoiceId);

  const delivery = await deliverInvoice(found.invoice, found.token, { resent: true });
  return { invoice: await loadInvoiceWithItems(invoiceId), accessToken: found.token, delivery };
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
    // A DRAFT invoice is the vendor's working copy: it has not been issued, its
    // amounts can still change, and the customer owes nothing yet. Listing it
    // showed customers documents the vendor had not sent, and made those same
    // drafts payable (see initiateInvoicePayment). Drafts are never visible here,
    // even when explicitly filtered for, so no query can surface one.
    const where = {
      customer_id: customerId,
      status: { not: 'DRAFT' as InvoiceStatus },
      ...(query.status && query.status !== 'DRAFT' ? { status: query.status as InvoiceStatus } : {}),
    };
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
    // A draft belongs to the vendor until it is issued. Answering 404 (rather
    // than 403) keeps a customer from learning that a draft exists at all.
    if (invoice.status === 'DRAFT') throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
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

/**
 * Public secure-link read. Opening the link is what "VIEWED" means, so the
 * SENT -> VIEWED transition happens here and the caller receives the row as it
 * is after the transition (the previous version returned the pre-update
 * record, so the first render still said SENT).
 *
 * The transition is a guarded updateMany, so a page reload — or two tabs
 * racing — cannot move an invoice backwards out of PARTIALLY_PAID/PAID.
 */
export async function viewInvoiceByToken(token: string) {
  const hashed = hashToken(token);
  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const invoice = await dbtx.invoice.findUnique({ where: { access_token: hashed } });
    if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice link is invalid or has expired');
    if (invoice.status === 'SENT') {
      const claimed = await dbtx.invoice.updateMany({
        where: { id: invoice.id, status: 'SENT' },
        data: { status: 'VIEWED', viewed_at: new Date() },
      });
      if (claimed.count > 0) {
        await recordAdminAudit(invoice.vendor_id, 'invoice_viewed', 'invoice', invoice.id, {
          invoice_number: invoice.invoice_number,
        });
      }
    }
    return loadInvoiceWithItems(invoice.id);
  });
}

/** Backwards-compatible alias used by existing callers/tests. */
export async function markInvoiceViewed(token: string) {
  return viewInvoiceByToken(token);
}

/**
 * Mark every unpaid invoice past its due date as OVERDUE and remind both
 * parties once. Called by the sweep scheduler (hourly) — see
 * src/jobs/sweeps.job.ts.
 *
 * The enum exposes OVERDUE and the table carries due_date +
 * overdue_notified_at, but nothing ever wrote them: an invoice that fell due
 * stayed SENT/VIEWED/PARTIALLY_PAID forever and the vendor's own "overdue"
 * filter was permanently empty.
 *
 * Exactly-once per invoice: the transition is a conditional updateMany on the
 * current status, and the reminder fires only when this call performed the
 * transition. Re-running the sweep is a no-op.
 */
export async function markOverdueInvoices(now = new Date()): Promise<{ scanned: number; marked: number; notified: number }> {
  // Platform scope when nothing ambient is set (the scheduler): invoice rows are
  // attributed to the vendor's tenant, and the RLS tenant_isolation policy only
  // exposes the caller's tenant — a tenant-less job context saw ZERO invoices,
  // so the hourly sweep marked nothing in production. An ambient request
  // context still wins, which keeps tenant-scoped callers/tests tenant-scoped.
  return withTenantContext(getServiceContext('invoice.service', { platformRole: 'SUPER_ADMIN' }), async (dbtx) => {
    const candidates = await dbtx.invoice.findMany({
      where: {
        due_date: { lt: now },
        status: { in: ['SENT', 'VIEWED', 'PARTIALLY_PAID'] },
      },
      orderBy: { due_date: 'asc' },
      take: 500,
    });

    let marked = 0;
    let notified = 0;
    for (const invoice of candidates) {
      const claimed = await dbtx.invoice.updateMany({
        where: { id: invoice.id, status: invoice.status },
        data: { status: 'OVERDUE', overdue_notified_at: now },
      });
      if (claimed.count === 0) continue; // paid/cancelled/another sweep won the race
      marked += 1;

      await recordAdminAudit(invoice.vendor_id, 'invoice_overdue', 'invoice', invoice.id, {
        invoice_number: invoice.invoice_number,
        due_date: invoice.due_date,
        balance: Number(invoice.balance_amount),
      });

      const balance = `${invoice.currency} ${Number(invoice.balance_amount).toFixed(2)}`;
      const vendorNotice = await notify(invoice.vendor_id, {
        type: 'INVOICE',
        title: 'Invoice overdue',
        body: `Invoice ${invoice.invoice_number} for ${invoice.customer_name} is past its due date. Outstanding balance: ${balance}.`,
        data: { invoiceId: invoice.id, invoiceNumber: invoice.invoice_number, eventKey: `invoice-overdue-${invoice.id}` },
      }).then(() => true).catch(() => false);
      if (vendorNotice) notified += 1;

      if (invoice.customer_id) {
        await notify(invoice.customer_id, {
          type: 'INVOICE',
          title: 'Invoice payment is overdue',
          body: `Invoice ${invoice.invoice_number} from ${invoice.vendor_business_name} is past its due date. Outstanding balance: ${balance}.`,
          data: { invoiceId: invoice.id, invoiceNumber: invoice.invoice_number, eventKey: `invoice-overdue-customer-${invoice.id}` },
        }).catch(() => undefined);
      }
    }

    return { scanned: candidates.length, marked, notified };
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

/**
 * Customer-facing PDF. Uses the SAME mapping as the vendor and secure-link
 * downloads; the controller previously rebuilt the whole InvoicePdfInput by
 * hand, so any field added to the invoice document had to be added in three
 * places (and the copies had already drifted apart).
 */
export async function generateInvoicePdfForCustomer(customerId: number, invoiceId: number): Promise<Buffer> {
  const invoice = await getInvoiceForCustomer(customerId, invoiceId);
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
    // The payer must be the addressed customer. A GUEST invoice (customer_id
    // NULL) is not addressed to a user id, so the claim is proved by the
    // account email instead — otherwise ANY authenticated customer could pay
    // — and therefore mutate — any guest invoice by enumerating ids.
    if (record.customer_id !== null) {
      if (record.customer_id !== customerId) throw createError(403, 'FORBIDDEN', 'Invoice is not addressed to you');
    } else {
      const payer = await dbtx.user.findUnique({ where: { id: customerId }, select: { email: true } });
      const invoiced = record.customer_email.trim().toLowerCase();
      if (!payer?.email || payer.email.trim().toLowerCase() !== invoiced) {
        throw createError(403, 'FORBIDDEN', 'This invoice was issued to a different email address; sign in with that address to pay it');
      }
    }
    if (record.status === 'PAID') throw createError(409, 'INVOICE_ALREADY_PAID', 'Invoice is already fully paid');
    if (record.status === 'CANCELLED') throw createError(409, 'INVOICE_CANCELLED', 'Invoice has been cancelled');
    // A draft has not been issued, so it is not yet payable. Every other guard
    // here passes for a draft (the status is neither PAID nor CANCELLED and the
    // balance is positive), so without this the customer could pay an invoice
    // the vendor was still editing.
    if (record.status === 'DRAFT') throw createError(409, 'INVOICE_NOT_ISSUED', 'This invoice has not been issued yet');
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
 *
 * Exactly-once: the financial-domain event key embeds the payment transaction
 * id, so a retried webhook, a verify+webhook race or the recovery sweep can
 * never apply the same provider payment twice. An already-applied payment is a
 * no-op instead of a second balance reduction.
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
    // Replay of an already-settled invoice (or a zero-value callback) applies
    // nothing — the balance it would reduce no longer exists.
    if (appliedAmount <= 0) return;

    const paid = round2(Number(invoice.amount_paid) + appliedAmount);
    const total = Number(invoice.total_amount);
    const balance = round2(total - paid);
    const status: InvoiceStatus = balance <= 0 ? 'PAID' : 'PARTIALLY_PAID';

    // Claim this (invoice, payment transaction) pair before touching money. The
    // unique event_key is the guard: a concurrent duplicate loses the insert and
    // returns without applying the payment a second time.
    const eventKey = `invoice:${invoiceId}:payment:${paymentTransactionId}`;
    const alreadyApplied = await dbtx.financialDomainEvent.findUnique({ where: { event_key: eventKey } });
    if (alreadyApplied) return;
    try {
      await dbtx.financialDomainEvent.create({
        data: withTenantId({
          event_key: eventKey,
          event_type: 'payment_intent.succeeded',
          aggregate_type: 'invoice',
          aggregate_id: String(invoiceId),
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
      });
    } catch (err) {
      // Unique violation → another transaction already applied this payment.
      if ((err as { code?: string }).code === 'P2002') return;
      throw err;
    }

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
        // `vendor_settlements` has no `evidence` column; the audited JSON field
        // is eligibility_checks. Writing to a non-existent column made Prisma
        // reject the whole upsert, which aborted the invoice-payment
        // transaction — a verified invoice payment could never mark the
        // invoice paid.
        eligibility_checks: {
          source: 'invoice',
          invoice_id: invoiceId,
          payment_transaction_id: paymentTransactionId,
          gateway,
          reference,
          received_at: paidAt.toISOString(),
        } as Prisma.InputJsonValue,
      },
      // Accumulate: a second (partial) payment on the same invoice must add to
      // the receivable, not overwrite the first instalment. The event claim
      // above keeps the increment exactly-once.
      update: {
        gross_amount: { increment: appliedAmount },
        net_amount: { increment: appliedAmount },
        currency,
        triggered_at: paidAt,
        eligibility_checks: {
          source: 'invoice',
          invoice_id: invoiceId,
          payment_transaction_id: paymentTransactionId,
          gateway,
          reference,
          received_at: paidAt.toISOString(),
        } as Prisma.InputJsonValue,
      },
    });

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

/**
 * Record that a fully paid invoice was refunded, and reverse the receivable.
 *
 * `InvoiceStatus` has always exposed REFUNDED and the vendor console has always
 * rendered the label, but nothing could ever reach that state: an invoice paid
 * through the gateway and then refunded stayed PAID forever, and — worse — its
 * `invoice:<id>` settlement row stayed PENDING, so the vendor payout engine
 * would still pay out a receivable that had been given back to the customer.
 *
 * WMPC has no provider refund API (no adapter exposes one, and
 * `refund.service.ts` documents that gateway refunds are issued outside the
 * platform). This therefore records a refund that HAS happened at the payment
 * provider, and does three things atomically: PAID → REFUNDED, cancel (or
 * reverse, if already paid out) the vendor settlement, and write the financial
 * event + audit trail. It never moves money.
 */
export async function refundInvoicePayment(input: {
  invoiceId: number;
  actorUserId: number;
  actorRole: string | null;
  reason: string;
  providerReference?: string | null;
}): Promise<{ invoice: Awaited<ReturnType<typeof loadInvoiceWithItems>>; settlement: string }> {
  const { invoiceId, actorUserId, actorRole, reason } = input;
  const isPlatformAdmin = actorRole === 'ADMIN' || actorRole === 'SUPER_ADMIN';

  return withTenantContext(getServiceContext('invoice.service'), async (dbtx) => {
    const invoice = await dbtx.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) throw createError(404, 'INVOICE_NOT_FOUND', 'Invoice not found');
    if (!isPlatformAdmin && invoice.vendor_id !== actorUserId) {
      throw createError(403, 'FORBIDDEN', 'Invoice belongs to another vendor');
    }
    if (invoice.status === 'REFUNDED') throw createError(409, 'INVOICE_ALREADY_REFUNDED', 'Invoice is already refunded');
    if (invoice.status !== 'PAID') {
      throw createError(409, 'INVOICE_NOT_REFUNDABLE', 'Only a fully paid invoice can be refunded; cancel an unpaid invoice instead');
    }

    // Guarded claim — exactly one of two concurrent refunds wins.
    const claimed = await dbtx.invoice.updateMany({
      where: { id: invoiceId, status: 'PAID' },
      data: {
        status: 'REFUNDED',
        metadata: {
          ...((invoice.metadata as Record<string, unknown> | null) ?? {}),
          refund: {
            reason,
            provider_reference: input.providerReference ?? null,
            refunded_by: actorUserId,
            refunded_by_role: actorRole ?? null,
            recorded_at: new Date().toISOString(),
          },
        } as Prisma.InputJsonValue,
      },
    });
    if (claimed.count === 0) throw createError(409, 'INVOICE_STATE_CHANGED', 'Invoice state changed concurrently');

    // Reverse the vendor receivable. `invoice:<id>` is the settlement key used
    // by applyInvoicePayment; a missing row means the payment was never applied
    // (the recovery sweep owns that case), so the invoice state alone is the
    // record.
    let settlement = 'NOT_RECORDED';
    const receivable = await dbtx.vendorSettlement.findUnique({ where: { settlement_key: `invoice:${invoiceId}` } });
    if (receivable) {
      const gross = Number(receivable.gross_amount);
      if (receivable.status === 'COMPLETED') {
        // Already paid out: reversing means finance must recover the funds.
        await dbtx.vendorSettlement.update({
          where: { id: receivable.id },
          data: { status: 'REVERSED', review_flag: 'INVOICE_REFUND', refund_adjustment: gross, net_amount: 0 },
        });
        settlement = 'REVERSED';
      } else if (receivable.status === 'TRANSFER_CREATED' || receivable.status === 'PROCESSING') {
        // Money is in flight at the provider — hold it for operator review
        // rather than pretending the cancellation succeeded.
        await dbtx.vendorSettlement.update({
          where: { id: receivable.id },
          data: { hold_code: 'REFUND', review_flag: 'INVOICE_REFUND', last_evaluated_at: new Date() },
        });
        settlement = 'HELD_FOR_REVIEW';
      } else {
        await dbtx.vendorSettlement.update({
          where: { id: receivable.id },
          data: { status: 'CANCELLED', refund_adjustment: gross, net_amount: 0, last_evaluated_at: new Date() },
        });
        settlement = 'CANCELLED';
      }
    }

    // Written (not swallowed) so the invoice state, the reversed receivable and
    // the financial trail commit together or not at all.
    const refundEventKey = `invoice:${invoiceId}:refund`;
    const refundEventExists = await dbtx.financialDomainEvent.findUnique({ where: { event_key: refundEventKey } });
    if (!refundEventExists) await dbtx.financialDomainEvent.create({
      data: withTenantId({
        event_key: refundEventKey,
        event_type: 'payment_intent.refunded',
        aggregate_type: 'invoice',
        aggregate_id: String(invoiceId),
        payload: {
          invoice_id: invoiceId,
          invoice_number: invoice.invoice_number,
          vendor_id: invoice.vendor_id,
          amount: Number(invoice.amount_paid),
          currency: invoice.currency,
          reason,
          provider_reference: input.providerReference ?? null,
          settlement,
          tenant_id: invoice.tenant_id ?? null,
        } as Prisma.InputJsonValue,
        emitted_by: 'PAYMENT_ENGINE',
        status: 'RECEIVED',
      }),
    });

    await recordAdminAudit(actorUserId, 'invoice_refunded', 'invoice', invoiceId, {
      invoice_number: invoice.invoice_number,
      amount: Number(invoice.amount_paid),
      currency: invoice.currency,
      reason,
      provider_reference: input.providerReference ?? null,
      settlement,
      actor_role: actorRole ?? null,
    });

    await notify(invoice.vendor_id, {
      type: 'INVOICE',
      title: 'Invoice refunded',
      body: `Invoice ${invoice.invoice_number} was recorded as refunded (${invoice.currency} ${Number(invoice.amount_paid).toFixed(2)}).${settlement === 'REVERSED' ? ' The payout was already completed — finance must recover the funds.' : ''}`,
      data: { invoiceId, invoiceNumber: invoice.invoice_number, status: 'REFUNDED' },
    }).catch(() => undefined);
    if (invoice.customer_id) {
      await notify(invoice.customer_id, {
        type: 'INVOICE',
        title: 'Payment refunded',
        body: `Your payment of ${invoice.currency} ${Number(invoice.amount_paid).toFixed(2)} for invoice ${invoice.invoice_number} was refunded.`,
        data: { invoiceId, invoiceNumber: invoice.invoice_number, status: 'REFUNDED' },
      }).catch(() => undefined);
    }

    return { invoice: await loadInvoiceWithItems(invoiceId), settlement };
  });
}

/**
 * Settle a verified invoice payment and, when applying it fails, leave durable
 * evidence instead of a silently swallowed error.
 *
 * The settlement chain (paymentGateway.service.ts) used to call
 * `applyInvoicePayment` inside a bare try/catch: any failure — RLS, a missing
 * settlement column, a concurrent edit — was logged to stdout and dropped. The
 * PaymentTransaction stayed SUCCESS while the invoice stayed SENT and the vendor
 * receivable was never recorded, i.e. the customer was charged and the books
 * said nothing happened. A failure now writes a reconciliation_record (and an
 * admin audit row) so the payment is visible for manual review, and
 * `reconcileInvoicePayments` retries it on an hourly sweep.
 */
export async function settleInvoicePayment(input: {
  invoiceId: number;
  paymentTransactionId: number;
  amount: number;
  currency: string;
  gateway: string;
  reference: string;
  paidAt?: Date;
}): Promise<{ applied: true } | { applied: false; reason: string }> {
  const paidAt = input.paidAt ?? new Date();
  try {
    await applyInvoicePayment({ ...input, paidAt });
    return { applied: true };
  } catch (err) {
    const message = (err as Error).message ?? 'unknown error';
    await recordInvoiceSettlementFailure(input, message);
    return { applied: false, reason: message };
  }
}

async function recordInvoiceSettlementFailure(
  input: { invoiceId: number; paymentTransactionId: number; amount: number; currency: string; gateway: string; reference: string },
  message: string,
): Promise<void> {
  // Best-effort, own transaction: the caller's failed transaction was rolled
  // back, so this evidence must not ride on it.
  await withTenantContext(getServiceContext('invoice.service', { platformRole: 'SUPER_ADMIN' }), async (dbtx) => {
    const providerTransactionId = `invoice-payment:${input.paymentTransactionId}`;
    const existing = await dbtx.reconciliationRecord.findFirst({
      where: { provider_transaction_id: providerTransactionId, status: 'OPEN' },
    });
    if (!existing) {
      await dbtx.reconciliationRecord.create({
        data: withTenantId({
          provider_transaction_id: providerTransactionId,
          wmpc_amount: input.amount,
          provider_amount: input.amount,
          match: false,
          discrepancy: 0,
          status: 'OPEN',
          notes: `invoice settlement failed (invoice ${input.invoiceId}, ${input.gateway} ${input.reference}): ${message}`.slice(0, 500),
        }),
      });
    }
  }).catch((e) => {
    console.error('[invoice] failed to record settlement failure', (e as Error).message);
  });

  await recordAdminAudit(null, 'invoice_payment_settlement_failed', 'invoice', input.invoiceId, {
    payment_transaction_id: input.paymentTransactionId,
    gateway: input.gateway,
    reference: input.reference,
    amount: input.amount,
    error: message,
  }).catch(() => undefined);
}

/**
 * Recovery sweep: re-apply verified invoice payments whose settlement failed.
 *
 * A verified gateway payment is SUCCESS on the PaymentTransaction no matter what
 * `applyInvoicePayment` did afterwards, so a transient failure used to strand
 * the invoice forever. Every invoice-bound transaction that is SUCCESS and has
 * no financial-domain event for its (invoice, transaction) pair is retried here.
 * The event claim inside `applyInvoicePayment` keeps this exactly-once, so a
 * tick that races the webhook cannot double-apply.
 */
export async function reconcileInvoicePayments(limit = 200): Promise<{ scanned: number; applied: number; failed: number }> {
  return withTenantContext(getServiceContext('invoice.service', { platformRole: 'SUPER_ADMIN' }), async (dbtx) => {
    const candidates = await dbtx.paymentTransaction.findMany({
      where: { invoice_id: { not: null }, status: 'SUCCESS' },
      orderBy: { id: 'asc' },
      take: limit,
      select: { id: true, invoice_id: true, amount: true, currency: true, gateway: true, gateway_reference: true, updated_at: true },
    });
    if (candidates.length === 0) return { scanned: 0, applied: 0, failed: 0 };

    const appliedKeys = new Set(
      (
        await dbtx.financialDomainEvent.findMany({
          where: { event_key: { in: candidates.map((tx) => `invoice:${tx.invoice_id}:payment:${tx.id}`) } },
          select: { event_key: true },
        })
      ).map((event) => event.event_key),
    );

    let applied = 0;
    let failed = 0;
    for (const tx of candidates) {
      const eventKey = `invoice:${tx.invoice_id}:payment:${tx.id}`;
      if (appliedKeys.has(eventKey)) continue;
      const invoice = await dbtx.invoice.findUnique({ where: { id: tx.invoice_id as number } });
      // An invoice row that no longer exists has nothing to settle; its
      // PaymentTransaction keeps the money trail, so skip rather than fail.
      if (!invoice) continue;
      const result = await settleInvoicePayment({
        invoiceId: invoice.id,
        paymentTransactionId: tx.id,
        amount: Number(tx.amount),
        currency: tx.currency,
        gateway: tx.gateway,
        reference: tx.gateway_reference,
        paidAt: tx.updated_at ?? new Date(),
      });
      if (result.applied) applied += 1;
      else failed += 1;
    }
    return { scanned: candidates.length, applied, failed };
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
