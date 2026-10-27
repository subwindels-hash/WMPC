// ============================================================
// Vendor Invoicing controller — vendor + customer + secure-link routes
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as invoiceService from '../services/invoices/invoice.service.js';
import { gateways } from '../services/paymentGateway.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createInvoiceSchema = z.object({
  customerName: z.string().trim().min(1).max(200),
  customerEmail: z.string().trim().email(),
  customerPhone: z.string().trim().max(40).optional().nullable(),
  customerAddress: z.string().trim().max(500).optional().nullable(),
  invoiceNumber: z.string().trim().min(3).max(60).optional(),
  issueDate: z.string().datetime().optional(),
  dueDate: z.string().datetime().optional().nullable(),
  currency: z.string().trim().length(3).optional(),
  paymentTerms: z.string().trim().max(500).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  discountAmount: z.number().nonnegative().optional(),
  taxAmount: z.number().nonnegative().optional(),
  feeAmount: z.number().nonnegative().optional(),
  items: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(500),
        quantity: z.number().positive(),
        unit_price: z.number().nonnegative(),
        discount_amount: z.number().nonnegative().optional(),
        tax_rate: z.number().min(0).max(100).optional(),
      }),
    )
    .min(1)
    .max(200),
});

const updateInvoiceSchema = createInvoiceSchema.partial().omit({ items: true }).extend({
  items: createInvoiceSchema.shape.items,
});

function requireVendor(req: Request): number {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  if (req.user.roleName !== 'VENDOR') throw createError(403, 'FORBIDDEN', 'Only vendors can manage invoices');
  return req.user.userId;
}

function requireCustomer(req: Request): number {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  if (req.user.roleName !== 'CUSTOMER') throw createError(403, 'FORBIDDEN', 'Only customers can view customer invoices');
  return req.user.userId;
}

function parseId(value: string): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw createError(400, 'INVALID_INVOICE_ID', 'Invalid invoice id');
  return id;
}

// ---- Vendor ----

export async function createInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = requireVendor(req);
    const data = createInvoiceSchema.parse(req.body);
    const invoice = await invoiceService.createInvoice(vendorId, data);
    successResponse(res, invoice, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = requireVendor(req);
    const invoiceId = parseId(req.params.id);
    const data = updateInvoiceSchema.parse(req.body);
    const invoice = await invoiceService.updateInvoice(vendorId, invoiceId, data as never);
    successResponse(res, invoice);
  } catch (error) {
    next(error);
  }
}

export async function listInvoices(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = requireVendor(req);
    const result = await invoiceService.listVendorInvoices(vendorId, {
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 20),
      status: req.query.status as string | undefined,
    });
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function getInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = requireVendor(req);
    const invoiceId = parseId(req.params.id);
    const invoice = await invoiceService.getInvoiceForVendor(vendorId, invoiceId);
    successResponse(res, invoice);
  } catch (error) {
    next(error);
  }
}

export async function issueInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = requireVendor(req);
    const invoiceId = parseId(req.params.id);
    const result = await invoiceService.issueInvoice(vendorId, invoiceId);
    successResponse(res, { invoice: result.invoice, accessToken: result.accessToken });
  } catch (error) {
    next(error);
  }
}

export async function sendInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = requireVendor(req);
    const invoiceId = parseId(req.params.id);
    const result = await invoiceService.sendInvoice(vendorId, invoiceId);
    successResponse(res, { invoice: result.invoice, accessToken: result.accessToken });
  } catch (error) {
    next(error);
  }
}

export async function cancelInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = requireVendor(req);
    const invoiceId = parseId(req.params.id);
    const invoice = await invoiceService.cancelInvoice(vendorId, invoiceId);
    successResponse(res, invoice);
  } catch (error) {
    next(error);
  }
}

export async function downloadInvoicePdf(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = requireVendor(req);
    const invoiceId = parseId(req.params.id);
    const buffer = await invoiceService.generateInvoicePdfBuffer(vendorId, invoiceId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="invoice-${invoiceId}.pdf"`);
    res.send(buffer);
  } catch (error) {
    next(error);
  }
}

export async function getInvoiceReceipt(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = requireVendor(req);
    const invoiceId = parseId(req.params.id);
    const receipt = await invoiceService.getInvoiceReceipt(vendorId, invoiceId);
    successResponse(res, receipt);
  } catch (error) {
    next(error);
  }
}

// ---- Customer ----

export async function listCustomerInvoices(req: Request, res: Response, next: NextFunction) {
  try {
    const customerId = requireCustomer(req);
    const result = await invoiceService.getCustomerInvoices(customerId, {
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 20),
      status: req.query.status as string | undefined,
    });
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function getCustomerInvoice(req: Request, res: Response, next: NextFunction) {
  try {
    const customerId = requireCustomer(req);
    const invoiceId = parseId(req.params.id);
    const invoice = await invoiceService.getInvoiceForCustomer(customerId, invoiceId);
    successResponse(res, invoice);
  } catch (error) {
    next(error);
  }
}

export async function downloadCustomerInvoicePdf(req: Request, res: Response, next: NextFunction) {
  try {
    const customerId = requireCustomer(req);
    const invoiceId = parseId(req.params.id);
    const invoice = await invoiceService.getInvoiceForCustomer(customerId, invoiceId);
    const { generateInvoicePdf } = await import('../services/invoices/invoicePdf.js');
    const buffer = await generateInvoicePdf({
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
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="invoice-${invoiceId}.pdf"`);
    res.send(buffer);
  } catch (error) {
    next(error);
  }
}

// ---- Secure public link (token) ----

export async function viewInvoiceByToken(req: Request, res: Response, next: NextFunction) {
  try {
    const token = String(req.params.token);
    const invoice = await invoiceService.getInvoiceByToken(token);
    successResponse(res, invoice);
  } catch (error) {
    next(error);
  }
}

export async function downloadInvoicePdfByToken(req: Request, res: Response, next: NextFunction) {
  try {
    const token = String(req.params.token);
    const buffer = await invoiceService.generateInvoicePdfByToken(token);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="invoice.pdf"');
    res.send(buffer);
  } catch (error) {
    next(error);
  }
}

export async function initiatePayment(req: Request, res: Response, next: NextFunction) {
  try {
    const customerId = requireCustomer(req);
    const invoiceId = parseId(req.params.id);
    const gatewayKey = String(req.body?.gateway ?? '').toUpperCase();
    if (!gateways[gatewayKey as keyof typeof gateways]) throw createError(400, 'INVALID_GATEWAY', 'Unknown payment gateway');
    const result = await invoiceService.initiateInvoicePayment(customerId, invoiceId, gatewayKey as keyof typeof gateways);
    successResponse(res, result, 201);
  } catch (error) {
    next(error);
  }
}
