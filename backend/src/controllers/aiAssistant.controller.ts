import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as assistant from '../services/aiPlatformAssistant.service.js';
import { answerBarcodeScan, answerImageSearch, assistantModalities, transcribeForAssistant } from '../services/assistantMultimodal.service.js';
import type { AssistantModalityResult } from '../services/assistantMultimodal.service.js';
import { listConsents, upsertConsent } from '../services/consentPrivacy.service.js';
import { personalizationAllowed } from '../services/assistantPersonalization.js';
import { approveAction } from '../services/aiAgent.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { env } from '../config/env.js';

const contextSchema = z.object({
  // `null` is accepted for every context field: clients that serialise an
  // unknown page as null used to be rejected with 400 VALIDATION_ERROR, which
  // the chat widget renders as "search is temporarily unavailable".
  screen: z.enum(['HOME', 'SEARCH', 'SERVICE_LISTING', 'VENDOR_PROFILE', 'PRODUCT', 'ORDER_DASHBOARD', 'VENDOR_DASHBOARD', 'SUPPORT', 'ACCOUNT']).nullable().optional(),
  entityId: z.number().int().positive().nullable().optional(),
  query: z.string().max(200).nullable().optional(),
  pathname: z.string().max(300).nullable().optional(),
});

type AssistantContextInput = z.infer<typeof contextSchema>;
function serviceContext(context: AssistantContextInput | undefined): assistant.AssistantContext | undefined {
  return context ? { ...context, screen: context.screen ?? undefined } : undefined;
}

const turnSchema = z.object({
  message: z.string().min(1).max(1000),
  sessionId: z.number().int().positive().nullable().optional(),
  context: contextSchema.optional(),
});

function actor(req: Request) {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user;
}

/**
 * Conversation history is CONTEXT, not a request: an answer longer than the
 * limit used to reject the follow-up with a 400 and make the assistant look
 * broken. Entries are now generous (clients trim to 1000; older ones may not)
 * and are still capped so a request cannot be used as a payload dump.
 */
const historyEntrySchema = z.union([
  z.string().max(4000),
  z.object({
    role: z.enum(['user', 'assistant']),
    text: z.string().max(4000).optional(),
    content: z.string().max(4000).optional(),
    message: z.string().max(4000).optional(),
  }),
]);
const historySchema = z.array(historyEntrySchema).max(24).optional();

export async function turn(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const data = turnSchema.parse(req.body);
    const context = data.context ?? (req.body?.pathname ? assistant.assistantContextFromPath(String(req.body.pathname)) : undefined);
    successResponse(res, await assistant.assistantTurn({
      userId: user.userId,
      roleName: user.roleName,
      message: data.message,
      sessionId: data.sessionId ?? null,
      context: context ? { ...context, screen: context.screen ?? assistant.screenFromPathname(context.pathname) } : undefined,
    }));
  } catch (error) { next(error); }
}

export async function publicTurn(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ message: z.string().min(1).max(1000), history: historySchema, context: contextSchema.optional() }).parse(req.body);
    successResponse(res, await assistant.publicAssistantTurn(data.message, data.history, serviceContext(data.context)));
  } catch (error) { next(error); }
}

export async function sessions(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    successResponse(res, await assistant.assistantSessions(user.userId));
  } catch (error) { next(error); }
}

export async function sessionHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const sessionId = z.coerce.number().int().positive().parse(req.params.id);
    successResponse(res, await assistant.assistantSessionHistory(user.userId, sessionId));
  } catch (error) { next(error); }
}

/**
 * Explicit confirmation for a prepared EXECUTE action. The plan was stored when
 * the action was prepared; approving it runs the same authorized tools with
 * `approved=true`. Nothing is executed without this call.
 */
export async function confirm(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const sessionId = z.coerce.number().int().positive().parse(req.params.id);
    const messageId = z.coerce.number().int().positive().parse(req.params.messageId);
    successResponse(res, await approveAction(sessionId, messageId, { userId: user.userId, roleName: user.roleName }));
  } catch (error) { next(error); }
}

export async function clearHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const days = z.coerce.number().int().min(1).max(365).default(90).parse(req.query.days);
    successResponse(res, await assistant.purgeAssistantHistory({ days, userId: user.userId }));
  } catch (error) { next(error); }
}

export async function retentionPurge(req: Request, res: Response, next: NextFunction) {
  try {
    const days = z.coerce.number().int().min(1).max(365).default(90).parse(req.body?.days);
    successResponse(res, await assistant.purgeAssistantHistory({ days }));
  } catch (error) { next(error); }
}

export async function health(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await assistant.assistantHealth());
  } catch (error) { next(error); }
}

/* --------------------------------------------------------------- multimodal */

const attachmentSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('barcode'), code: z.string().min(1).max(4096), format: z.string().max(40).nullable().optional() }),
  z.object({ kind: z.literal('image'), imageBase64: z.string().min(16).max(8_000_000) }),
  z.object({ kind: z.literal('voice'), audioBase64: z.string().min(16).max(8_000_000).optional(), audioMimeType: z.string().max(120).optional(), audioFilename: z.string().max(200).optional(), language: z.string().max(20).optional(), webSpeechText: z.string().max(1000).optional() }),
  z.object({ kind: z.literal('text'), message: z.string().min(1).max(1000) }),
]);

const multimodalSchema = z.object({
  attachment: attachmentSchema,
  history: historySchema,
  context: contextSchema.optional(),
});

/** What this deployment can actually do right now (never assumed). */
export async function capabilities(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await assistantModalities()); } catch (error) { next(error); }
}

/** Fold a modality result into the SAME response shape the text turn returns. */
function modalityTurn(result: AssistantModalityResult, intent: string, query: string) {
  // Capture the typed fields during the map: spreading a
  // Record<string, unknown> row loses its index signature, so later
  // item.product_type / item.title accesses would not typecheck.
  const mapped = result.items.map(item => {
    const id = Number(item.id);
    const type = String(item.product_type ?? '').toUpperCase();
    const route = type === 'SERVICE' || type === 'BOOKING' ? 'services' : 'products';
    // Never trust a URL supplied by a modality result for a clickable action;
    // construct the route from the catalogue identifier and its entity type.
    const url = Number.isSafeInteger(id) && id > 0 ? `/${route}/${id}` : '/search';
    return { row: { ...item, url }, type, title: String(item.title ?? '') };
  });
  const services = mapped.filter(m => ['SERVICE', 'BOOKING'].includes(m.type)).map(m => m.row);
  const products = mapped.filter(m => !['SERVICE', 'BOOKING'].includes(m.type)).map(m => m.row);
  return {
    sessionId: null,
    messageId: null,
    answer: result.answer,
    intent,
    intentGroup: 'multimodal',
    permission: 'READ' as const,
    groups: { products, services, providers: [], bookings: [] },
    actions: mapped.slice(0, 3).map(m => ({ type: 'VIEW_PRODUCT', label: `View ${m.title}`, permission: 'READ' as const, requiresConfirmation: false, url: m.row.url })),
    requiresConfirmation: false,
    pendingApproval: false,
    fallbackSearch: { query, url: `/search?q=${encodeURIComponent(query)}` },
    grounding: { source: `multimodal.${result.modality}`, counts: { products: products.length, services: services.length, providers: 0 }, toolCalls: [] },
    runtime: { available: false, provider: 'NONE', model: 'deterministic' },
    ...(result.unavailable ? { unavailable: result.unavailable } : {}),
    ...(result.safetyNote ? { safetyNote: result.safetyNote } : {}),
  };
}

/**
 * Multimodal turn. Codes, photos and audio are handed to the existing search
 * services; only their real output is reported, and an unconfigured capability
 * returns its reason instead of an empty "success".
 */
export async function multimodalTurn(req: Request, res: Response, next: NextFunction) {
  try {
    const data = multimodalSchema.parse(req.body);
    const attachment = data.attachment;
    if (attachment.kind === 'barcode') {
      const result = await answerBarcodeScan(attachment.code, { format: attachment.format ?? null });
      successResponse(res, modalityTurn(result, 'barcode_scan', String(result.items[0]?.title ?? attachment.code)));
      return;
    }
    if (attachment.kind === 'image') {
      const buffer = Buffer.from(attachment.imageBase64.replace(/^data:[^;]+;base64,/, ''), 'base64');
      if (!buffer.length) throw createError(400, 'EMPTY_IMAGE', 'The image could not be decoded');
      // The AI photo control reaches the same visual matcher as the Image tab,
      // so apply the same size, magic-byte, pixel-bound and metadata-stripping
      // checks before sharp sees any untrusted upload.
      const { prepareSearchImage } = await import('../utils/searchUploads.js');
      const prepared = await prepareSearchImage(buffer, { maxBytes: env.SEARCH_IMAGE_MAX_BYTES });
      const result = await answerImageSearch(prepared.buffer);
      successResponse(res, modalityTurn(result, 'image_search', ''));
      return;
    }
    // Voice and text both end in the ordinary grounded text pipeline.
    let message: string;
    if (attachment.kind === 'voice') {
      const transcription = await transcribeForAssistant(attachment);
      if (!transcription.ok || !transcription.transcript) {
        successResponse(res, {
          ...modalityTurn({ modality: 'voice', ok: false, answer: 'I could not transcribe that recording, so I have not searched for anything. Use the microphone in the search bar (on-device recognition) or type the request instead.', items: [], ...(transcription.unavailable ? { unavailable: transcription.unavailable } : {}) }, 'voice_input', ''),
        });
        return;
      }
      message = transcription.transcript;
    } else {
      message = attachment.message;
    }
    const turn = await assistant.publicAssistantTurn(message, data.history, serviceContext(data.context));
    successResponse(res, { ...turn, transcript: message });
  } catch (error) { next(error); }
}

/* ----------------------------------------------------------- personalization */

/**
 * The user's OWN personalization control. Consent is read from (and written to)
 * the existing consent privacy centre, so there is one source of truth for what
 * the user allowed. No preference values are stored by this endpoint.
 */
export async function preferences(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const records = await listConsents(user.userId);
    const record = (records as Array<{ consent_type: string; status: string; expires_at?: Date | null; granted_at?: Date; revoked_at?: Date | null }>)
      .find(row => row.consent_type === 'ai_personalization') ?? null;
    successResponse(res, {
      consent: {
        type: 'ai_personalization',
        granted: personalizationAllowed(record),
        status: record?.status ?? 'MISSING',
        grantedAt: record?.granted_at ?? null,
        revokedAt: record?.revoked_at ?? null,
        expiresAt: record?.expires_at ?? null,
      },
      scope: 'Only your own signed-in account. Withdrawing consent stops remembered preferences in future conversations; nothing from another account is ever read.',
      persistedPreferences: [],
      limitation: 'Cross-session preference values are not stored yet: stated preferences apply to the current conversation. Storing them needs a schema-backed preference table.',
    });
  } catch (error) { next(error); }
}

export async function setPreferences(req: Request, res: Response, next: NextFunction) {
  try {
    const user = actor(req);
    const { granted } = z.object({ granted: z.boolean() }).parse(req.body);
    const records = await listConsents(user.userId);
    const existing = (records as Array<{ consent_type: string; status: string }>).find(row => row.consent_type === 'ai_personalization');
    const status = granted ? 'GRANTED' : 'REVOKED';
    if (existing?.status !== status) {
      await upsertConsent(user.userId, 'ai_personalization', status, 'user');
      successResponse(res, await Promise.resolve({ consentType: 'ai_personalization', status }));
      return;
    }
    successResponse(res, { consentType: 'ai_personalization', status: existing?.status ?? 'MISSING', unchanged: true });
  } catch (error) { next(error); }
}
