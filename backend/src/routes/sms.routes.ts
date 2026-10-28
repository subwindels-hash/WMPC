import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as c from '../controllers/sms.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { requireDeveloperApi } from '../middleware/developerApiAuth.middleware.js';

// Additional per-account burst limit. Daily recipient quotas are persisted in PG;
// this process-local limit should be replaced with a shared store for replicas.
const sendLimiter = rateLimit({ windowMs: 60_000, max: 10, standardHeaders: true, legacyHeaders: false,
  keyGenerator: (req) => `sms:${req.user?.userId ?? req.developer?.userId ?? 'unknown'}`,
  message: { success: false, error: { code: 'SMS_RATE_LIMIT', message: 'Too many SMS submissions; try again later' } },
});

const customer = Router();
customer.use(authenticate);
customer.get('/account', c.account);
customer.post('/account', c.requestAccount);
customer.get('/balance', c.balance);
customer.post('/quote', c.quote);
customer.post('/campaigns', sendLimiter, c.submit);
customer.get('/campaigns', c.campaigns);
customer.get('/campaigns/lookup', c.lookupCampaign);
customer.get('/campaigns/:id', c.campaign);
customer.post('/campaigns/:id/cancel', c.cancel);
customer.get('/messages/:id', c.message);
customer.get('/sender-ids', c.senders);
customer.post('/sender-ids', c.requestSender);
customer.get('/contacts', c.contacts);
customer.post('/contacts', c.saveContacts);
customer.post('/contacts/opt-out', c.optOut);
customer.get('/transactions', c.transactions);
customer.get('/admin/provider', requireRoles('SUPER_ADMIN'), c.providerConfig);
customer.put('/admin/provider', requireRoles('SUPER_ADMIN'), c.saveProvider);
customer.get('/admin/prices', requireRoles('SUPER_ADMIN'), c.prices);
customer.post('/admin/prices', requireRoles('SUPER_ADMIN'), c.createPrice);
customer.post('/admin/prices/:id/deactivate', requireRoles('SUPER_ADMIN'), c.deactivatePrice);
customer.get('/admin/accounts', requireRoles('ADMIN', 'SUPER_ADMIN'), c.accountReviews);
customer.post('/admin/accounts/:id/review', requireRoles('ADMIN', 'SUPER_ADMIN'), c.reviewAccount);
customer.get('/admin/sender-ids', requireRoles('ADMIN', 'SUPER_ADMIN'), c.approvals);
customer.post('/admin/sender-ids/:id/review', requireRoles('ADMIN', 'SUPER_ADMIN'), c.reviewSender);
customer.get('/admin/operations', requireRoles('ADMIN', 'SUPER_ADMIN'), c.operations);
customer.get('/admin/finance-estimate', requireRoles('SUPER_ADMIN'), c.financeEstimate);
customer.get('/admin/issues', requireRoles('ADMIN', 'SUPER_ADMIN'), c.issues);
customer.post('/admin/messages/:id/refund', requireRoles('SUPER_ADMIN'), c.refund);

const developer = Router();
developer.post('/sandbox/validate', requireDeveloperApi('sms:read'), c.sandboxValidate);
developer.get('/account', requireDeveloperApi('sms:read'), c.account);
developer.post('/account', requireDeveloperApi('sms:write'), c.requestAccount);
developer.get('/balance', requireDeveloperApi('sms:read'), c.balance);
developer.post('/quote', requireDeveloperApi('sms:read'), c.quote);
developer.post('/messages', requireDeveloperApi('sms:write'), sendLimiter, c.submit);
developer.get('/messages/:id', requireDeveloperApi('sms:read'), c.message);
developer.get('/campaigns', requireDeveloperApi('sms:read'), c.campaigns);
developer.get('/campaigns/lookup', requireDeveloperApi('sms:read'), c.lookupCampaign);
developer.get('/campaigns/:id', requireDeveloperApi('sms:read'), c.campaign);
developer.post('/campaigns/:id/cancel', requireDeveloperApi('sms:write'), c.cancel);
developer.get('/sender-ids', requireDeveloperApi('sms:read'), c.senders);
developer.post('/sender-ids', requireDeveloperApi('sms:write'), c.requestSender);
developer.get('/contacts', requireDeveloperApi('sms:read'), c.contacts);
developer.post('/contacts', requireDeveloperApi('sms:write'), c.saveContacts);
developer.post('/contacts/opt-out', requireDeveloperApi('sms:write'), c.optOut);
developer.get('/transactions', requireDeveloperApi('sms:read'), c.transactions);

export { customer as smsRoutes, developer as smsDeveloperRoutes };
