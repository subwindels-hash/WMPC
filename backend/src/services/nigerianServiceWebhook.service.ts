import { withTenantId } from '../config/database.js';
import crypto from 'node:crypto';
import { createError } from '../middleware/errorHandler.js';
import { ingestWebhook, markWebhookProcessed } from './paymentIntentEngine.service.js';
import { applyProviderWebhookResult, redactProviderPayload } from './nigerianService.service.js';
import { getTwilioFullConfig } from './nigeria-providers/twilio.config.js';
import { normalizeTwilioResponse } from './nigeria-providers/twilio.provider.js';
import { getVonageFullConfig } from './nigeria-providers/vonage.config.js';
import { getTruphoneFullConfig } from './nigeria-providers/truphone.config.js';
import { normalizeTruphoneOrder, type OneGlobalResponse } from './nigeria-providers/truphone.provider.js';
import type { ProviderResult } from './nigeria-providers/types.js';

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left); const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function expectedTwilioSignature(authToken: string, webhookUrl: string, params: Record<string, string>): string {
  let signed = webhookUrl;
  for (const key of Object.keys(params).sort()) signed += `${key}${params[key]}`;
  return crypto.createHmac('sha1', authToken).update(signed).digest('base64');
}

export function verifyTwilioSignature(input: { authToken: string; webhookUrl: string; params: Record<string, string>; signature?: string }): boolean {
  if (!input.signature) return false;
  return safeEqual(expectedTwilioSignature(input.authToken, input.webhookUrl, input.params), input.signature);
}

interface VerifiedJwt { header: Record<string, unknown>; claims: Record<string, unknown> }
export function verifyVonageWebhookJwt(token: string, secret: string, rawBody: string, expectedApiKey: string, now = new Date()): VerifiedJwt {
  const parts = token.split('.');
  if (parts.length !== 3) throw createError(401, 'INVALID_VONAGE_WEBHOOK_JWT', 'Malformed Vonage webhook JWT');
  let header: Record<string, unknown>; let claims: Record<string, unknown>;
  try { header = JSON.parse(Buffer.from(parts[0], 'base64url').toString()) as Record<string, unknown>; claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString()) as Record<string, unknown>; }
  catch { throw createError(401, 'INVALID_VONAGE_WEBHOOK_JWT', 'Unreadable Vonage webhook JWT'); }
  if (header.alg !== 'HS256') throw createError(401, 'INVALID_VONAGE_WEBHOOK_ALGORITHM', 'Vonage webhook JWT must use HS256');
  const expected = crypto.createHmac('sha256', secret).update(`${parts[0]}.${parts[1]}`).digest('base64url');
  if (!safeEqual(expected, parts[2])) throw createError(401, 'INVALID_VONAGE_WEBHOOK_SIGNATURE', 'Invalid Vonage webhook signature');
  const nowSeconds = Math.floor(now.getTime() / 1000); const exp = Number(claims.exp ?? 0); const iat = Number(claims.iat ?? 0);
  if ((exp && exp < nowSeconds - 30) || !iat || Math.abs(nowSeconds - iat) > 15 * 60) throw createError(401, 'STALE_VONAGE_WEBHOOK', 'Vonage webhook JWT is expired or stale');
  if (String(claims.api_key ?? '') !== expectedApiKey) throw createError(401, 'VONAGE_API_KEY_MISMATCH', 'Vonage webhook API key mismatch');
  if (claims.payload_hash) {
    const actualHash = crypto.createHash('sha256').update(rawBody).digest('hex');
    if (!safeEqual(actualHash, String(claims.payload_hash))) throw createError(401, 'VONAGE_PAYLOAD_HASH_MISMATCH', 'Vonage webhook payload was modified');
  }
  return { header, claims };
}

export function verifyBasicWebhook(authorization: string | undefined, username: string, password: string): boolean {
  if (!authorization?.startsWith('Basic ')) return false;
  return safeEqual(authorization, `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`);
}

function formParams(rawBody: string): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, value] of new URLSearchParams(rawBody)) params[key] = value;
  return params;
}

async function recordAndApply(input: { provider: string; eventId: string; eventType: string; payload: Record<string, unknown>; externalRef: string; result: ProviderResult }) {
  let inbound;
  try {
    inbound = await ingestWebhook({
      provider: input.provider,
      eventId: input.eventId,
      eventType: input.eventType,
      signatureValid: true,
      payload: (redactProviderPayload(input.payload) ?? {}) as Record<string, unknown>,
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'DUPLICATE_WEBHOOK') return { handled: false, duplicate: true, eventId: input.eventId };
    throw error;
  }
  try {
    const order = await applyProviderWebhookResult(input.provider, input.externalRef, input.result, `authenticated_${input.provider.toLowerCase()}_webhook`);
    await markWebhookProcessed(inbound.id);
    return { handled: true, duplicate: false, eventId: input.eventId, order };
  } catch (error) {
    if ((error as { code?: string }).code === 'SERVICE_ORDER_NOT_FOUND') {
      await markWebhookProcessed(inbound.id);
      return { handled: true, duplicate: false, eventId: input.eventId, stateChange: false, reason: 'unknown service reference recorded for reconciliation' };
    }
    throw error;
  }
}

export async function processTwilioServiceWebhook(input: { rawBody: string; signature?: string }) {
  const config = await getTwilioFullConfig();
  if (!config.enabled || !config.authToken || !config.webhookUrl) throw createError(503, 'TWILIO_WEBHOOK_NOT_CONFIGURED', 'Twilio webhook URL/Auth Token is not configured');
  const params = formParams(input.rawBody);
  if (!verifyTwilioSignature({ authToken: config.authToken, webhookUrl: config.webhookUrl, params, signature: input.signature })) throw createError(401, 'INVALID_TWILIO_WEBHOOK_SIGNATURE', 'Invalid Twilio webhook signature');
  const externalRef = params.MessageSid ?? params.CallSid;
  const status = params.MessageStatus ?? params.SmsStatus ?? params.CallStatus;
  if (!externalRef || !status) throw createError(400, 'INVALID_TWILIO_WEBHOOK', 'Twilio callback requires resource SID and status');
  const result = normalizeTwilioResponse({ sid: externalRef, status, error_code: params.ErrorCode, error_message: params.ErrorMessage }, externalRef);
  return recordAndApply({ provider: 'TWILIO', eventId: `twilio:${externalRef}:${status}`, eventType: `twilio.${status}`, payload: params, externalRef, result });
}

function vonageResult(payload: Record<string, unknown>, externalRef: string): ProviderResult {
  const status = String(payload.status ?? payload.call_status ?? '').toLowerCase();
  if (['completed', 'delivered'].includes(status)) return { status: 'SUCCESS', externalRef, message: `Vonage ${status}`, raw: payload };
  if (['failed', 'rejected', 'cancelled', 'canceled', 'busy', 'timeout', 'unanswered', 'undeliverable'].includes(status)) return { status: 'FAILED', externalRef, message: `Vonage ${status}`, raw: payload };
  return { status: 'PROCESSING', externalRef, message: `Vonage ${status || 'processing'}`, raw: payload };
}

export async function processVonageServiceWebhook(input: { rawBody: string; authorization?: string }) {
  const config = await getVonageFullConfig();
  if (!config.enabled || !config.signatureSecret || !config.apiKey) throw createError(503, 'VONAGE_WEBHOOK_NOT_CONFIGURED', 'Vonage signed webhook secret is not configured');
  const token = input.authorization?.replace(/^Bearer\s+/i, '') ?? '';
  const verified = verifyVonageWebhookJwt(token, config.signatureSecret, input.rawBody, config.apiKey);
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(input.rawBody) as Record<string, unknown>; } catch { throw createError(400, 'INVALID_VONAGE_WEBHOOK', 'Vonage webhook body must be JSON'); }
  const externalRef = String(payload.uuid ?? payload.request_id ?? payload.message_uuid ?? '');
  const status = String(payload.status ?? payload.call_status ?? 'unknown');
  if (!externalRef) throw createError(400, 'INVALID_VONAGE_WEBHOOK', 'Vonage callback has no provider resource id');
  const eventId = `vonage:${String(verified.claims.jti ?? `${externalRef}:${status}`)}`;
  return recordAndApply({ provider: 'VONAGE', eventId, eventType: `vonage.${status}`, payload, externalRef, result: vonageResult(payload, externalRef) });
}

export async function processTruphoneServiceWebhook(input: { rawBody: string; authorization?: string }) {
  const config = await getTruphoneFullConfig();
  if (!config.enabled || !config.webhookUsername || !config.webhookPassword) throw createError(503, 'ONEGLOBAL_WEBHOOK_NOT_CONFIGURED', '1GLOBAL webhook Basic credentials are not configured');
  if (!verifyBasicWebhook(input.authorization, config.webhookUsername, config.webhookPassword)) throw createError(401, 'INVALID_ONEGLOBAL_WEBHOOK_AUTH', 'Invalid 1GLOBAL webhook credentials');
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(input.rawBody) as Record<string, unknown>; } catch { throw createError(400, 'INVALID_ONEGLOBAL_WEBHOOK', '1GLOBAL webhook body must be JSON'); }
  const providerEventId = String(payload.id ?? ''); const eventType = String(payload.type ?? 'unknown'); const orderPayload = (payload.data as Record<string, unknown> | undefined)?.order as OneGlobalResponse | undefined;
  const externalRef = String(orderPayload?.id ?? '');
  if (!providerEventId || !externalRef) throw createError(400, 'INVALID_ONEGLOBAL_WEBHOOK', '1GLOBAL webhook requires event and order ids');
  return recordAndApply({ provider: 'TRUPHONE', eventId: `oneglobal:${providerEventId}`, eventType, payload, externalRef, result: normalizeTruphoneOrder(orderPayload!, externalRef) });
}
