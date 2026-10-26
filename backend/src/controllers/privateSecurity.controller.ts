import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as service from '../services/privateSecurity.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

function actor(req: Request) {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return { id: req.user.userId, role: req.user.roleName as string };
}

const idParam = (value: unknown) => z.coerce.number().int().positive().parse(value);
const countryQuery = z.string().trim().length(2).optional();

/* ---------------------------------------------------------------- public */

export async function catalog(req: Request, res: Response, next: NextFunction) {
  try {
    const country = req.query.country ? countryQuery.parse(req.query.country) : undefined;
    successResponse(res, await service.publicSecurityCatalog(country));
  } catch (error) { next(error); }
}

export async function providers(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.listVerifiedSecurityProviders({
      countryCode: req.query.country ? String(req.query.country) : undefined,
      serviceType: req.query.serviceType ? String(req.query.serviceType) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    }));
  } catch (error) { next(error); }
}

export async function provider(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.getPublicSecurityProvider(idParam(req.params.vendorId)));
  } catch (error) { next(error); }
}

export async function listings(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.listSecurityListings({
      countryCode: req.query.country ? String(req.query.country) : undefined,
      serviceType: req.query.serviceType ? String(req.query.serviceType) : undefined,
      city: req.query.city ? String(req.query.city) : undefined,
      state: req.query.state ? String(req.query.state) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    }));
  } catch (error) { next(error); }
}

/* ---------------------------------------------------------------- vendor */

const applicationSchema = z.object({
  providerKind: z.enum(['COMPANY', 'INDIVIDUAL']),
  legalName: z.string().min(2).max(200),
  businessRegistrationNumber: z.string().max(120).nullable().optional(),
  countryCode: z.string().trim().length(2),
  operatingLicenceNumber: z.string().max(120).nullable().optional(),
  licenceIssuer: z.string().max(200).nullable().optional(),
  licenceExpiresAt: z.string().datetime().nullable().optional(),
  insuranceProvider: z.string().max(200).nullable().optional(),
  insurancePolicyNumber: z.string().max(120).nullable().optional(),
  insuranceExpiresAt: z.string().datetime().nullable().optional(),
  requestedServiceTypes: z.array(z.string().max(60)).min(1).max(10),
  coverageCountries: z.array(z.string().trim().length(2)).max(50).optional(),
  coverageStates: z.array(z.string().max(100)).max(100).optional(),
  coverageCities: z.array(z.string().max(100)).max(200).optional(),
  applicationData: z.record(z.string(), z.unknown()).optional(),
});

const documentSchema = z.object({
  documentType: z.string().max(40),
  title: z.string().min(2).max(200),
  documentUrl: z.string().min(1).max(1000),
  documentNumber: z.string().max(120).nullable().optional(),
  issuer: z.string().max(200).nullable().optional(),
  subjectName: z.string().max(200).nullable().optional(),
  issuedAt: z.string().datetime().nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
});

const detailSchema = z.object({
  serviceType: z.string().max(60),
  countryCode: z.string().trim().length(2),
  armed: z.boolean().optional(),
  minPersonnel: z.number().int().min(1).max(5000).optional(),
  maxPersonnel: z.number().int().min(1).max(5000).nullable().optional(),
  coverageStates: z.array(z.string().max(100)).max(100).optional(),
  coverageCities: z.array(z.string().max(100)).max(200).optional(),
  depositPercent: z.number().int().min(0).max(100).optional(),
  cancellationPolicy: z.string().max(2000).nullable().optional(),
  qualifications: z.array(z.string().max(100)).max(30).optional(),
});

export async function myVerification(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.getMyVerification(actor(req).id));
  } catch (error) { next(error); }
}

export async function apply(req: Request, res: Response, next: NextFunction) {
  try {
    const input = applicationSchema.parse(req.body);
    successResponse(res, await service.applyForVerification(actor(req).id, input));
  } catch (error) { next(error); }
}

export async function addDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const input = documentSchema.parse(req.body);
    successResponse(res, await service.addVerificationDocument(actor(req).id, input), 201);
  } catch (error) { next(error); }
}

export async function removeDocument(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.removeVerificationDocument(actor(req).id, idParam(req.params.documentId)));
  } catch (error) { next(error); }
}

export async function upsertListingDetail(req: Request, res: Response, next: NextFunction) {
  try {
    const input = detailSchema.parse(req.body);
    successResponse(res, await service.upsertSecurityListingDetail(actor(req).id, idParam(req.params.productId), input));
  } catch (error) { next(error); }
}

export async function openRequests(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.listOpenRequestsForVendor(actor(req).id, {
      serviceType: req.query.serviceType ? String(req.query.serviceType) : undefined,
    }));
  } catch (error) { next(error); }
}

export async function myQuotes(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.listMyQuotes(actor(req).id));
  } catch (error) { next(error); }
}

const quoteSchema = z.object({
  productId: z.number().int().positive(),
  totalPrice: z.number().positive().max(1_000_000_000),
  depositAmount: z.number().min(0).max(1_000_000_000).optional(),
  currency: z.string().length(3).optional(),
  personnelCount: z.number().int().min(1).max(5000),
  terms: z.string().max(4000).optional(),
  cancellationPolicy: z.string().max(2000).optional(),
  notes: z.string().max(4000).optional(),
  validUntil: z.string().datetime().optional(),
});

export async function submitQuote(req: Request, res: Response, next: NextFunction) {
  try {
    const input = quoteSchema.parse(req.body);
    successResponse(res, await service.submitQuote(actor(req).id, idParam(req.params.requestId), input), 201);
  } catch (error) { next(error); }
}

export async function withdrawQuote(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.withdrawQuote(actor(req).id, idParam(req.params.quoteId)));
  } catch (error) { next(error); }
}

/* -------------------------------------------------------------- customer */

const requestSchema = z.object({
  serviceType: z.string().max(60),
  title: z.string().min(3).max(200),
  description: z.string().max(8000).optional(),
  personnelCount: z.number().int().min(1).max(5000),
  arrangement: z.enum(['ONE_TIME', 'DAILY', 'WEEKLY', 'RECURRING']).optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  timezone: z.string().max(60).optional(),
  countryCode: z.string().trim().length(2),
  stateName: z.string().max(100).optional(),
  cityName: z.string().max(100).optional(),
  areaName: z.string().max(150).optional(),
  serviceAddress: z.string().max(500).optional(),
  budgetAmount: z.number().positive().max(1_000_000_000).optional(),
  budgetCurrency: z.string().length(3).optional(),
  requiredQualifications: z.array(z.string().max(100)).max(30).optional(),
  armedRequested: z.boolean().optional(),
  targetVendorId: z.number().int().positive().optional(),
  targetProductId: z.number().int().positive().optional(),
});

export async function createRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const input = requestSchema.parse(req.body);
    const key = req.header('Idempotency-Key') ?? undefined;
    successResponse(res, await service.createHireRequest(actor(req).id, input, key), 201);
  } catch (error) { next(error); }
}

export async function myRequests(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.listMyRequests(actor(req).id));
  } catch (error) { next(error); }
}

export async function getRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const who = actor(req);
    successResponse(res, await service.getRequestForViewer(idParam(req.params.requestId), { viewerId: who.id, viewerRole: who.role }));
  } catch (error) { next(error); }
}

export async function cancelRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ reason: z.string().max(500).optional() }).parse(req.body ?? {});
    successResponse(res, await service.cancelRequest(actor(req).id, idParam(req.params.requestId), body.reason));
  } catch (error) { next(error); }
}

export async function rejectQuote(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.rejectQuote(actor(req).id, idParam(req.params.quoteId)));
  } catch (error) { next(error); }
}

export async function acceptQuote(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ paymentMethod: z.string().max(30).optional() }).parse(req.body ?? {});
    successResponse(res, await service.acceptQuote(actor(req).id, idParam(req.params.quoteId), body), 201);
  } catch (error) { next(error); }
}

/* ------------------------------------------------------------ assignments */

export async function myAssignments(req: Request, res: Response, next: NextFunction) {
  try {
    const who = actor(req);
    successResponse(res, await service.listMyAssignments(who.id, who.role));
  } catch (error) { next(error); }
}

export async function startAssignment(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({
      assignedPersonnel: z.array(z.object({
        name: z.string().min(1).max(150),
        licenceNumber: z.string().max(120).optional(),
      })).max(500).optional(),
    }).parse(req.body ?? {});
    successResponse(res, await service.vendorStartAssignment(actor(req).id, idParam(req.params.assignmentId), body));
  } catch (error) { next(error); }
}

export async function claimCompletion(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ note: z.string().max(1000).optional() }).parse(req.body ?? {});
    successResponse(res, await service.claimAssignmentCompletion(actor(req).id, idParam(req.params.assignmentId), body.note));
  } catch (error) { next(error); }
}

export async function rejectClaim(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ reason: z.string().max(1000).optional() }).parse(req.body ?? {});
    successResponse(res, await service.rejectCompletionClaim(actor(req).id, idParam(req.params.assignmentId), body.reason));
  } catch (error) { next(error); }
}

export async function confirmCompletion(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ note: z.string().max(1000).optional() }).parse(req.body ?? {});
    successResponse(res, await service.confirmAssignmentCompletion(actor(req), idParam(req.params.assignmentId), body.note));
  } catch (error) { next(error); }
}

export async function cancelAssignment(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ reason: z.string().max(1000).optional() }).parse(req.body ?? {});
    successResponse(res, await service.cancelAssignment(actor(req), idParam(req.params.assignmentId), body.reason));
  } catch (error) { next(error); }
}

export async function disputeAssignment(req: Request, res: Response, next: NextFunction) {
  try {
    const body = z.object({ reason: z.string().min(3).max(500), details: z.string().max(4000).optional() }).parse(req.body ?? {});
    successResponse(res, await service.openAssignmentDispute(actor(req), idParam(req.params.assignmentId), body.reason, body.details), 201);
  } catch (error) { next(error); }
}

/* ---------------------------------------------------------------- reports */

const reportSchema = z.object({
  vendorId: z.number().int().positive(),
  assignmentId: z.number().int().positive().optional(),
  requestId: z.number().int().positive().optional(),
  category: z.enum(['MISCONDUCT', 'UNLICENSED', 'SAFETY', 'FRAUD', 'OTHER']).optional(),
  description: z.string().min(5).max(8000),
});

export async function reportProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const input = reportSchema.parse(req.body);
    successResponse(res, await service.reportSecurityProvider(actor(req).id, input), 201);
  } catch (error) { next(error); }
}

/* ------------------------------------------------------------------ admin */

const policySchema = z.object({
  countryCode: z.string().trim().length(2),
  isEnabled: z.boolean().optional(),
  regulatorName: z.string().max(200).nullable().optional(),
  regulatoryNote: z.string().max(4000).nullable().optional(),
  enabledServiceTypes: z.array(z.string().max(60)).max(10).optional(),
  prohibitedServiceTypes: z.array(z.string().max(60)).max(10).optional(),
  allowIndividualProviders: z.boolean().optional(),
  armedServicesEnabled: z.boolean().optional(),
  requireBusinessRegistration: z.boolean().optional(),
  requireOperatingLicence: z.boolean().optional(),
  requireInsurance: z.boolean().optional(),
  requireGuardLicences: z.boolean().optional(),
  requiredDocumentTypes: z.array(z.string().max(40)).max(10).optional(),
  reverificationIntervalDays: z.number().int().min(30).max(1825).optional(),
  cancellationFreeHours: z.number().int().min(0).max(720).optional(),
  maxPersonnelPerRequest: z.number().int().min(1).max(5000).optional(),
  verificationLimitations: z.string().max(4000).nullable().optional(),
});

export async function adminPolicies(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.listSecurityPolicies());
  } catch (error) { next(error); }
}

export async function adminUpsertPolicy(req: Request, res: Response, next: NextFunction) {
  try {
    const input = policySchema.parse(req.body);
    successResponse(res, await service.upsertSecurityPolicy(actor(req).id, input));
  } catch (error) { next(error); }
}

export async function adminVerifications(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.listVerificationsForAdmin({
      status: req.query.status ? String(req.query.status) : undefined,
      countryCode: req.query.country ? String(req.query.country) : undefined,
    }));
  } catch (error) { next(error); }
}

export async function adminVerification(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.getVerificationForAdmin(idParam(req.params.vendorId)));
  } catch (error) { next(error); }
}

const reviewSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT', 'SUSPEND', 'REINSTATE', 'REVOKE', 'REQUEST_CHANGES']),
  note: z.string().max(2000).optional(),
  approvedServiceTypes: z.array(z.string().max(60)).max(10).optional(),
  verificationMethod: z.enum(['MANUAL_DOCUMENT_REVIEW', 'OFFICIAL_REGISTRY']).optional(),
  verificationLimitations: z.string().max(4000).nullable().optional(),
  armedAuthorised: z.boolean().optional(),
});

export async function adminReviewVerification(req: Request, res: Response, next: NextFunction) {
  try {
    const input = reviewSchema.parse(req.body);
    successResponse(res, await service.adminReviewVerification(actor(req).id, idParam(req.params.vendorId), input));
  } catch (error) { next(error); }
}

export async function adminReviewDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({ decision: z.enum(['APPROVE', 'REJECT']), note: z.string().max(2000).optional() }).parse(req.body);
    successResponse(res, await service.adminReviewDocument(actor(req).id, idParam(req.params.documentId), input));
  } catch (error) { next(error); }
}

export async function adminExpireSweep(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.expireSecurityVerifications());
  } catch (error) { next(error); }
}

export async function adminAssignments(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.listAssignmentsForAdmin({ status: req.query.status ? String(req.query.status) : undefined }));
  } catch (error) { next(error); }
}

export async function adminRequests(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.listRequestsForAdmin({ status: req.query.status ? String(req.query.status) : undefined }));
  } catch (error) { next(error); }
}

export async function adminReports(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.listSecurityReports({
      status: req.query.status ? String(req.query.status) : undefined,
      vendorId: req.query.vendorId ? Number(req.query.vendorId) : undefined,
    }));
  } catch (error) { next(error); }
}

export async function adminResolveReport(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({
      status: z.enum(['UNDER_REVIEW', 'RESOLVED', 'DISMISSED']),
      note: z.string().max(2000).optional(),
      suspendVendor: z.boolean().optional(),
    }).parse(req.body);
    successResponse(res, await service.resolveSecurityReport(actor(req).id, idParam(req.params.reportId), input));
  } catch (error) { next(error); }
}

export async function adminAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await service.securityHireAnalytics());
  } catch (error) { next(error); }
}
