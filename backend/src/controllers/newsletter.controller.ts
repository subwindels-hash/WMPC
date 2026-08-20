import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import { successResponse } from '../utils/response.js';
import * as service from '../services/newsletter.service.js';

const blockSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hero'), heading: z.string().min(1).max(160), text: z.string().max(1000).optional(), imageUrl: z.string().max(500).optional() }),
  z.object({ type: z.literal('text'), heading: z.string().max(160).optional(), text: z.string().min(1).max(5000) }),
  z.object({ type: z.literal('image'), imageUrl: z.string().min(1).max(500), alt: z.string().max(200).optional() }),
  z.object({ type: z.literal('button'), label: z.string().min(1).max(80), url: z.string().min(1).max(500) }),
  z.object({ type: z.literal('divider') }),
  z.object({ type: z.literal('footer'), text: z.string().max(1000).optional() }),
]);
const designSchema = z.object({ name: z.string().min(1).max(120), subject: z.string().min(1).max(200), preheader: z.string().max(200).optional(), description: z.string().max(500).optional(), blocks: z.array(blockSchema).min(1).max(50) });
const campaignSchema = z.object({ name: z.string().min(1).max(120), templateName: z.string().min(1), audience: z.enum(['ALL', 'CUSTOMERS', 'VENDORS']), scheduledAt: z.string().datetime().optional() });

function userId(req: Request): number { if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required'); return req.user.userId; }
export async function getSubscription(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await service.subscriptionStatus(userId(req))); } catch (e) { next(e); } }
export async function setSubscription(req: Request, res: Response, next: NextFunction) { try { const { subscribed } = z.object({ subscribed: z.boolean() }).parse(req.body); successResponse(res, await service.setSubscription(userId(req), subscribed)); } catch (e) { next(e); } }
export async function listTemplates(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, await service.listTemplates()); } catch (e) { next(e); } }
export async function saveTemplate(req: Request, res: Response, next: NextFunction) { try { const design = designSchema.parse(req.body); successResponse(res, await service.saveTemplate(userId(req), design, req.params.name || undefined), req.params.name ? 200 : 201); } catch (e) { next(e); } }
export async function deleteTemplate(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await service.deleteTemplate(req.params.name)); } catch (e) { next(e); } }
export async function preview(req: Request, res: Response, next: NextFunction) { try { const design = designSchema.parse(req.body); successResponse(res, { html: service.renderNewsletter(design), text: service.plainTextFromHtml(service.renderNewsletter(design)) }); } catch (e) { next(e); } }
export async function subscribers(req: Request, res: Response, next: NextFunction) { try { const audience = z.enum(['ALL', 'CUSTOMERS', 'VENDORS']).catch('ALL').parse(req.query.audience); successResponse(res, await service.subscriberSummary(audience)); } catch (e) { next(e); } }
export async function createCampaign(req: Request, res: Response, next: NextFunction) { try { const input = campaignSchema.parse(req.body); successResponse(res, await service.createNewsletterCampaign(userId(req), { ...input, scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : undefined }), 201); } catch (e) { next(e); } }
export async function sendCampaign(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await service.sendNewsletterCampaign(Number(req.params.id))); } catch (e) { next(e); } }
