// ============================================================
// WMPC Flight Booking Platform — admin API
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as admin from '../services/flights/admin.service.js';
import { FLIGHT_ADAPTERS, SUPPLIER_CATALOGUE, getAdapter } from '../services/flights/providers/index.js';
import { createError } from '../middleware/errorHandler.js';
import { successResponse } from '../utils/response.js';

function adminId(req: Request): number {
  if (!req.user?.userId) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user.userId;
}

// ---- Dashboard / bookings ---------------------------------------------------

export async function dashboard(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.adminDashboard());
  } catch (error) {
    next(error);
  }
}

export async function listBookings(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.adminListBookings({
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      supplierCode: typeof req.query.supplier === 'string' ? req.query.supplier : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      search: typeof req.query.q === 'string' ? req.query.q : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 25),
    }));
  } catch (error) {
    next(error);
  }
}

export async function getBooking(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.adminBookingDetail(req.params.bookingRef));
  } catch (error) {
    next(error);
  }
}

export async function retryFulfilment(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.adminRetryFulfilment(adminId(req), req.params.bookingRef));
  } catch (error) {
    next(error);
  }
}

const ticketsSchema = z.object({
  tickets: z.array(z.object({
    passengerIndex: z.number().int().min(0).optional(),
    passengerName: z.string().trim().max(160).optional(),
    ticketNumber: z.string().trim().min(6).max(40),
    pnr: z.string().trim().max(20).optional(),
    airlineCode: z.string().trim().length(2).optional(),
    flightNumber: z.string().trim().max(10).optional(),
  })).min(1).max(9),
});

export async function recordTickets(req: Request, res: Response, next: NextFunction) {
  try {
    const { tickets } = ticketsSchema.parse(req.body ?? {});
    successResponse(res, await admin.adminRecordTickets(adminId(req), req.params.bookingRef, tickets));
  } catch (error) {
    next(error);
  }
}

// ---- Refunds ----------------------------------------------------------------

export async function listRefundRequests(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.adminListRefundRequests(
      typeof req.query.status === 'string' ? req.query.status : undefined,
    ));
  } catch (error) {
    next(error);
  }
}

const decisionSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  approvedAmount: z.number().nonnegative().optional(),
  note: z.string().trim().max(1000).optional(),
  newOfferRef: z.string().trim().max(60).optional(),
});

export async function decideRefund(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.requestId);
    if (!Number.isInteger(id)) throw createError(400, 'INVALID_REQUEST_ID', 'Invalid request id');
    successResponse(res, await admin.adminDecideRefund(adminId(req), id, decisionSchema.parse(req.body ?? {})));
  } catch (error) {
    next(error);
  }
}

const completeSchema = z.object({
  refundReference: z.string().trim().min(2).max(120),
  note: z.string().trim().max(1000).optional(),
});

export async function completeRefund(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.requestId);
    if (!Number.isInteger(id)) throw createError(400, 'INVALID_REQUEST_ID', 'Invalid request id');
    successResponse(res, await admin.adminCompleteRefund(adminId(req), id, completeSchema.parse(req.body ?? {})));
  } catch (error) {
    next(error);
  }
}

// ---- Suppliers / credentials ------------------------------------------------

export async function listSuppliers(_req: Request, res: Response, next: NextFunction) {
  try {
    const suppliers = await admin.listSuppliers();
    successResponse(res, suppliers.map((supplier) => ({
      ...supplier,
      credentialSchema: getAdapter(supplier.code).credentialFields,
      contractNotes: getAdapter(supplier.code).contractNotes,
    })));
  } catch (error) {
    next(error);
  }
}

export async function supplierAdapterCatalogue(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, {
      adapters: Object.values(FLIGHT_ADAPTERS).map((adapter) => ({
        code: adapter.code,
        credentialFields: adapter.credentialFields,
        contractNotes: adapter.contractNotes,
        capabilities: {
          issueTicket: Boolean(adapter.issueTicket),
          cancel: Boolean(adapter.cancel),
          reschedule: Boolean(adapter.reschedule),
          getOrder: Boolean(adapter.getOrder),
          listAirlines: Boolean(adapter.listAirlines),
        },
      })),
      catalogue: SUPPLIER_CATALOGUE,
    });
  } catch (error) {
    next(error);
  }
}

const supplierUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  environment: z.enum(['sandbox', 'live']).optional(),
  status: z.enum(['PENDING_CREDENTIALS', 'SANDBOX', 'LIVE', 'DISABLED', 'ERROR']).optional(),
  isEnabled: z.boolean().optional(),
  baseUrl: z.string().url().max(400).optional().nullable(),
  priority: z.number().int().min(1).max(999).optional(),
  timeoutMs: z.number().int().min(1000).max(60000).optional(),
  commissionPercent: z.number().min(0).max(100).optional(),
  markupPercent: z.number().min(0).max(100).optional(),
  markupFixed: z.number().min(0).max(1_000_000).optional(),
  notes: z.string().max(2000).optional(),
  capabilities: z.record(z.string(), z.unknown()).optional(),
});

export async function updateSupplier(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.updateSupplier(
      adminId(req), req.params.code, supplierUpdateSchema.parse(req.body ?? {}),
    ));
  } catch (error) {
    next(error);
  }
}

export async function saveCredentials(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.body || typeof req.body !== 'object') {
      throw createError(400, 'INVALID_CREDENTIALS', 'Credential payload must be an object');
    }
    successResponse(res, await admin.saveSupplierCredentials(adminId(req), req.params.code, req.body));
  } catch (error) {
    next(error);
  }
}

export async function testConnection(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.testSupplierConnection(adminId(req), req.params.code));
  } catch (error) {
    next(error);
  }
}

const coverageSchema = z.object({
  airlineCodes: z.array(z.string().trim().length(2)).max(20).optional(),
  departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function probeCoverage(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.probeSupplierCoverage(
      adminId(req), req.params.code, coverageSchema.parse(req.body ?? {}),
    ));
  } catch (error) {
    next(error);
  }
}

// ---- Reconciliation / reporting --------------------------------------------

export async function reconcilePendingPayments(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.adminReconcilePendingPayments(adminId(req), {
      olderThanMinutes: req.body?.olderThanMinutes ? Number(req.body.olderThanMinutes) : undefined,
      limit: req.body?.limit ? Number(req.body.limit) : undefined,
    }));
  } catch (error) {
    next(error);
  }
}

export async function listSupplierTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.adminListSupplierTransactions({
      supplierCode: typeof req.query.supplier === 'string' ? req.query.supplier : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      reconciliationStatus: typeof req.query.reconciliation === 'string' ? req.query.reconciliation : undefined,
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 50),
    }));
  } catch (error) {
    next(error);
  }
}

const reconcileSchema = z.object({
  status: z.enum(['MATCHED', 'MISMATCH', 'IGNORED']),
  note: z.string().trim().max(1000).optional(),
});

export async function reconcileTransaction(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.transactionId);
    if (!Number.isInteger(id)) throw createError(400, 'INVALID_TRANSACTION_ID', 'Invalid transaction id');
    successResponse(res, await admin.adminReconcileTransaction(adminId(req), id, reconcileSchema.parse(req.body ?? {})));
  } catch (error) {
    next(error);
  }
}

export async function revenueReport(req: Request, res: Response, next: NextFunction) {
  try {
    const groupBy = req.query.groupBy;
    successResponse(res, await admin.adminRevenueReport({
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
      groupBy: groupBy === 'airline' || groupBy === 'supplier' || groupBy === 'route' ? groupBy : 'day',
    }));
  } catch (error) {
    next(error);
  }
}

export async function failureReport(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.adminFailureReport());
  } catch (error) {
    next(error);
  }
}

// ---- Markup ----------------------------------------------------------------

export async function listMarkupRules(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.adminListMarkupRules());
  } catch (error) {
    next(error);
  }
}

const markupSchema = z.object({
  supplierCode: z.string().trim().max(40).optional().nullable(),
  airlineCode: z.string().trim().length(2).optional().nullable(),
  origin: z.string().trim().length(3).optional().nullable(),
  destination: z.string().trim().length(3).optional().nullable(),
  cabin: z.enum(['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST']).optional().nullable(),
  category: z.enum(['DOMESTIC', 'INTERNATIONAL']).optional().nullable(),
  commissionPercent: z.number().min(0).max(100).optional(),
  markupPercent: z.number().min(0).max(100).optional(),
  markupFixed: z.number().min(0).max(1_000_000).optional(),
  priority: z.number().int().min(1).max(999).optional(),
});

export async function createMarkupRule(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await admin.adminCreateMarkupRule(adminId(req), markupSchema.parse(req.body ?? {})), 201);
  } catch (error) {
    next(error);
  }
}

export async function updateMarkupRule(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.ruleId);
    if (!Number.isInteger(id)) throw createError(400, 'INVALID_RULE_ID', 'Invalid rule id');
    successResponse(res, await admin.adminUpdateMarkupRule(adminId(req), id, markupSchema.partial().extend({
      isActive: z.boolean().optional(),
    }).parse(req.body ?? {})));
  } catch (error) {
    next(error);
  }
}

export async function deleteMarkupRule(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.ruleId);
    if (!Number.isInteger(id)) throw createError(400, 'INVALID_RULE_ID', 'Invalid rule id');
    successResponse(res, await admin.adminDeleteMarkupRule(adminId(req), id));
  } catch (error) {
    next(error);
  }
}
