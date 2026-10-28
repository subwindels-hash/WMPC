import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { successResponse } from '../utils/response.js';
import * as sms from '../services/sms/sms.service.js';
import * as admin from '../services/sms/smsAdmin.service.js';
import { calculateSmsSegments, normalizeRecipients } from '../services/sms/smsRules.js';

const campaignSchema = z.object({
  senderId: z.number().int().positive(), body: z.string().min(1).max(1600),
  recipients: z.array(z.string().min(1).max(40)).min(1).max(500),
  messageType: z.enum(['TRANSACTIONAL', 'PROMOTIONAL', 'OTP']),
  scheduledAt: z.string().datetime({ offset: true }).optional(),
});
const submitSchema = campaignSchema.extend({ expectedTotalKobo: z.number().int().positive() });
const contactSchema = z.object({ contacts: z.array(z.object({ phone: z.string().min(1).max(40), name: z.string().max(120).optional(), consentSource: z.string().max(500).optional() })).min(1).max(500) });
const id = (req: Request): number => {
  const value = Number(req.params.id);
  if (!Number.isSafeInteger(value) || value <= 0) throw createError(400, 'SMS_INVALID_ID', 'Invalid resource ID');
  return value;
};
const user = (req: Request): number => {
  const value = req.user?.userId ?? req.developer?.userId;
  if (!value) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return value;
};
function requireProduction(req: Request): void {
  if (req.developer && req.developer.environment !== 'PRODUCTION') {
    throw createError(403, 'SMS_SANDBOX_NO_DELIVERY', 'Sandbox credentials cannot access production balances or submit real messages. Use the sandbox validation endpoint.');
  }
}
const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction): void => { void fn(req, res).catch(next); };

export const account = wrap(async (req, res) => { requireProduction(req); successResponse(res, await sms.getSmsAccount(user(req))); });
export const requestAccount = wrap(async (req, res) => { requireProduction(req); successResponse(res, await sms.requestSmsAccount(user(req))); });
export const balance = wrap(async (req, res) => { requireProduction(req); successResponse(res, await sms.getSmsBalance(user(req))); });
export const quote = wrap(async (req, res) => { requireProduction(req); successResponse(res, await sms.quoteSmsCampaign(user(req), campaignSchema.parse(req.body))); });
export const submit = wrap(async (req, res) => {
  requireProduction(req);
  const { expectedTotalKobo, ...payload } = submitSchema.parse(req.body);
  const result = await sms.submitSmsCampaign(user(req), payload, String(req.headers['idempotency-key'] ?? ''), expectedTotalKobo);
  successResponse(res, result, result.replayed ? 200 : 201);
});
export const campaigns = wrap(async (req, res) => { requireProduction(req); successResponse(res, await sms.listSmsCampaigns(user(req))); });
export const lookupCampaign = wrap(async (req, res) => {
  requireProduction(req);
  res.setHeader('Cache-Control', 'no-store');
  successResponse(res, await sms.lookupSmsCampaign(user(req), String(req.headers['idempotency-key'] ?? '')));
});
export const campaign = wrap(async (req, res) => { requireProduction(req); successResponse(res, await sms.getSmsCampaign(user(req), id(req))); });
export const message = wrap(async (req, res) => { requireProduction(req); successResponse(res, await sms.getSmsMessage(user(req), id(req))); });
export const cancel = wrap(async (req, res) => { requireProduction(req); successResponse(res, await sms.cancelQueuedSmsCampaign(user(req), id(req))); });
export const senders = wrap(async (req, res) => { requireProduction(req); successResponse(res, await sms.listSmsSenders(user(req))); });
export const requestSender = wrap(async (req, res) => {
  requireProduction(req); const data = z.object({ name: z.string().min(1).max(11) }).parse(req.body);
  successResponse(res, await sms.requestSmsSender(user(req), data.name), 201);
});
export const contacts = wrap(async (req, res) => { requireProduction(req); successResponse(res, await sms.listSmsContacts(user(req))); });
export const saveContacts = wrap(async (req, res) => { requireProduction(req); const data = contactSchema.parse(req.body); successResponse(res, await sms.saveSmsContacts(user(req), data.contacts)); });
export const optOut = wrap(async (req, res) => { requireProduction(req); const data = z.object({ phone: z.string().min(1).max(40) }).parse(req.body); successResponse(res, await sms.optOutSmsContact(user(req), data.phone)); });
export const transactions = wrap(async (req, res) => { requireProduction(req); successResponse(res, await sms.listSmsTransactions(user(req))); });

/** Explicit validation-only sandbox: no message, balance mutation or delivery result. */
export const sandboxValidate = wrap(async (req, res) => {
  if (req.developer?.environment !== 'SANDBOX') throw createError(403, 'SMS_SANDBOX_ONLY', 'Use a sandbox API key for validation-only mode');
  const data = z.object({ body: z.string().min(1).max(1600), recipients: z.array(z.string().min(1).max(40)).min(1).max(500) }).parse(req.body);
  const parts = calculateSmsSegments(data.body);
  const recipients = normalizeRecipients(data.recipients);
  successResponse(res, { environment: 'SANDBOX', submitted: false, deliveryStatus: 'NOT_SENT',
    recipientCount: recipients.recipients.length, duplicatesRemoved: recipients.duplicates,
    encoding: parts.encoding, characterUnits: parts.units, segmentsPerRecipient: parts.segments,
    totalSegments: parts.segments * recipients.recipients.length });
});

export const providerConfig = wrap(async (_req, res) => successResponse(res, await admin.getSmsProviderConfig()));
export const saveProvider = wrap(async (req, res) => {
  const input = z.object({ apiUrl: z.string().url().optional(), apiKey: z.string().min(1).max(1024).optional(), enabled: z.boolean().optional(),
    agreementReference: z.string().max(500).optional(), timeoutMs: z.number().int().min(1000).max(60000).optional() }).parse(req.body);
  successResponse(res, await admin.saveSmsProviderConfig(user(req), input));
});
export const prices = wrap(async (_req, res) => successResponse(res, await admin.listSmsPrices()));
export const createPrice = wrap(async (req, res) => {
  const input = z.object({ messageType: z.enum(['TRANSACTIONAL', 'PROMOTIONAL', 'OTP']), userId: z.number().int().positive().optional(),
    minMonthlySegments: z.number().int().nonnegative(), retailKobo: z.number().int().positive(), wholesaleKobo: z.number().int().positive(), costReference: z.string().min(10).max(500),
    allowBelowCost: z.boolean().optional(), reason: z.string().max(1000).optional() }).parse(req.body);
  successResponse(res, await admin.createSmsPriceRule(user(req), input), 201);
});
export const deactivatePrice = wrap(async (req, res) => successResponse(res, await admin.deactivateSmsPrice(user(req), id(req))));
export const accountReviews = wrap(async (req, res) => successResponse(res, await admin.listSmsAccountReviews(user(req))));
export const reviewAccount = wrap(async (req, res) => {
  const input = z.object({ status: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED']), evidence: z.string().min(10).max(500) }).parse(req.body);
  successResponse(res, await admin.reviewSmsAccount(user(req), id(req), input.status, input.evidence));
});
export const approvals = wrap(async (req, res) => successResponse(res, await admin.listSenderApprovals(user(req))));
export const reviewSender = wrap(async (req, res) => {
  const input = z.object({ status: z.enum(['APPROVED', 'REJECTED']), evidence: z.string().min(10).max(1000) }).parse(req.body);
  successResponse(res, await admin.reviewSender(user(req), id(req), input.status, input.evidence));
});
export const operations = wrap(async (req, res) => successResponse(res, await admin.smsOperationsSummary(user(req))));
export const financeEstimate = wrap(async (_req, res) => successResponse(res, await admin.smsFinancialEstimate()));
export const issues = wrap(async (req, res) => successResponse(res, await admin.listSmsIssues(user(req))));
export const refund = wrap(async (req, res) => {
  const input = z.object({ evidence: z.string().min(20).max(1000), providerConfirmedUnbilled: z.literal(true) }).parse(req.body);
  successResponse(res, await admin.refundSmsWithProviderEvidence(user(req), id(req), input.evidence, input.providerConfirmedUnbilled));
});
