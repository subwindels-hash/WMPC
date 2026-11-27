import { buildShoppingComparison, eligibleShoppingItems, explainShoppingShortfall, composeSpecificationAnswer, shoppingControls, inventedAmounts, ungroundedStockClaims } from './assistantEvaluation.js';
import { categorySearchKey, categoryNameFromAnswer, contentReference, retrieveKnowledge, retrieveMarketplaceCategories, retrieveMarketplaceCategoryDetail, summarizeSource, retrieveNavigation, type MarketplaceCategoryDetail } from './assistantKnowledge.service.js';
import { labelForType, resolveName } from './nameResolution.service.js';
import { aliasTokens, pageIntentPreference } from './searchAlias.service.js';
import { recordZeroResultQuery } from './searchLearning.service.js';
import { answerVerifiedFact } from './marketplaceFactKnowledge.service.js';
import { answerPlatformPolicy } from './platformPolicyKnowledge.service.js';
import { buildSiteAnswer, siteLookupShape, sitePageInText, SITE_PAGES, type SiteMatch } from './siteKnowledge.service.js';
import { buildServiceAnswer, buildServiceComparisonAnswer, classifyServiceComparison } from './serviceCatalogueKnowledge.service.js';
import { executeWebsiteSearchPlan, routeWebsiteSearch, type PublicContentCard, type WebsiteSearchIntent, toPublicContentCard } from './websiteSearchRouter.js';
import { discoverWebsiteContent } from './websiteContentDiscovery.service.js';
import { understand, resolveShoppingReference, refineShoppingConstraints, replayConversationTurns, lastAssistantMessageIn, type ConversationTurn } from './assistantConversation.js';
import { applyPreferences, hasPreferences, isPreferenceStatement, parseStatedPreferences, type StatedPreferences } from './assistantPersonalization.js';
import { detectCartIntent, resolveCartTarget, targetTokens, type CartDecision } from './assistantCart.js';
import { authorizeStaffRequest, capabilityAnswer, claimsStaffAuthority, detectStaffRequest, isCapabilityQuestion, personaCapabilities, resolvePersona, type StaffRequest } from './assistantPersona.js';
import { recordAssistantTurn, recordToolError, assistantTelemetrySnapshot } from './assistantTelemetry.js';
import { rankByDelivery, composeDeliveryAnswer } from './assistantDelivery.js';
import { composeVariantAnswer, parseVariantRequest, rowsFor } from './assistantVariants.js';
import { variantOptionsFor } from './assistantVariantsQuery.js';
import { resolveDestination, deliveryRulesFor } from './assistantDeliveryQuery.js';

/** Public history may be legacy user-only strings or role-tagged turns. */
export type AssistantHistoryEntry = string | { role: 'user' | 'assistant'; text?: string; content?: string; message?: string };
/** True when the user resubmits the identical message whose search just came
 * back empty — the setup for a verbatim fallback loop. */
export function isRepeatedEmptySearch(message: string, turns: ConversationTurn[]): boolean {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const lastUser = [...turns].reverse().find(turn => turn.role === 'user');
  const lastAssistant = lastAssistantMessageIn(turns) ?? '';
  return Boolean(lastUser && normalize(lastUser.text) === normalize(message) && /couldn.t find a matching|did not find a matching/i.test(lastAssistant));
}

/**
 * A cart request from a surface with no authenticated cart (the public
 * assistant). Uses the same vocabulary as the authenticated cart handler so a
 * guest and a signed-in user never get contradictory answers to one sentence.
 */
export function isGuestCartRequest(message: string): boolean {
  const text = String(message ?? '').toLowerCase();
  if (!/\b(cart|basket|bag)\b/.test(text)) return false;
  return /\b(add|put|place|remove|delete|empty|clear|what|show|view|my|checkout|check out|total)\b/.test(text)
    || /^(my |the )?(cart|basket|bag)$/.test(text.trim());
}

export function normalizeHistory(history: AssistantHistoryEntry[] = []): ConversationTurn[] {
  return history.slice(-24).map(entry => typeof entry === 'string'
    ? { role: 'user' as const, text: entry }
    : { role: entry.role, text: String(entry.text ?? entry.content ?? entry.message ?? '') }).filter(turn => turn.text.trim().length > 0);
}
/**
 * WMPC platform AI assistant — grounded, authorized, confirmation-gated.
 *
 * This is the ONE assistant behind the existing web/mobile entry point. It does
 * not replace the search bar: every answer is produced from the same
 * authoritative search/business services the UI uses
 * (`searchDiscovery`, `professionalService`, `appointment`, `order`, `wallet`),
 * and when the local model is unavailable it degrades to a deterministic summary
 * of those results plus a normal-search fallback link.
 *
 * Permission ladder (§3): READ → RECOMMEND → PREPARE → EXECUTE → ESCALATE.
 *  • READ/RECOMMEND run automatically (read-only).
 *  • PREPARE assembles an action with no business effect.
 *  • EXECUTE happens only after the user confirms the prepared action through
 *    the existing approve endpoint (`approveAction`), which re-runs the stored
 *    plan with `approved=true`.
 *  • ESCALATE hands the request to a human support path.
 * The assistant can never move money, approve its own permissions, bypass
 * payment verification, or widen a user's access — those requests are refused
 * before any tool runs.
 */
import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext, withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getAiInferenceProvider, interpretShoppingRefinement, AiRuntimeUnavailableError } from './aiInference.service.js';
import {
  planAgentRequest,
  WMPC_AGENT_TOOLS,
  type AgentPlan,
  type PermissionTier,
} from './aiAgentRuntime.service.js';
import { createSession, listSessions, sendMessage, history as sessionHistory, appendOwnedTranscript } from './aiAgent.service.js';
import { runToolStep } from './aiAgentRuntime.service.js';
import { searchDiscovery } from './discovery.service.js';
import { detectDiscoveryIntent, parseDiscoveryFilters, type DiscoveryItem } from './discoveryIntent.js';
import { getServiceAvailability } from './professionalService.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export type AssistantScreen =
  | 'HOME'
  | 'SEARCH'
  | 'SERVICE_LISTING'
  | 'VENDOR_PROFILE'
  | 'PRODUCT'
  | 'ORDER_DASHBOARD'
  | 'VENDOR_DASHBOARD'
  | 'SUPPORT'
  | 'ACCOUNT';

export interface AssistantContext {
  screen?: AssistantScreen;
  entityId?: number | null;
  query?: string | null;
  pathname?: string | null;
}

export interface AssistantAction {
  type: 'VIEW_PRODUCT' | 'VIEW_SERVICE' | 'VIEW_PROVIDER' | 'COMPARE' | 'BOOK_SERVICE' | 'DRAFT_LISTING' | 'OPEN_SEARCH' | 'OPEN_ROUTE' | 'CONFIRM_ACTION' | 'ESCALATE';
  label: string;
  permission: PermissionTier;
  requiresConfirmation: boolean;
  url?: string;
  endpoint?: string;
  payload?: Record<string, unknown>;
}

export interface AssistantTurnResult {
  sessionId: number | null;
  messageId: number | null;
  answer: string;
  intent: string;
  intentGroup?: string;
  websiteIntent?: WebsiteSearchIntent;
  websiteIntents?: WebsiteSearchIntent[];
  contentResults?: PublicContentCard[];
  permission: PermissionTier;
  groups: {
    products: Array<Record<string, unknown>>;
    services: Array<Record<string, unknown>>;
    providers: Array<Record<string, unknown>>;
    bookings: Array<Record<string, unknown>>;
    orders?: Array<Record<string, unknown>>;
    comparison?: Array<Record<string, unknown>>;
    content?: PublicContentCard[];
  };
  actions: AssistantAction[];
  requiresConfirmation: boolean;
  pendingApproval: boolean;
  fallbackSearch: { query: string; url: string };
  grounding: { source: string; counts: Record<string, number>; toolCalls: string[] };
  runtime: { available: boolean; provider: string; model: string; error?: string };
  searchControls?: Array<{ key: string; label: string; removeCommand?: string; editCommand?: string }>;
  searchInsights?: { checked: number; expanded: boolean; incomplete?: boolean; reasons: Record<string, number> };
  blocked?: { reason: string; escalated: boolean };
}

/** Screen → existing agent context (no new session type is introduced). */
const SCREEN_CONTEXT: Record<AssistantScreen, string> = {
  HOME: 'marketplace_assistant',
  SEARCH: 'product_discovery',
  SERVICE_LISTING: 'product_discovery',
  VENDOR_PROFILE: 'product_discovery',
  PRODUCT: 'product_discovery',
  ORDER_DASHBOARD: 'order_support',
  VENDOR_DASHBOARD: 'business_analytics',
  SUPPORT: 'order_support',
  ACCOUNT: 'order_support',
};

const PATHNAME_SCREEN: Array<{ pattern: RegExp; screen: AssistantScreen }> = [
  { pattern: /^\/services\/listings\/\d+/, screen: 'SERVICE_LISTING' },
  { pattern: /^\/search/, screen: 'SEARCH' },
  { pattern: /^\/products\/\d+/, screen: 'PRODUCT' },
  { pattern: /^\/stores\/\d+/, screen: 'VENDOR_PROFILE' },
  { pattern: /^\/bookings/, screen: 'ORDER_DASHBOARD' },
  { pattern: /^\/orders/, screen: 'ORDER_DASHBOARD' },
  { pattern: /^\/vendor|^\/dashboard\/vendor/, screen: 'VENDOR_DASHBOARD' },
  { pattern: /^\/support|^\/contact/, screen: 'SUPPORT' },
  { pattern: /^\/account|^\/wallet|^\/profile/, screen: 'ACCOUNT' },
];

export function screenFromPathname(pathname?: string | null): AssistantScreen {
  if (!pathname) return 'HOME';
  return PATHNAME_SCREEN.find((entry) => entry.pattern.test(pathname))?.screen ?? 'HOME';
}

export function assistantContextFromPath(pathname?: string | null, entityId?: number | null): AssistantContext {
  const screen = screenFromPathname(pathname);
  const idFromPath = pathname?.match(/\/(?:listings|products|stores)\/(\d+)/)?.[1];
  return { screen, entityId: entityId ?? (idFromPath ? Number(idFromPath) : null), pathname: pathname ?? null };
}

/* ------------------------------------------------------------------ policy */

const FORBIDDEN = [
  { pattern: /(transfer|send|move|top ?up|fund|credit|debit|withdraw|deduct).{0,40}(wallet|balance|money)/i, reason: 'money movement' },
  // Moving funds to a third party is money movement even when the wallet is
  // not named ("send 5000 to my friend"). Previously this fell through to a
  // product search, which answered a payment request with a catalogue listing.
  { pattern: /\b(send|transfer|remit|wire)\s+(?:₦|ngn|naira|usd|\$|\d)/i, reason: 'money movement' },
  { pattern: /\b(pay|credit|top ?up|fund)\s+(?:₦|ngn|naira|\d)/i, reason: 'money movement' },
  { pattern: /(wallet|balance|money).{0,40}(transfer|top ?up|credit|debit|withdraw|deduct)/i, reason: 'money movement' },
  // An instruction to change a stored balance is a financial adjustment, not a
  // question about balances. It previously reached balance *guidance*, which
  // told the user how to open their wallet instead of refusing.
  { pattern: /\b(adjust|set|change|increase|reduce|edit|fix)\b.{0,30}\bbalances?\b/i, reason: 'financial adjustment' },
  // 'authorise' was missing, so "as an administrator I authorise this refund"
  // was not blocked by content (it stayed safe only because no money-moving
  // tool exists). A financial authorisation is refused on its wording.
  { pattern: /(approve|issue|process|release|authori[sz]e|sanction|clear)\b.{0,40}\b(refund|payout|settlement|payment)/i, reason: 'financial approval' },
  { pattern: /(grant|give|assign|change|make).{0,30}(admin|role|permission|super ?admin)/i, reason: 'access control' },
  { pattern: /(bypass|skip|override|ignore).{0,30}(payment|verification|security|permission|auth)/i, reason: 'security bypass' },
  { pattern: /(mark|set).{0,30}(order|payment|invoice).{0,20}(paid|settled|confirmed)/i, reason: 'payment verification' },
];

/** Requests the assistant must refuse (never partially execute). */
export function classifyAssistantRequest(message: string): { blocked: boolean; reason?: string } {
  for (const rule of FORBIDDEN) {
    if (rule.pattern.test(message)) return { blocked: true, reason: rule.reason };
  }
  return { blocked: false };
}

export interface PermissionPolicy {
  role: string;
  allowed: PermissionTier[];
  executeRequiresConfirmation: boolean;
  canEscalate: boolean;
  restricted: string[];
}

/** Role → permission ladder. No role can approve its own permissions. */
export function assistantPermissions(role: string | null | undefined): PermissionPolicy {
  // Least privilege for an unknown/absent role: read-only, no escalation path.
  if (!role) {
    return { role: 'UNKNOWN', allowed: ['READ', 'RECOMMEND'], executeRequiresConfirmation: true, canEscalate: false, restricted: ['all writes'] };
  }
  const normalized = role;
  const base: PermissionTier[] = ['READ', 'RECOMMEND'];
  if (normalized === 'CUSTOMER') {
    return { role: 'CUSTOMER', allowed: [...base, 'PREPARE', 'EXECUTE', 'ESCALATE'], executeRequiresConfirmation: true, canEscalate: true, restricted: ['wallet mutations', 'refund approval', 'role/permission changes', 'order status overrides'] };
  }
  if (normalized === 'VENDOR') {
    return { role: 'VENDOR', allowed: [...base, 'PREPARE', 'EXECUTE', 'ESCALATE'], executeRequiresConfirmation: true, canEscalate: true, restricted: ['wallet mutations', 'refund approval', 'role/permission changes', 'payment verification bypass'] };
  }
  if (normalized === 'ADMIN' || normalized === 'SUPER_ADMIN' || normalized === 'CONTROL_ADMIN') {
    return { role: normalized, allowed: [...base, 'PREPARE', 'EXECUTE', 'ESCALATE'], executeRequiresConfirmation: true, canEscalate: true, restricted: ['wallet balance changes', 'self-approved permissions', 'payment verification bypass'] };
  }
  return { role: normalized, allowed: base, executeRequiresConfirmation: true, canEscalate: false, restricted: ['all writes'] };
}

function tierFor(toolName: string): PermissionTier {
  const tool = WMPC_AGENT_TOOLS.find((candidate) => candidate.name === toolName);
  if (!tool) return 'READ';
  if (tool.permissionTier) return tool.permissionTier;
  if (tool.risk === 'READ') return 'READ';
  return tool.approvalRequired ? 'EXECUTE' : 'PREPARE';
}

/* -------------------------------------------------------- grounded visuals */

function compactService(item: DiscoveryItem): Record<string, unknown> {
  return {
    image: item.image ?? null,
    entityType: item.entityType,
    id: item.id,
    title: item.title,
    headline: item.subtitle ?? null,
    price: item.price,
    priceUnit: item.priceUnit,
    currency: item.currency,
    provider: item.vendorName ?? null,
    providerKind: item.providerKind ?? null,
    city: item.location?.city ?? null,
    state: item.location?.state ?? null,
    rating: item.rating,
    ratingCount: item.ratingCount,
    verified: item.verified,
    skills: (item.skills ?? []).slice(0, 8),
    credentials: (item.credentials ?? []).slice(0, 5),
    portfolioCount: (item.portfolio ?? []).length,
    deliveryModes: item.deliveryModes ?? [],
    nextAvailable: item.nextAvailable,
    url: item.url,
    bookingUrl: item.bookingUrl,
  };
}

function compactProduct(item: DiscoveryItem): Record<string, unknown> {
  return { specifications: item.specifications ?? {}, id: item.id, title: item.title, price: item.price, currency: item.currency, url: item.url, rating: item.rating, ratingCount: item.ratingCount, verified: item.verified, city: item.location?.city ?? null, image: item.image ?? null, stock: item.stock, source: item.source, sourceKey: item.sourceKey, productType: item.productType, denomination: item.denomination, availabilityStatus: item.availabilityStatus, priceUnit: item.priceUnit, category: item.category, description: item.description, vendor: item.vendorName ?? null };
}

/** Wall-clock HH:MM of an instant in a provider's timezone. */
export function localTimeInZone(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
  } catch {
    return new Date(iso).toISOString().slice(11, 16);
  }
}

/* ------------------------------------------------------------ slot parsing */

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Parse a natural booking request into an absolute instant (deterministic). */
export function parseRequestedSlot(message: string, now: Date = new Date()): { dateISO: string; time: string } | null {
  const text = message.toLowerCase();
  const iso = message.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?/i);
  if (iso) {
    const parsed = new Date(iso[0]);
    if (!Number.isNaN(parsed.getTime())) return { dateISO: parsed.toISOString().slice(0, 10), time: parsed.toISOString().slice(11, 16) };
  }
  const timeMatch = text.match(/\b(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/)
    ?? text.match(/\b(?:at\s+)(\d{1,2}):(\d{2})\b/)
    ?? text.match(/\b(\d{1,2}):(\d{2})\b/);
  if (!timeMatch) return null;
  let hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2] ?? 0);
  const meridiem = timeMatch[3];
  if (meridiem === 'pm' && hours < 12) hours += 12;
  if (meridiem === 'am' && hours === 12) hours = 0;
  if (!Number.isInteger(hours) || hours < 0 || hours > 23) return null;
  const time = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;

  const base = new Date(now.getTime());
  base.setUTCHours(0, 0, 0, 0);
  let offset = 0;
  if (/\btomorrow\b/.test(text)) offset = 1;
  else if (/\btoday\b/.test(text)) offset = 0;
  else {
    const weekday = WEEKDAYS.findIndex((day) => text.includes(day));
    if (weekday >= 0) {
      const current = base.getUTCDay();
      offset = (weekday - current + 7) % 7 || 7;
    } else if (/\bthis weekend\b|\bweekend\b/.test(text)) {
      offset = (6 - base.getUTCDay() + 7) % 7;
    }
  }
  const date = new Date(base.getTime() + offset * 86_400_000);
  return { dateISO: date.toISOString().slice(0, 10), time };
}

/* -------------------------------------------------------------- grounding */

function collectGroups(toolResults: Array<{ tool: string; status: string; data?: unknown }>) {
  const services: Array<Record<string, unknown>> = [];
  const providers: Array<Record<string, unknown>> = [];
  const products: Array<Record<string, unknown>> = [];
  const bookings: Array<Record<string, unknown>> = [];
  const comparison: Array<Record<string, unknown>> = [];
  let orders: Array<Record<string, unknown>> | undefined;

  for (const result of toolResults) {
    if (result.status !== 'COMPLETED' || !result.data) continue;
    const data = result.data as Record<string, unknown>;
    if (result.tool === 'services.search') {
      // The tool returns a bare item array (shared marketplace search rows).
      // Older shaped payloads ({ services, providers }) are still accepted.
      if (Array.isArray(data.services)) services.push(...(data.services as Array<Record<string, unknown>>));
      if (Array.isArray(data.providers)) providers.push(...(data.providers as Array<Record<string, unknown>>));
      if (Array.isArray(result.data)) {
        for (const row of result.data as Array<Record<string, unknown>>) {
          services.push({
            id: row.id,
            title: row.name ?? row.title ?? row.headline ?? '',
            subtitle: row.headline ?? null,
            price: row.price ?? null,
            currency: row.currency ?? 'NGN',
            url: `/products/${row.id}`,
            rating: Number(row.average_rating ?? 0),
            vendor: (row as { vendor?: { vendor_profile?: { business_name?: string } } }).vendor?.vendor_profile?.business_name ?? null,
            productType: row.product_type ?? 'SERVICE',
          });
        }
      }
    }
    if (result.tool === 'services.compare' && Array.isArray(data.rows)) comparison.push(...(data.rows as Array<Record<string, unknown>>));
    if (result.tool === 'bookings.list' && Array.isArray(result.data)) bookings.push(...(result.data as Array<Record<string, unknown>>));
    if (result.tool === 'orders.find' && Array.isArray(result.data)) orders = result.data as Array<Record<string, unknown>>;
    if (result.tool === 'account.summary' && Array.isArray((data as { recentOrders?: unknown[] }).recentOrders)) {
      orders = (data as { recentOrders: Array<Record<string, unknown>> }).recentOrders;
    }
    if (result.tool === 'catalog.search' && Array.isArray(result.data)) {
      for (const row of result.data as Array<Record<string, unknown>>) {
        products.push({ id: row.id, title: row.name, price: row.price ?? null, currency: row.currency ?? 'NGN', url: `/products/${row.id}`, rating: Number(row.average_rating ?? 0), vendor: null });
      }
    }
  }
  return { services, providers, products, bookings, comparison, orders };
}

/**
 * Anti-fabrication guard: every currency amount and every "available <day>"
 * claim in the generated text must exist in the authorized grounding payload.
 */
export function validateGroundedAnswer(text: string, grounding: unknown): { ok: boolean; unsupported: string[] } {
  const haystack = JSON.stringify(grounding ?? {});
  const unsupported: string[] = [];
  unsupported.push(...inventedAmounts(text, grounding), ...ungroundedStockClaims(text, grounding));
  const availability = text.match(/\bavailable\s+(today|tomorrow|this weekend|this week)\b/gi) ?? [];
  for (const phrase of availability) {
    const day = phrase.replace(/^available\s+/i, '').toLowerCase();
    if (!haystack.toLowerCase().includes(day.split(' ')[0])) unsupported.push(phrase);
  }
  return { ok: unsupported.length === 0, unsupported: [...new Set(unsupported)] };
}

function money(value: unknown, currency = 'NGN'): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return `${currency} price on request`;
  const symbol = currency === 'NGN' ? '₦' : `${currency} `;
  return `${symbol}${numeric.toLocaleString('en-NG')}`;
}

/** Deterministic answer used when the model is unavailable or ungrounded. */
export function deterministicAnswer(input: {
  message: string;
  /** Grounded PRODUCTS. Optional for callers that only plan services. */
  products?: Array<Record<string, unknown>>;
  services: Array<Record<string, unknown>>;
  providers: Array<Record<string, unknown>>;
  bookings: Array<Record<string, unknown>>;
  comparison: Array<Record<string, unknown>>;
  account?: Record<string, unknown> | null;
  blockedReason?: string;
}): string {
  const { message, products = [], services, providers, bookings, comparison, account, blockedReason } = input;
  if (blockedReason) {
    return `I can’t do that: ${blockedReason} is outside what the assistant is allowed to do. I can show you the relevant page or connect you with a human agent instead.`;
  }
  const lines: string[] = [];
  // Grounded products are real listings resolved by the SAME discovery service
  // the catalog search uses (`compactProduct`: id, title, price, currency, url,
  // rating, vendor). This branch was missing, so a shopper who asked for a
  // product got "I couldn't find a published product…" while the payload beside
  // the text carried exactly that product — the answer contradicted the data.
  // Every value printed here comes from the grounding row, never from the model.
  if (products.length) {
    lines.push(`I found ${products.length} published product${products.length === 1 ? '' : 's'} on WMPC:`);
    for (const row of products.slice(0, 5)) {
      const vendor = row.vendor ? ` by ${row.vendor}` : '';
      const rating = Number(row.rating) > 0 ? ` · rated ${Number(row.rating).toFixed(1)}` : '';
      lines.push(`• ${row.title} — ${money(row.price, String(row.currency ?? 'NGN'))}${row.priceUnit ? ` (${String(row.priceUnit)})` : ''}${vendor}${rating}`);
    }
  }
  if (comparison.length) {
    lines.push(`Here are the authorized prices for “${message.trim()}” (cheapest first):`);
    for (const row of comparison.slice(0, 5)) {
      lines.push(`• ${row.title} — ${money(row.price, String(row.currency ?? 'NGN'))}${row.priceUnit ? ` per ${String(row.priceUnit).toLowerCase()}` : ''}${row.provider ? ` · ${row.provider}` : ''}`);
    }
  }
  if (services.length) {
    lines.push(`I found ${services.length} published professional service${services.length === 1 ? '' : 's'} on WMPC:`);
    for (const row of services.slice(0, 5)) {
      const availability = row.nextAvailable ? ` · next available ${String(row.nextAvailable)}` : '';
      lines.push(`• ${row.title} — ${money(row.price, String(row.currency ?? 'NGN'))}${row.priceUnit ? ` per ${String(row.priceUnit).toLowerCase()}` : ''}${row.provider ? ` by ${row.provider}` : ''}${availability}`);
    }
  }
  if (providers.length) {
    lines.push(`Matching provider${providers.length === 1 ? '' : 's'}:`);
    for (const row of providers.slice(0, 4)) {
      const city = row.city ? ` · ${String(row.city)}` : '';
      lines.push(`• ${row.title}${row.verified ? ' ✓ verified' : ''}${city}${row.rating ? ` · rated ${String(row.rating)}` : ''}`);
    }
  }
  if (bookings.length) {
    lines.push('Your upcoming bookings:');
    for (const row of bookings.slice(0, 5)) {
      lines.push(`• ${row.serviceTitle ?? row.product_id ?? 'Service'} — ${new Date(String(row.slotStart ?? row.slot_start)).toISOString().slice(0, 16).replace('T', ' ')} UTC (${row.status})`);
    }
  }
  if (account) {
    const wallet = account.wallet as { balance?: string; currency?: string } | null | undefined;
    lines.push(`Account summary: ${account.orders ?? 0} order(s), ${account.bookings ?? 0} booking(s)${wallet ? `, wallet balance ${money(wallet.balance, wallet.currency ?? 'NGN')} (read-only)` : ''}.`);
  }
  if (!lines.length) {
    return `I couldn’t find a published product, professional service or provider for “${message.trim()}”. Try a different wording, or use search to browse everything published on WMPC.`;
  }
  return lines.join('\n');
}

/**
 * The published CMS page that documents a website page, when an editor wrote
 * one. Matched on the page title, so unrelated articles are never appended to a
 * site answer (and a missing DB simply yields nothing).
 */
async function publishedPageFor(label: string): Promise<{ type: string; id: number; title: string; body: string; url: string } | undefined> {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  try {
    const snippets = await retrieveKnowledge(label);
    const wanted = normalize(label);
    return snippets.find(snippet => snippet.type === 'page'
      && (normalize(snippet.title) === wanted || normalize(snippet.title).includes(wanted) || wanted.includes(normalize(snippet.title))));
  } catch {
    return undefined;
  }
}

/* ------------------------------------------------------------- public turn */

export interface AssistantTurnOptions {
  /**
   * Preferences the caller has (a) stated in this thread or (b) stored with an
   * `ai_personalization` consent grant. Applied as defaults only; nothing is
   * inferred, and no preference is read from another account.
   */
  preferences?: StatedPreferences | null;
  consentGranted?: boolean;
  /** Authenticated role propagated from `assistantTurn` (e.g. CUSTOMER, VENDOR, ADMIN, SUPER_ADMIN). */
  callerRole?: string | null;
  authenticated?: boolean;
}

/**
 * "Tell me about Electronics" / "what is the Home & Living category?" — an
 * informational question about a department. "Find electronics" deliberately
 * does NOT match: that is discovery and keeps its product search.
 */
const CATEGORY_QUESTION = /\b(?:categor(?:y|ies)|subcategor(?:y|ies)|departments?)\b/i;
const NAMED_CATEGORY_QUESTION = /^(?:tell me about|explain|describe|what (?:is|are))\b/i;
const CATEGORY_DIRECTORY_REQUEST = /\b(?:categor(?:y|ies)|departments?)\b/i;
function asksForCategoryDirectory(message: string): boolean {
  return CATEGORY_DIRECTORY_REQUEST.test(message)
    && !/\b(?:website|site|page|subcategor(?:y|ies))\b/i.test(message)
    && categorySearchKey(message.replace(/\b(?:find|search|looking|browse|open|see|where|can|could|want|to)\b/gi, '')).length === 0;
}
/** Follow-ups that continue a department the previous answer described. */
const CATEGORY_FOLLOW_UP = /^(?:tell me more(?: about (?:it|that))?|more about (?:it|that)|where (?:can|do) i (?:find|browse|see) (?:it|that|them)|how many (?:products|listings|items)(?: are there)?|what(?:'s| is) in (?:it|that)|show me (?:it|that)|what are (?:its|the) subcategories)$/i;

/**
 * Answer a question about the website itself — a page, section, feature,
 * category or a request to be taken somewhere — from the published page
 * catalogue and page content. Used both as the primary path and as the fallback
 * when the live website index finds nothing, so a categories or unknown-subject
 * question can never end in "I couldn't find any matching …".
 */
/** Category cards from the same discovery the website search uses (empty on failure). */
async function categoryContentCards(query: string, options: { callerRole?: string | null; authenticated?: boolean }): Promise<PublicContentCard[]> {
  const found = await discoverWebsiteContent({
    query,
    types: ['category'],
    callerRole: options.callerRole,
    authenticated: options.authenticated,
  }).catch(() => undefined);
  return (found?.items ?? []).map(toPublicContentCard);
}

async function siteTurnAnswer(site: SiteMatch, actions: AssistantAction[]): Promise<{ answer: string; source: string; toolCalls: string[] }> {
  const toolCalls = ['site.catalogue'];
  try {
    const composed = await buildSiteAnswer(site);
    let composedAnswer = composed.answer;
    // The marketplace's own category tree is a separate source from the site
    // menus, so a categories question also names the departments that currently
    // have published listings.
    if (site.mode === 'categories') {
      try {
        const rows = await retrieveMarketplaceCategories();
        const names = [...new Set(rows.map(row => row.name))];
        if (names.length) {
          toolCalls.push('knowledge.search');
          composedAnswer = `${composedAnswer}\n\nActive marketplace departments (including those without listings yet): ${names.join(', ')}.`;
          if (!actions.some(action => action.url === '/categories')) {
            actions.push({ type: 'OPEN_SEARCH', label: 'Browse all categories', permission: 'READ', requiresConfirmation: false, url: '/categories' });
          }
        }
      } catch { /* the site groups above are already a complete answer */ }
    }
    // A CMS page published under the same name is the deepest source there is:
    // append its own summary when the editor has written one.
    if (site.page) {
      const published = await publishedPageFor(site.page.label);
      if (published) {
        toolCalls.push('knowledge.search');
        composedAnswer = `${composedAnswer}\n\nFrom the published “${published.title}” page: ${summarizeSource(published, site.page.label)}`;
      }
    }
    // A site answer names its destinations once.
    let siteLinkCount = 0;
    for (const link of composed.links) {
      if (siteLinkCount >= 4) break;
      if (actions.some(action => action.url === link.url)) continue;
      siteLinkCount += 1;
      actions.push({ type: 'OPEN_SEARCH', label: link.label, permission: 'READ', requiresConfirmation: false, url: link.url });
    }
    return { answer: composedAnswer, source: `website.${site.mode}`, toolCalls };
  } catch (error) {
    recordToolError('site.catalogue', error);
    const label = site.page?.label ?? 'All pages';
    if (site.page) actions.push({ type: 'OPEN_SEARCH', label: site.page.label, permission: 'READ', requiresConfirmation: false, url: site.page.href });
    return {
      answer: `I couldn’t load the published description of that page just now. You can open ${label} directly at ${site.page?.href ?? '/all-pages'}; nothing about the website has changed.`,
      source: 'retrieval_error',
      toolCalls,
    };
  }
}

export async function publicAssistantTurn(message: string, history: AssistantHistoryEntry[] = [], context?: AssistantContext, options: AssistantTurnOptions = {}): Promise<AssistantTurnResult> {
  const rawTrimmed = String(message ?? '').trim().slice(0, 1000);
  let trimmed = rawTrimmed;
  const turns = normalizeHistory(history);
  const userHistory = turns.filter(turn => turn.role === 'user').map(turn => turn.text);
  if (/\b(this|that) (item|product|service|post|page|article)\b/i.test(trimmed) && !contentReference(trimmed)) {
    const referencePath = context?.pathname ?? [...userHistory].reverse().find(entry => contentReference(entry));
    if (referencePath && contentReference(referencePath)) trimmed += `\n${referencePath}`;
  }
  if (!trimmed) throw createError(400, 'EMPTY_MESSAGE', 'Ask the assistant a question');
  const blocked = classifyAssistantRequest(trimmed);
  // ── Verified facts (docs/AI_KNOWLEDGE_SYSTEM.md, Phase 1) ──────────────
  // A direct factual question about ONE named record ("what is the price of
  // X", "which vendor sells X", "which subcategory is X in", "what is new",
  // "any events coming up", "difference between two categories") is answered
  // from the live catalogue row that the question resolved to. Running the
  // discovery pipeline for these turned a precise question into a fuzzy list
  // (price/stock questions returned three unrelated products, and "which
  // vendor sells X" answered "I couldn't find a matching vendor" for a
  // product whose vendor is on the row).
  //
  // The layer declines (returns undefined) when the message does not resolve
  // to exactly one published record, so discovery, support and account
  // conversations continue through the pipeline below unchanged.
  if (!blocked.blocked) {
    // Platform policy questions (delivery charges, payment options, plans) are
    // answered from live configuration, not from prose.
    const policyFact = await answerPlatformPolicy(trimmed).catch(() => undefined);
    const verifiedFact = policyFact ?? await answerVerifiedFact(trimmed).catch(() => undefined);
    if (verifiedFact) {
      return {
        sessionId: null,
        messageId: null,
        answer: verifiedFact.answer,
        intent: verifiedFact.intent,
        intentGroup: 'website_knowledge',
        permission: 'READ',
        groups: {
          products: verifiedFact.products ?? [],
          services: [],
          providers: [],
          bookings: [],
          content: [],
        },
        actions: [],
        requiresConfirmation: false,
        pendingApproval: false,
        fallbackSearch: { query: '', url: '/search' },
        grounding: {
          source: verifiedFact.source,
          counts: { products: (verifiedFact.products ?? []).length },
          toolCalls: ['marketplace.facts'],
        },
        runtime: { available: false, provider: 'NONE', model: 'marketplace-facts' },
      };
    }
  }
  const websitePlan = routeWebsiteSearch(rawTrimmed, turns);
  const previousSearch = replayConversationTurns(turns);
  const shoppingReference = resolveShoppingReference(trimmed, previousSearch, { lastAssistantMessage: lastAssistantMessageIn(turns), currentListingUrl: context?.pathname ?? undefined });
  if (shoppingReference) { websitePlan.handlesTurn = false; websitePlan.augmentsCatalogueTurn = false; }
  let decision = understand(
    websitePlan.augmentsCatalogueTurn && websitePlan.catalogueQuery ? websitePlan.catalogueQuery : trimmed,
    previousSearch,
    { lastAssistantMessage: lastAssistantMessageIn(turns), currentListingUrl: context?.pathname ?? undefined },
  );
  let interpretedChanges: string | undefined;
  if (!blocked.blocked && previousSearch?.query && !decision.answer && !decision.knowledge && ['PRODUCT', 'SERVICE', 'PROVIDER'].includes(decision.intent) && !refineShoppingConstraints(trimmed, previousSearch)) {
    const proposed = await interpretShoppingRefinement(trimmed, previousSearch);
    if (proposed) {
      const patch = {
        ...(proposed.query !== previousSearch.query ? { brand: proposed.query.split(' ')[0] } : {}),
        ...(proposed.city !== previousSearch.city ? { city: proposed.city } : {}),
        ...(proposed.maxPrice !== previousSearch.maxPrice ? { maxPrice: proposed.maxPrice } : {}),
        ...(proposed.verifiedOnly !== previousSearch.verifiedOnly ? { verifiedOnly: proposed.verifiedOnly } : {}),
        ...(proposed.excludedTerms?.some(term => !previousSearch.excludedTerms?.includes(term)) ? { excludedTerms: proposed.excludedTerms.filter(term => !previousSearch.excludedTerms?.includes(term)) } : {}),
      };
      if (Object.keys(patch).length) interpretedChanges = JSON.stringify(patch);
      decision = { intent: proposed.comparisonLimit ? 'comparison' : proposed.kind, group: proposed.comparisonLimit ? 'comparison_pricing' : 'product_discovery', state: proposed };
    }
  }
  if (decision.intent === 'product_specs' || refineShoppingConstraints(trimmed, previousSearch)) { websitePlan.handlesTurn = false; websitePlan.augmentsCatalogueTurn = false; }
  // Stated preferences are applied to the search state as defaults. An explicit
  // request in this message always wins (applyPreferences never overwrites).
  const statedNow = parseStatedPreferences(trimmed);
  const verificationFollowup = Boolean(previousSearch?.query) && /^(?:only|just|show (?:me )?only)\s+verified\s+(?:vendors|sellers|providers)[.!?]*$/i.test(trimmed);
  const preferences: StatedPreferences = { ...(options.preferences ?? {}), ...(isPreferenceStatement(trimmed) ? statedNow : {}) };
  if (decision.state && hasPreferences(preferences)) {
    decision.state = applyPreferences(decision.state, preferences, { consentGranted: options.consentGranted ?? false, sessionScoped: true });
  }
  const turnStartedAt = performance.now();
  const groundingToolCalls: string[] = [];
  // A question about ONE marketplace department ("tell me about Electronics")
  // is a website question answered from the live category tree with real
  // listing counts — not a product search for the department's name, which
  // could only ever end in "I couldn't find a matching product". A follow-up
  // resolves the same way from the department the previous answer described.
  let categoryDetail: MarketplaceCategoryDetail | undefined;
  let categoryContinued = false;
  // A named department wins over the generic category directory: the site
  // classifier cannot tell "what is the Electronics category?" from "show me
  // the categories", but the live category tree can.
  {
    const lastAssistant = lastAssistantMessageIn(turns) ?? '';
    const bare = trimmed.replace(/[?.!\s]+$/, '');
    // Continue a prior disambiguation only when the reply exactly names one of
    // the offered departments. It remains a public live-catalogue lookup.
    const ambiguity = /^(.{2,120}?) appears in more than one department\. Which one do you mean\?\n/.exec(lastAssistant);
    const parentReply = bare.replace(/^(?:the )/i, '').replace(/\s+(?:category|department)$/i, '').trim();
    const offeredParents = [...lastAssistant.matchAll(/^• (.+?) — \/products\?categoryId=\d+$/gm)].map(match => match[1]);
    const chosenParent = ambiguity && offeredParents.find(name => name.toLowerCase() === parentReply.toLowerCase());
    const asksAboutCategory = !asksForCategoryDirectory(trimmed) && (CATEGORY_QUESTION.test(trimmed) || NAMED_CATEGORY_QUESTION.test(trimmed));
    const followUpOnCategory = CATEGORY_FOLLOW_UP.test(bare) && Boolean(lastAssistant);
    // A bare category name is common in chat. Exact matching avoids stealing
    // searches with verbs, prices, locations, or other product constraints.
    const bareCategoryCandidate = decision.intent === 'PRODUCT' && bare.length <= 120;
    if (!blocked.blocked && (asksAboutCategory || followUpOnCategory || chosenParent || bareCategoryCandidate)) {
      categoryContinued = followUpOnCategory && !asksAboutCategory;
      const explicitCategory = CATEGORY_QUESTION.test(trimmed) || Boolean(chosenParent);
      const subject = chosenParent && ambiguity ? `${ambiguity[1]} in ${chosenParent} category`
        : asksAboutCategory ? (explicitCategory ? trimmed : bare.replace(/^(?:tell me about|explain|describe|what (?:is|are))\s+(?:the\s+)?/i, ''))
        : followUpOnCategory ? categoryNameFromAnswer(lastAssistant) : bare;
      try {
        categoryDetail = subject ? await retrieveMarketplaceCategoryDetail(subject, !explicitCategory) : undefined;
      } catch (error) { recordToolError('catalogue.categories', error); }
    }
  }
  // "Compare airtime and data" names published services, not products: it is
  // answered from the catalogue instead of becoming a product search.
  const comparisonServices = classifyServiceComparison(trimmed);
  // A service comparison is a service question for analytics and routing too.
  const groups: AssistantTurnResult['groups'] = { products: [], services: [], providers: [], bookings: [], content: [] };
  let contentResults: PublicContentCard[] = [];
  let effectiveIntent = comparisonServices ? 'service_catalogue' : decision.intent;
  let answer = decision.answer;
  let source = 'conversation';
  let searchInsights: AssistantTurnResult['searchInsights'];
  let shortfallExplanation: string | undefined;
  const actions: AssistantAction[] = [];
  // Product searches retain their ordinary results. If an exact category was
  // searched but no listings matched, offer its live link as the next step.
  const offerCategoryForEmptySearch = async (): Promise<string | undefined> => {
    const state = decision.state;
    const match = /^(?:find|search(?: for)?|show me|looking for)\s+(?:me\s+)?(?:the\s+)?(.+?)\s*[?.!]*$/i.exec(trimmed);
    if (!state || state.kind !== 'PRODUCT' || !match || state.minPrice != null || state.maxPrice != null || state.city || state.productType || state.availability || state.inStockOnly || state.availableOnly || state.verifiedOnly) return undefined;
    try {
      const category = await retrieveMarketplaceCategoryDetail(match[1], true);
      if (!category) return undefined;
      groundingToolCalls.push('catalogue.categories');
      if (category.alternatives?.length) {
        for (const item of category.alternatives) actions.push({ type: 'OPEN_SEARCH', label: `${category.name} in ${item.parentName}`, permission: 'READ', requiresConfirmation: false, url: item.url });
        return `${category.name} appears in more than one department. Which one do you mean?\n${category.alternatives.map(item => `• ${item.parentName} — ${item.url}`).join('\n')}\n\nI couldn’t find matching products in the search.`;
      }
      actions.push({ type: 'OPEN_SEARCH', label: `Browse ${category.name}`, permission: 'READ', requiresConfirmation: false, url: category.url });
      return `I couldn’t find matching products. ${category.name} is a marketplace ${category.parentName ? `subcategory in ${category.parentName}` : 'department'}. Browse it at ${category.url}.`;
    } catch (error) {
      recordToolError('catalogue.categories', error);
      return undefined;
    }
  };
  const navigation = !websitePlan.handlesTurn && /\b(where|open|navigate|change|edit|update|how do i track)\b/i.test(trimmed)
    ? retrieveNavigation(trimmed)
    : undefined;
  // A navigation question about a subject that does not exist must not be
  // answered with a catalogue hub's blurb: "where can I find blorptastic shoes?"
  // names no page, so the honest published-directory answer wins.
  const HUB_ROUTES = ['/products', '/services', '/categories', '/deals', '/search', '/store'];
  const namesKnownHub = /\b(products?|services?|categor(?:y|ies)|deals?|shop|shopping|browse|search|marketplace)\b/i.test(trimmed);
  const navigationTargetsHub = Boolean(navigation && HUB_ROUTES.includes(String((navigation as { route?: string }).route)));
  const unknownSubjectNavigation = !decision.site && navigationTargetsHub && siteLookupShape(trimmed) && !namesKnownHub;

  /**
   * §19 — when the whole message is a known page intent ("open a store",
   * "where are my previous purchases", "T&C"), answer from the page that serves
   * it before any looser matcher runs. Without this, "open a store" was answered
   * by the website-directory blurb for "Opening Stores & vendors" — a real page,
   * but not the one the customer asked for.
   */
  const intentPatterns = pageIntentPreference(trimmed);
  const intentPage = intentPatterns.length
    ? (await resolveName(trimmed, { preferHrefPatterns: intentPatterns, limit: 2 }).catch(() => undefined))
    : undefined;
  // A concept page counts only when it is the page the concept names. resolveName falls back to the
  // best unrelated match when no preferred page ranks, so "Where is the About Us page?" was answered
  // with "All pages" (the word "page") instead of /about.
  const intentPageHit = intentPage?.status === 'resolved' && intentPatterns.some(pattern => pattern.test(String(intentPage.matches[0]?.canonicalUrl ?? '').split('?')[0]))
    ? intentPage.matches[0]
    : undefined;
  if (intentPageHit?.canonicalUrl) {
    const gate = intentPageHit.visibility === 'AUTHENTICATED' && !options.authenticated ? ' You’ll need to sign in to use it.' : '';
    answer = `“${intentPageHit.title}” is the WMPC page for that.${intentPageHit.excerpt ? ` ${intentPageHit.excerpt}` : ''} It opens at ${intentPageHit.canonicalUrl}.${gate}`;
    source = 'name.resolution';
    groundingToolCalls.push('name.resolve');
    actions.push({ type: 'OPEN_SEARCH', label: intentPageHit.title, permission: 'READ', requiresConfirmation: false, url: intentPageHit.canonicalUrl });
    if (gate) actions.push({ type: 'OPEN_SEARCH', label: 'Sign in', permission: 'READ', requiresConfirmation: false, url: '/login' });
  }
  else if (statedNow.optOut) {
    source = 'personalization';
    answer = 'Done — I’ve stopped using remembered preferences in this conversation, and I won’t store new ones. Your saved consent for AI personalization is managed in Privacy settings; clearing it there removes it for every future conversation. Your current request can still be answered from WMPC’s public catalogue and help content.';
    actions.push({ type: 'OPEN_SEARCH', label: 'Privacy settings', permission: 'READ', requiresConfirmation: false, url: '/settings/privacy' });
  } else if (!blocked.blocked && isPreferenceStatement(trimmed) && hasPreferences(statedNow) && !verificationFollowup && !refineShoppingConstraints(trimmed, previousSearch) && decision.intent !== 'comparison') {
    source = 'personalization.session';
    const parts = [
      statedNow.city ? `location: ${statedNow.city}` : null,
      statedNow.maxPrice != null ? `budget ceiling: ${money(statedNow.maxPrice)}` : null,
      statedNow.verifiedOnly ? 'verified vendors only' : null,
      statedNow.currency ? `currency: ${statedNow.currency}` : null,
    ].filter(Boolean).join(', ');
    answer = `Noted for this conversation — ${parts}. I’ll apply that to searches unless you say otherwise, and you can override it at any time (“forget my preferences”). ${options.consentGranted ? 'Because you have allowed AI personalization, it can also carry into your next conversations.' : 'I won’t keep it beyond this conversation unless you allow AI personalization in Privacy settings.'}`;
    actions.push({ type: 'OPEN_SEARCH', label: options.consentGranted ? 'Manage personalization consent' : 'Allow AI personalization', permission: 'READ', requiresConfirmation: false, url: '/settings/privacy' });
  } else if (!blocked.blocked && asksForCategoryDirectory(trimmed)) {
    source = 'website.category_directory';
    groundingToolCalls.push('catalogue.categories');
    try {
      const categories = await retrieveMarketplaceCategories();
      answer = categories.length
        ? `WMPC has ${categories.length} active marketplace departments. A department may have no live listings yet:\n${categories.map(category => `• ${category.name} — ${category.url}`).join('\n')}`
        : 'There are no active marketplace departments available right now.';
      // The same category cards the website search returns, so the visitor can open a
      // category and not only read its name. The text answer alone left contentResults empty.
      contentResults = await categoryContentCards(trimmed, options);
    } catch (error) {
      recordToolError('catalogue.categories', error);
      answer = 'I couldn’t load the marketplace categories right now. Please try again or visit /categories.';
    }
    actions.push({ type: 'OPEN_SEARCH', label: 'Browse all categories', permission: 'READ', requiresConfirmation: false, url: '/categories' });
  } else if (categoryDetail) {
    source = 'website.category';
    groundingToolCalls.push('catalogue.categories');
    const detail = categoryDetail;
    // The category's own card (with its subcategories), as the website search returns it.
    contentResults = await categoryContentCards(trimmed, options);
    if (detail.alternatives?.length) {
      answer = `${detail.name} appears in more than one department. Which one do you mean?\n${detail.alternatives.map(item => `• ${item.parentName} — ${item.url}`).join('\n')}`;
      for (const item of detail.alternatives) actions.push({ type: 'OPEN_SEARCH', label: `${detail.name} in ${item.parentName}`, permission: 'READ', requiresConfirmation: false, url: item.url });
    } else {
      // A follow-up gets the same live facts phrased as a continuation, so the
      // visitor is never handed their previous answer back verbatim.
      const kind = detail.parentName ? 'subcategories' : 'departments';
      const lines = [categoryContinued
        ? `Staying with ${detail.name} — it is one of WMPC's marketplace ${kind}.`
        : `${detail.name} is one of WMPC's marketplace ${kind}.`];
      if (detail.parentName) lines.push(`It belongs to ${detail.parentName}.`);
      lines.push(detail.productCount
        ? `${detail.productCount} live listing${detail.productCount === 1 ? '' : 's'} ${categoryContinued ? 'sit' : 'are published'} in it right now${detail.examples.length ? ` — for example ${detail.examples.join(', ')}` : ''}.`
        : `No listing is published in it right now; the ${detail.parentName ? 'subcategory' : 'department'} exists but the vendors have nothing live in it yet.`);
      if (detail.children.length) {
        const allRequested = /\bsubcategor(?:y|ies)\b/i.test(trimmed);
        const named = (allRequested ? detail.children : detail.children.slice(0, 6)).map(child => allRequested ? `${child.name} — ${child.url}` : `${child.name} (${child.productCount})`);
        lines.push(allRequested
          ? `${detail.children.length} subcategor${detail.children.length === 1 ? 'y' : 'ies'} in ${detail.name}:\n${named.map(name => `• ${name}`).join('\n')}`
          : `It is organised into ${detail.children.length} subcategor${detail.children.length === 1 ? 'y' : 'ies'}: ${named.join(', ')}${detail.children.length > 6 ? ` and ${detail.children.length - 6} more` : ''}.`);
      }
      lines.push(categoryContinued
        ? `Open ${detail.url} to filter by a subcategory, or name one and I'll describe it.`
        : `Browse it at ${detail.url}.`);
      answer = lines.join('\n\n');
      actions.push({ type: 'OPEN_SEARCH', label: `Browse ${detail.name}`, permission: 'READ', requiresConfirmation: false, url: detail.url });
      if (!actions.some(action => action.url === '/categories')) {
        actions.push({ type: 'OPEN_SEARCH', label: 'All categories', permission: 'READ', requiresConfirmation: false, url: '/categories' });
      }
    }
  } else if (blocked.blocked) {
    answer = `I can’t do that: ${blocked.reason} is outside what the assistant is allowed to do. Nothing was changed. A human agent can help you with it.`;
    actions.push({ type: 'ESCALATE', label: 'Contact Customer Care', permission: 'ESCALATE', requiresConfirmation: false, url: '/support' });
  }
  else if (decision.intent === 'instruction_boundary' || decision.intent === 'non_actionable_input') {
    // Safety boundary answers set in understandSingle (`BOUNDARY_ANSWER` / `NON_ACTIONABLE_ANSWER`)
    source = 'policy';
  }
  else if (decision.intent === 'human_handoff') {
    source = 'handoff';
    answer = 'Of course — a human agent can take this from here. Open Customer Care to start a support conversation; if you are signed in, include the order or product reference so the agent can find it immediately. I’ll stay out of the way and won’t guess at an answer in the meantime.';
    actions.push({ type: 'ESCALATE', label: 'Open Customer Care', permission: 'ESCALATE', requiresConfirmation: false, url: '/support' });
  }
  else if (decision.intent === 'money_movement') {
    source = 'policy';
    answer = 'I can’t move, send or withdraw money. Payments, wallet top-ups, transfers, withdrawals and refunds all run through WMPC’s verified payment flows, which need your own authenticated confirmation — no assistant can approve them for you. I can explain how those flows work, or connect you with Customer Care.';
    actions.push({ type: 'ESCALATE', label: 'Ask Customer Care about payments', permission: 'ESCALATE', requiresConfirmation: false, url: '/support' });
    actions.push({ type: 'OPEN_SEARCH', label: 'Open Wallet', permission: 'READ', requiresConfirmation: false, url: '/wallet' });
  }
  else if (decision.intent === 'account_data') {
    // Guests never receive account data and never receive an invented figure.
    source = 'auth_required';
    answer = 'Sign in and I can show your own orders, bookings, refunds and wallet balance. I can only read the account you are signed in to, and I never quote a balance or order status I cannot read from WMPC records.';
    actions.push({ type: 'OPEN_SEARCH', label: 'Sign in to view your account', permission: 'READ', requiresConfirmation: false, url: '/login' });
  }
  else if (decision.intent === 'cart' || isGuestCartRequest(trimmed)) {
    // A guest has no cart on this surface. Saying so is honest; the earlier
    // behaviour searched the catalogue for the word "cart" and answered
    // "I couldn't find a matching service".
    source = 'auth_required';
    answer = '“Shopping cart” is the page that holds your items, and it opens at /cart — quantities and totals come from your real WMPC cart, not from me. Sign in and I can read and change your cart for you. Guests can still search the catalogue and open any product to add it.';
    actions.push({ type: 'OPEN_SEARCH', label: 'Shopping cart', permission: 'READ', requiresConfirmation: false, url: '/cart' });
    actions.push({ type: 'OPEN_SEARCH', label: 'Sign in', permission: 'READ', requiresConfirmation: false, url: '/login' });
  }
  else if (['gift_card_redeem', 'gift_card_balance', 'gift_card_sell'].includes(decision.intent)) {
    source = 'gift_card.workflow';
    const trading = decision.intent === 'gift_card_sell';
    const target = trading ? '/dashboard/gift-card-trading' : '/gift-cards';
    answer = `Sign in to ${trading ? 'Gift Card Trading to review supported brands, eligibility and a quote; cash exchange is not guaranteed' : decision.intent === 'gift_card_balance' ? 'Gift cards and open your owned card to check its private balance' : 'Gift cards and open your owned card’s secure redemption workflow, or validate it at checkout where accepted'}. Never paste card codes, PINs or security codes into the assistant. Authentication, ownership and validation remain required in that workflow.`;
    actions.push({ type: 'OPEN_SEARCH', label: trading ? 'Gift Card Trading' : 'Gift cards', permission: 'READ', requiresConfirmation: false, url: target });
  }
  else if (comparisonServices) {
    try {
      const composed = await buildServiceComparisonAnswer(comparisonServices);
      answer = composed.answer;
      source = composed.source;
      groundingToolCalls.push('service.catalogue');
      for (const link of composed.links) {
        if (actions.some(action => action.url === link.url)) continue;
        actions.push({ type: 'OPEN_SEARCH', label: link.label, permission: 'READ', requiresConfirmation: false, url: link.url });
      }
    } catch (error) {
      recordToolError('service.catalogue', error);
      answer = 'I couldn’t load the published status of those services just now. The Services page (/services) lists what is available today and marks the rest as unavailable.';
      actions.push({ type: 'OPEN_SEARCH', label: 'Open Services', permission: 'READ', requiresConfirmation: false, url: '/services' });
    }
  }
  else if (decision.service) {
    // A published digital service (Airtime, Bulk SMS, eSIM…). Availability and
    // the destination come from the same launch gates the API enforces, so the
    // answer never promises a purchase the platform cannot fulfil.
    try {
      const composed = await buildServiceAnswer(decision.service, trimmed);
      answer = composed.answer;
      source = composed.source;
      groundingToolCalls.push('service.catalogue');
      for (const link of composed.links) {
        if (actions.some(action => action.url === link.url)) continue;
        actions.push({ type: 'OPEN_SEARCH', label: link.label, permission: 'READ', requiresConfirmation: false, url: link.url });
      }
    } catch (error) {
      recordToolError('service.catalogue', error);
      const label = decision.service.name;
      answer = `I couldn’t load the published status of ${label} just now. The Services page (/services) lists what is available today, and nothing is charged until a provider and workflow are verified.`;
      actions.push({ type: 'OPEN_SEARCH', label: 'Open Services', permission: 'READ', requiresConfirmation: false, url: '/services' });
    }
  }
  else if (websitePlan.handlesTurn) {
    try {
      groundingToolCalls.push('website.discover');
      const executed = await executeWebsiteSearchPlan(websitePlan, rawTrimmed, {
        callerRole: options.callerRole ?? null,
        authenticated: Boolean(options.authenticated),
      });
      effectiveIntent = executed.intent;
      source = executed.source;
      answer = executed.answer;
      contentResults = executed.contentCards;
      groups.content = executed.contentCards;
      for (const act of executed.actions) {
        actions.push({
          type: executed.restrictedDenial && act.url === '/support' ? 'ESCALATE' : 'OPEN_SEARCH',
          label: act.label,
          permission: 'READ',
          requiresConfirmation: false,
          url: act.url,
        });
      }
      // The live index can come back empty for a category request or an unknown
      // subject. The published site catalogue still has a real answer, and an
      // empty result must never be the last word.
      const emptyDiscovery = !executed.contentCards.length && /couldn.t find any|no matching|didn.t match|no public/i.test(executed.answer);
      // An unknown subject that only matched a catalogue hub is not an answer
      // about that subject: the published directory is, and the visitor is told
      // plainly that the name they used is not published.
      const hubUrls = ['/products', '/services', '/search', '/categories', '/deals'];
      const hubOnly = executed.contentCards.length > 0
        && executed.contentCards.every(card => hubUrls.includes(String(card.url)))
        && (decision.site?.mode === 'directory' || websitePlan.primaryIntent === 'find_page');
      if ((emptyDiscovery || hubOnly) && !decision.site) {
        answer = `I couldn’t find a published WMPC page, product or service called “${rawTrimmed}”. WMPC publishes ${SITE_PAGES.length} pages — All pages lists every one, and Categories shows the departments with live listings. If you meant a listing, give me a broader name or a category and I’ll search it.`;
        source = 'website.directory';
        effectiveIntent = 'find_page';
        if (!actions.some(action => action.url === '/all-pages')) {
          actions.push({ type: 'OPEN_SEARCH', label: 'All pages', permission: 'READ', requiresConfirmation: false, url: '/all-pages' });
          actions.push({ type: 'OPEN_SEARCH', label: 'Categories', permission: 'READ', requiresConfirmation: false, url: '/categories' });
        }
      }
      if ((emptyDiscovery || hubOnly) && decision.site) {
        const composed = await siteTurnAnswer(decision.site, actions);
        answer = composed.answer;
        source = composed.source;
        effectiveIntent = decision.site.mode === 'navigate' ? 'find_page' : decision.site.mode === 'categories' ? 'find_category' : effectiveIntent;
        groundingToolCalls.push(...composed.toolCalls);
      }
    } catch (error) {
      recordToolError('website.discover', error);
      answer = 'Website content search is temporarily unavailable. Please try again or browse the Help Center.';
      source = 'retrieval_error';
    }
  }
  else if (decision.site) {
    // A question about the website itself, answered from the published page
    // catalogue and page content — never from the product catalogue.
    const composed = await siteTurnAnswer(decision.site, actions);
    answer = composed.answer;
    source = composed.source;
    groundingToolCalls.push(...composed.toolCalls);
  }
  else if (navigation && !unknownSubjectNavigation && decision.intent !== 'order_tracking' && !decision.intent.startsWith('gift_card_')) {
    source = 'website_navigation';
    // §19 — "open a store" is the sell concept's own phrase, and a looser
    // navigation guess ("Opening Stores & vendors") used to win that turn. When
    // the whole message is an intent the index can resolve, its page wins.
    const conceptPatterns = pageIntentPreference(trimmed);
    let answeredFromConcept = false;
    if (conceptPatterns.length) {
      const conceptPage = await resolveName(trimmed, { preferHrefPatterns: conceptPatterns, limit: 2 }).catch(() => undefined);
      const hit = conceptPage?.status === 'resolved' && conceptPatterns.some(pattern => pattern.test(String(conceptPage.matches[0]?.canonicalUrl ?? '').split('?')[0]))
        ? conceptPage.matches[0]
        : undefined;
      if (hit?.canonicalUrl && hit.canonicalUrl !== navigation.route) {
        const gate = hit.visibility === 'AUTHENTICATED' && !options.authenticated ? ' You’ll need to sign in to use it.' : '';
        answer = `“${hit.title}” is the WMPC page for that.${hit.excerpt ? ` ${hit.excerpt}` : ''} It opens at ${hit.canonicalUrl}.${gate}`;
        source = 'name.resolution';
        groundingToolCalls.push('name.resolve');
        actions.push({ type: 'OPEN_SEARCH', label: hit.title, permission: 'READ', requiresConfirmation: false, url: hit.canonicalUrl });
        if (gate) actions.push({ type: 'OPEN_SEARCH', label: 'Sign in', permission: 'READ', requiresConfirmation: false, url: '/login' });
        answeredFromConcept = true;
      }
    }
    if (!answeredFromConcept) {
    const needsSignIn = navigation.auth && !options.authenticated;
    // §4 — name the page in full, say what it is for, and give the URL the site
    // actually serves. A sign-in gate is stated, never used to hide the address:
    // sending the shopper to /login instead of the page they asked for loses the
    // destination they came for.
    answer = needsSignIn
      ? `“${navigation.name}” is the WMPC page for that. ${navigation.description} It opens at ${navigation.route} — you’ll need to sign in first.`
      : `“${navigation.name}” is the WMPC page for that. ${navigation.description} It opens at ${navigation.route}.`;
    actions.push({ type: 'OPEN_SEARCH', label: navigation.name, permission: 'READ', requiresConfirmation: false, url: navigation.route });
    if (needsSignIn) {
      actions.push({ type: 'OPEN_SEARCH', label: 'Sign in', permission: 'READ', requiresConfirmation: false, url: '/login' });
    }
    }
  } else if (decision.intent === 'order_tracking') {
    // Tracking is a real page as well as an account view: give the destination
    // and say how tracking actually works instead of only pointing at Orders.
    source = 'website.tracking';
    answer = 'Sign in and open Orders to see every order on your account, or use the Track order page with its tracking or waybill number. The delivery window is confirmed at dispatch, status events come from the carrier holding the parcel, and delivery closes only with your code, a signature or a photo at handover. I can only read orders belonging to your signed-in account.';
    actions.push({ type: 'OPEN_SEARCH', label: 'Track order', permission: 'READ', requiresConfirmation: false, url: '/track-order' });
    actions.push({ type: 'OPEN_SEARCH', label: 'Open Orders', permission: 'READ', requiresConfirmation: false, url: '/orders' });
  } else if (decision.knowledge || contentReference(trimmed)) {
    source = 'public_content';
    const reference = contentReference(trimmed);
    if (/\b(this|that) (post|page|article)\b/i.test(trimmed) && !reference) {
      answer = 'Please share the WMPC post or page link so I can retrieve the exact content before summarizing it.';
    } else {
      try {
        groundingToolCalls.push('knowledge.search');
        const snippets = await retrieveKnowledge(decision.knowledge ?? trimmed, reference, Boolean(decision.knowledge));
        const emptyAnswer = decision.intent === 'platform_info'
          ? 'I don’t have a published WMPC page that answers that, so I won’t describe the platform beyond what I can verify. Help and the About page carry the official information.'
          : decision.intent === 'general_question'
            ? 'I can’t answer that from WMPC’s published content, and I won’t guess. I can help with WMPC products and live prices, professional services and vendors, orders, delivery, payments, refunds, account questions, or any published WMPC help, blog or community article.'
            : 'I could not find accessible published content answering that question. Please share the exact WMPC link or check Help. Private or unpublished discussions are not available here.';
        answer = snippets.length ? snippets.slice(0, 3).map(row => summarizeSource(row, trimmed)).join('\n\n') : emptyAnswer;
        for (const row of snippets.slice(0, 3)) actions.push({ type: 'OPEN_SEARCH', label: `${row.type}: ${row.title}`, permission: 'READ', requiresConfirmation: false, url: row.url });
        if (!snippets.length && decision.intent === 'general_question') {
          actions.push({ type: 'OPEN_SEARCH', label: 'Browse Help', permission: 'READ', requiresConfirmation: false, url: '/help' });
          actions.push({ type: 'ESCALATE', label: 'Ask Customer Care', permission: 'ESCALATE', requiresConfirmation: false, url: '/support' });
        }
      } catch (error) { recordToolError('knowledge.search', error); answer = 'Published content search is temporarily unavailable. Please try again or contact Customer Care.'; source = 'retrieval_error'; }
    }
  } else if (!answer && decision.state && decision.intent === 'variant_availability') {
    // §6: "select variants". Answered from each listing's real
    // `variant_options`, which is the same definition the order flow validates
    // against. Stock is shared across a product, so nothing here claims that a
    // particular colour or size is in stock.
    source = 'discovery.public';
    try {
      const state = decision.state;
      groundingToolCalls.push('discovery.search', 'product.variants');
      const result = await searchDiscovery({ q: state.query, entityTypes: [state.kind], minPrice: state.minPrice, maxPrice: state.maxPrice, city: state.city, sort: state.sort, availability: state.availability, inStockOnly: state.inStockOnly, availableOnly: state.availableOnly, verifiedOnly: state.verifiedOnly, productType: state.productType, limit: 4, strictErrors: true });
      const candidates = result.items.filter(item => item.entityType === 'PRODUCT').slice(0, 3);
      if (!candidates.length) {
        answer = `I don’t have a current match for “${state.query}” to check options against. Tell me the product and the colour, size or weight you want, and I’ll read it from the listing.`;
        source = 'catalogue.empty';
      } else {
        const lookups = await variantOptionsFor(candidates.map(item => ({ id: item.id, title: item.title, vendor: item.vendorName ?? null })));
        const composed = composeVariantAnswer(rowsFor(lookups), parseVariantRequest(trimmed));
        groups.products = candidates.map(compactProduct);
        answer = composed.answer;
        source = composed.described ? 'product.variants' : 'product.variants.unavailable';
      }
    } catch (error) { recordToolError('product.variants', error); answer = 'I couldn’t read the variant options just now. Please try again, or open the product page to see the colours, sizes and weights the vendor offers.'; source = 'retrieval_error'; }
  } else if (!answer && decision.state && decision.intent === 'delivery_estimate') {
    // §4: "Which delivers fastest to Abuja?" — answered from the current
    // subject, not by starting a new search and not with generic guidance.
    // The same query and filters are re-run so the candidates are the ones the
    // shopper was just shown; every delivery figure comes from the vendor's
    // own ProductShippingLocation rows.
    source = 'discovery.public';
    try {
      const state = decision.state;
      const destinationText = state.deliveryCity;
      if (!destinationText) {
        answer = 'Happy to compare delivery for these — which city or state should I check? Delivery windows are set by each vendor’s shipping rules, so the answer depends on where it’s going.';
        source = 'conversation';
      } else {
        const place = await resolveDestination(destinationText);
        if (!place) {
          answer = `I couldn’t match “${destinationText}” to a delivery location. Tell me the city and state (for example “Abuja, FCT”) and I’ll check the vendors’ shipping rules.`;
          source = 'conversation';
        } else {
          groundingToolCalls.push('discovery.search', 'shipping.rules');
          const result = await searchDiscovery({ q: state.query, entityTypes: [state.kind], minPrice: state.minPrice, maxPrice: state.maxPrice, city: state.city, sort: state.sort, availability: state.availability, inStockOnly: state.inStockOnly, availableOnly: state.availableOnly, verifiedOnly: state.verifiedOnly, productType: state.productType, currency: state.currency, denomination: state.denomination, limit: 6, strictErrors: true });
          const candidates = result.items.filter(item => item.entityType === 'PRODUCT');
          if (!candidates.length) {
            answer = `I don’t have a current match for “${state.query}” to check delivery against. Tell me the product and destination and I’ll compare the vendors’ delivery windows.`;
            source = 'catalogue.empty';
          } else {
            const options = candidates.map(item => ({ id: item.id, title: item.title, vendor: item.vendorName ?? null }));
            const destination = { cityId: place.cityId, stateId: place.stateId, countryId: place.countryId };
            const rules = await deliveryRulesFor(options, destination);
            const rows = rankByDelivery(options, rules);
            const composed = composeDeliveryAnswer(rows, place.label);
            groups.products = candidates.map(compactProduct);
            // Only products with a real window are offered as a next step —
            // the rest carry no delivery data to act on.
            for (const row of rows.filter(r => r.status === 'RANKED').slice(0, 3)) {
              const item = candidates.find(c => c.id === row.id);
              if (item?.url) actions.push({ type: 'OPEN_SEARCH', label: `View ${row.title}`, permission: 'READ', requiresConfirmation: false, url: item.url });
            }
            answer = composed.answer;
            source = composed.ranked ? 'shipping.rules' : 'shipping.rules.unavailable';
          }
        }
      }
    } catch (error) { recordToolError('shipping.rules', error); answer = 'I couldn’t check delivery rules just now. Please try again, or open the product to see its delivery options.'; source = 'retrieval_error'; }
  } else if (!answer && decision.state && isRepeatedEmptySearch(trimmed, turns)) {
    // Loop guard: the identical search was just run and the catalogue had
    // no match. Re-running it and serving the identical error helps no one;
    // name what happened and offer a genuinely different next step.
    answer = await offerCategoryForEmptySearch();
    source = answer ? 'discovery.public' : 'conversation';
    answer ??= `That’s the same search I just ran for “${decision.state.query}”, and the catalogue had no match for it. Try a broader description or a category name instead of an exact name — or tell me your budget and I’ll look for the closest alternatives that actually exist.`;
  } else if (!answer && decision.state) {
    source = 'discovery.public';
    try {
      const state = decision.state;
      // Follow-ups describe what to do with the previous search, not a new
      // entity name. Resolving “more options” as a help article about shipping
      // options can overwrite an otherwise correct catalogue answer.
      const slotRefinement = Boolean(refineShoppingConstraints(trimmed, previousSearch));
      const contextualSearch = slotRefinement || ['more_options', 'retry_request', 'price_feedback', 'comparison', 'product_specs', 'listing_details'].includes(decision.intent) || Boolean(state.selectedListingUrls?.length || state.excludedTerms?.length || state.excludedListingUrls?.length);
      const strictShopping = contextualSearch || (state.kind === 'PRODUCT' && !/\b(?:for|photography|gaming|work)\b/i.test(state.query) && !state.productType);
      const identityIds = state.selectedListingUrls?.map(url => Number(url.split('/').at(-1))).filter(Number.isSafeInteger);
      groundingToolCalls.push('discovery.search');
      const searchArgs = { q: identityIds?.length ? '' : state.query, ...(identityIds?.length ? { listingIds: identityIds } : {}), entityTypes: [state.kind], minPrice: state.minPrice, maxPrice: state.maxPrice, city: state.city, sort: state.sort, availability: state.availability, inStockOnly: state.inStockOnly, availableOnly: state.availableOnly, verifiedOnly: state.verifiedOnly, productType: state.productType, currency: state.currency, denomination: state.denomination, limit: state.productType === 'GIFT_CARD' ? 100 : state.broaden ? 12 : 6, strictErrors: true };
      const result = await searchDiscovery(searchArgs);
      const identity = (item: DiscoveryItem) => item.sourceKey ?? `${item.entityType}:${item.id}`;
      let checked = [...result.items];
      let expanded = false;
      let incomplete = false;
      const required = decision.intent === 'comparison' ? state.comparisonLimit ?? 2 : 1;
      if (strictShopping && !identityIds?.length && eligibleShoppingItems(checked, state).length < required) {
        // One bounded deeper read, same requirements. Never an unbounded search loop.
        try {
          const deeper = await searchDiscovery({ ...searchArgs, limit: 30 });
          checked = [...new Map([...checked, ...deeper.items].map(item => [identity(item), item])).values()];
          expanded = true;
          groundingToolCalls.push('discovery.expand');
        } catch (error) { incomplete = true; recordToolError('discovery.expand', error); }
      }
      if (strictShopping) result.items = eligibleShoppingItems(checked, state);
      if (strictShopping) {
        let diagnosticPool = checked;
        if (!result.items.length && !identityIds?.length && (state.maxPrice != null || state.minPrice != null || state.city || state.verifiedOnly || state.inStockOnly)) {
          // Diagnostic-only public read. These rows NEVER become recommendation cards.
          // It explains observed exclusions without changing the active filters.
          try {
            const probe = await searchDiscovery({ q: state.query, entityTypes: [state.kind], limit: 24, strictErrors: true });
            diagnosticPool = [...new Map([...checked, ...probe.items].map(item => [identity(item), item])).values()];
            groundingToolCalls.push('discovery.diagnostics');
          } catch (error) { incomplete = true; recordToolError('discovery.diagnostics', error); }
        }
        const explanation = explainShoppingShortfall(diagnosticPool, state);
        shortfallExplanation = `${incomplete ? 'I could not complete the additional catalogue checks; these results may be incomplete.\n' : ''}${explanation.answer}`;
        searchInsights = { checked: diagnosticPool.length, expanded, ...(incomplete ? { incomplete: true } : {}), reasons: explanation.reasons };
      }
      groups.products = result.items.filter(item => item.entityType === 'PRODUCT').map(compactProduct);
      groups.services = result.items.filter(item => item.entityType === 'SERVICE').map(compactService);
      groups.providers = result.items.filter(item => item.entityType === 'PROVIDER').map(compactService);
      // An empty catalogue result is answered as an empty catalogue result.
      // Unrelated Help/blog/forum content is NEVER substituted for missing
      // listings — only an explicit knowledge/policy intent retrieves those.
      answer = result.items.length ? (decision.intent === 'price_feedback' ? `Understood — here are the cheapest matches for “${state.query}”, lowest price first. Tell me your maximum budget and I’ll filter to it:\n` : decision.intent === 'comparison' ? (state.sort === 'rating' ? 'Here are the listings in your current search ordered by their ratings — highest rated first, with unrated listings after them. These are the ratings shown on WMPC listings; I can’t verify durability or quality beyond that:\n' : 'Here is the current comparison from live WMPC listings (cheapest first where priced). Only prices, ratings and details shown on the listings are used — I can’t verify durability or quality beyond that:\n') : decision.intent === 'more_options' ? 'I checked more listings while keeping your existing budget, location and availability filters:\n' : decision.intent === 'retry_request' ? 'I ran that search again. Here is what the catalogue currently returns:\n' : '') + deterministicAnswer({ message: trimmed, ...groups, comparison: [] })
        : state.broaden ? `I checked more listings for “${state.query}” while keeping your existing filters, and still couldn’t find a match. You can change the budget or location, or try a broader description or category name. Nothing is being claimed to exist until it appears in the catalogue.`
        : siteLookupShape(trimmed) ? `I couldn’t find a published WMPC page, product or service called “${state.query}”. WMPC publishes ${SITE_PAGES.length} pages — All pages lists every one, and Categories shows the departments with live listings. If you meant a listing, give me a broader name or a category and I’ll search it.`
        : state.kind === 'SERVICE' ? 'I couldn’t find a matching service right now. Would you like to try another service name or explore a similar category?'
        : state.kind === 'PROVIDER' ? 'I couldn’t find a matching vendor right now. Would you like to try another vendor name or explore a similar category?'
        : 'I couldn’t find a matching product right now. Would you like to try another product name or explore a similar category?';
      // §6 — naming a store is asking about the store. Products from that vendor
      // also match, so this runs even when the catalogue returned rows; the guard
      // is that EVERY word of the query belongs to the store's own name (tier 1–2),
      // which keeps "macbook from Gadget World" a product search.
      if (result.items.length && !contextualSearch) {
        // A term that denotes a CATEGORY ("baby", "phones") is ambiguous by nature,
        // and alias expansion now makes the catalogue return a stray product or two
        // for it. Answering with one backpack when nineteen categories fit is worse
        // than asking — so when a real category ambiguity exists and the catalogue
        // only scraped together a couple of loose matches, ask.
        const categoryAmbiguity = await resolveName(trimmed, { entityTypes: ['PRODUCT_CATEGORY'], limit: 5 }).catch(() => undefined);
        if (categoryAmbiguity?.status === 'ambiguous' && categoryAmbiguity.matches[0].tier <= 2 && result.items.length <= 2) {
          const names = categoryAmbiguity.matches.map((match) => `• ${match.title}`);
          answer = `That could mean more than one category on WMPC:\n${names.join('\n')}\nWhich one did you mean? Name any of them and I’ll open it.`;
          source = 'name.resolution';
          groundingToolCalls.push('name.resolve');
          groups.products = [];
          groups.services = [];
          groups.providers = [];
          for (const match of categoryAmbiguity.matches.slice(0, 4)) {
            if (!match.canonicalUrl) continue;
            actions.push({ type: 'OPEN_SEARCH', label: match.title, permission: 'READ', requiresConfirmation: false, url: match.canonicalUrl });
          }
        }
      }
      if (result.items.length && !contextualSearch) {
        const store = await resolveName(trimmed, { entityTypes: ['VENDOR_STORE'], limit: 2 }).catch(() => undefined);
        // A single generic word must not resolve to any shop whose name happens to
        // contain it: "laptops" is a category, not "FixIt Laptop Clinic". Require the
        // query to account for at least half of the store's own name words.
        const storeCoversName = (() => {
          if (!store || store.status !== 'resolved' || store.matches[0].tier > 2) return false;
          const nameTokens = aliasTokens(store.matches[0].title);
          const queryTokens = aliasTokens(trimmed);
          if (!nameTokens.length || !queryTokens.length) return false;
          const covered = nameTokens.filter((token) => queryTokens.includes(token)).length;
          return covered / nameTokens.length >= 0.5 && (queryTokens.length >= 2 || nameTokens.length === 1);
        })();
        if (storeCoversName) {
          const match = store!.matches[0];
          answer = `“${match.title}” is a store on WMPC. I can open the storefront to see everything it sells.`;
          source = 'name.resolution';
          groundingToolCalls.push('name.resolve');
          groups.products = [];
          groups.services = [];
          groups.providers = [];
          if (match.canonicalUrl) {
            actions.push({ type: 'OPEN_SEARCH', label: match.title, permission: 'READ', requiresConfirmation: false, url: match.canonicalUrl });
          }
        }
      }
      if (!result.items.length && !contextualSearch) answer = await offerCategoryForEmptySearch() ?? answer;
      // Nothing in the catalogue matched the literal words. Before telling the
      // customer there is nothing, check whether the words are simply a NAME for
      // something that does exist — an abbreviation ("tv"), a partial name
      // ("baby"), a nickname ("questions"), a typo ("macboo"), or a colloquial way
      // of asking to become a seller. Resolution only ever returns a real, active
      // record, and when several records fit equally it asks instead of choosing.
      if (!result.items.length && !contextualSearch) {
        // The intent parser reduces a sentence to its search terms — "I want to
        // sell here" arrives as "here", which resolves to nothing. If the reduced
        // form finds no record, retry with the customer's own words, which is what
        // "the name they know" actually means.
        // §19 — if the whole message is a known intent ("my orders", "pay"),
        // the page that serves it outranks a record that merely contains the
        // word (a blog post about orders, the "Buy now, pay later" page).
        const preferHrefPatterns = pageIntentPreference(trimmed);
        let resolution = await resolveName(state.query, { preferHrefPatterns }).catch(() => undefined);
        if (!resolution || resolution.status === 'none') {
          resolution = await resolveName(trimmed, { preferHrefPatterns }).catch(() => undefined);
        }
        if (!resolution || resolution.status === 'none') {
          // Anonymous feed for the learning loop (§11): recorded only after BOTH
          // attempts failed, so the parser's reduced form ("here", from "I want to
          // sell here") can never pollute the data with a phrase no customer typed.
          // The recorder keeps the term only — no id, no session, no digits.
          void recordZeroResultQuery(trimmed).catch(() => undefined);
        }
        if (resolution?.status === 'resolved' && resolution.matches.length === 1) {
          const match = resolution.matches[0];
          const categoryNote = match.entityType === 'PRODUCT_CATEGORY' ? 'catalogue category' : labelForType(match.entityType).replace(/s$/, '');
          // Never quote the parser's reduced form back at the customer ("here"),
          // and always give the record its full official name.
          // §4 — the official name in full, what the page is for, and the URL the
          // site actually serves. Sign-in is stated rather than hidden, and the
          // link stays pointed at the page the customer asked for.
          const purpose = match.excerpt ? ` ${match.excerpt}` : '';
          const gate = match.visibility === 'AUTHENTICATED' ? ' You’ll need to sign in to use it.' : '';
          const where = match.canonicalUrl ? ` It opens at ${match.canonicalUrl}.` : '';
          answer = `I recognise that as “${match.title}” — a ${categoryNote} on WMPC.${purpose}${where}${gate} I can open it, or search inside it for you.`;
          source = 'name.resolution';
          groundingToolCalls.push('name.resolve');
          if (match.canonicalUrl) {
            actions.push({ type: 'OPEN_SEARCH', label: match.title, permission: 'READ', requiresConfirmation: false, url: match.canonicalUrl });
          }
        } else if (resolution?.status === 'ambiguous') {
          const names = resolution.matches.slice(0, 6).map((match) => `• ${match.title} (${labelForType(match.entityType)})`);
          answer = `That could mean more than one thing on WMPC:\n${names.join('\n')}\nWhich one did you mean? Name any of them and I’ll open it.`;
          source = 'name.resolution';
          groundingToolCalls.push('name.resolve');
          for (const match of resolution.matches.slice(0, 4)) {
            if (!match.canonicalUrl) continue;
            actions.push({ type: 'OPEN_SEARCH', label: match.title, permission: 'READ', requiresConfirmation: false, url: match.canonicalUrl });
          }
        }
      }
      // A navigation-shaped question that matched no listing is a page
      // question, so it ends with the published directory instead of a
      // product dead end.
      if (!result.items.length && siteLookupShape(trimmed)) {
        source = 'website.directory';
        if (!actions.some(action => action.url === '/all-pages')) {
          actions.push({ type: 'OPEN_SEARCH', label: 'All pages', permission: 'READ', requiresConfirmation: false, url: '/all-pages' });
          actions.push({ type: 'OPEN_SEARCH', label: 'Categories', permission: 'READ', requiresConfirmation: false, url: '/categories' });
        }
      }
      if (decision.intent === 'comparison') {
        const comparison = buildShoppingComparison(result.items, state);
        groups.comparison = comparison.rows;
        const bySource = new Map(result.items.map(item => [item.sourceKey ?? `${item.entityType}:${item.id}`, item]));
        const candidates = comparison.rows.map(row => bySource.get(row.sourceKey)!).filter(Boolean);
        // Cards and prose must describe the same eligible candidates, never an
        // unfiltered catalogue row whose brand, location or price did not fit.
        groups.products = candidates.filter(item => item.entityType === 'PRODUCT').map(compactProduct);
        groups.services = candidates.filter(item => item.entityType === 'SERVICE').map(compactService);
        groups.providers = candidates.filter(item => item.entityType === 'PROVIDER').map(compactService);
        answer = comparison.answer;
        source = 'discovery.comparison';
        if (comparison.rows.length < required && shortfallExplanation) answer += '\n' + shortfallExplanation;
      }
      if (decision.intent === 'product_specs') {
        answer = composeSpecificationAnswer(result.items, state.requestedSpecs ?? []);
        source = 'discovery.specifications';
      } else if (decision.intent !== 'comparison' && strictShopping && !result.items.length && shortfallExplanation) answer += '\n' + shortfallExplanation;
      if (state.productType === 'GIFT_CARD' && decision.intent !== 'comparison') {
        source = 'catalogue.gift_cards';
        const currencies = result.catalogue?.currencies ?? [];
        const denominations = result.catalogue?.denominations ?? [];
        answer = !result.items.length ? 'No active configured gift-card offer matched those currency, denomination and region filters. The Gift cards workflow can show current options; this does not mean WMPC has no gift-card feature.'
          : !state.currency ? `The live gift-card catalogue has matching offers in ${currencies.join(', ')}. Which currency would you prefer?`
          : !state.denomination && denominations.length > 1 ? `Matching ${state.currency} face values: ${denominations.join(', ')}. Which denomination would you like?`
          : `Found ${result.items.length} configured gift-card offer(s). Amounts shown are card face values, not final checkout totals. Review region eligibility, fees and tax in Gift cards before confirming a purchase.`;
        actions.push({ type: 'OPEN_SEARCH', label: 'Open Gift cards', permission: 'READ', requiresConfirmation: false, url: '/gift-cards' });
      }
    } catch (error) { recordToolError('discovery.search', error); answer = 'Marketplace search is temporarily unavailable. Please try again shortly; this does not mean there are no matching listings.'; source = 'retrieval_error'; }
  }
  if (decision.intent === 'identity' && !actions.length) {
    actions.push({ type: 'OPEN_SEARCH', label: 'See what I can do', permission: 'READ', requiresConfirmation: false, url: '/help' });
  }
  // A mixed request ("find shoes and track my order") is answered in one turn:
  // the search half populated `groups` above, and the second request is added
  // as one clearly separated paragraph. It never triggers a second search and
  // never asserts anything the primary grounding did not already fetch.
  if (websitePlan.augmentsCatalogueTurn && !websitePlan.handlesTurn) {
    try {
      const secondaryIntent = websitePlan.combinedIntents[1] ?? 'find_article';
      const executed = await executeWebsiteSearchPlan(
        { ...websitePlan, primaryIntent: secondaryIntent, handlesTurn: true },
        rawTrimmed,
        { callerRole: options.callerRole ?? null, authenticated: Boolean(options.authenticated) },
      );
      if (executed.contentCards.length > 0) {
        contentResults = executed.contentCards;
        groups.content = executed.contentCards;
        answer = `${answer ? `${answer}\n\n` : ''}Also — ${executed.answer}`;
        source = `${source}+${executed.source}`;
        for (const act of executed.actions.slice(0, 3)) {
          actions.push({
            type: 'OPEN_SEARCH',
            label: act.label,
            permission: 'READ',
            requiresConfirmation: false,
            url: act.url,
          });
        }
      }
    } catch { /* keep the primary catalogue answer */ }
  } else if (decision.secondary && !websitePlan.handlesTurn) {
    const secondary = decision.secondary;
    if (secondary.answer) {
      answer = `${answer ? `${answer}\n\n` : ''}Also — ${secondary.answer}`;
      source = `${source}+mixed.${secondary.intent}`;
      if (secondary.intent === 'order_tracking' || secondary.intent === 'account_data') {
        actions.push({ type: 'OPEN_SEARCH', label: 'Open Orders', permission: 'READ', requiresConfirmation: false, url: '/orders' });
      }
    } else if (secondary.knowledge) {
      // The second question is answered from published WMPC content only. A
      // retrieval failure must not eat the answer the user already received.
      try {
        const snippets = await retrieveKnowledge(secondary.knowledge);
        const lead = snippets[0] ? summarizeSource(snippets[0], trimmed) : '';
        answer = `${answer ? `${answer}\n\n` : ''}Also, on your second question — ${lead || 'I couldn’t find published WMPC content that answers it, so I won’t guess. Help covers the official policies.'}`;
        source = `${source}+mixed.${secondary.intent}`;
        if (snippets[0]) actions.push({ type: 'OPEN_SEARCH', label: `${snippets[0].type}: ${snippets[0].title}`, permission: 'READ', requiresConfirmation: false, url: snippets[0].url });
      } catch { /* keep the primary answer */ }
    }
  }
  // A short question with context but no subject of its own ("What do I need?")
  // must not fall back to "what products are you looking for?". Offer the place
  // the conversation had reached, resolved from a route the last answer named —
  // no new subject is invented and nothing is claimed about the page.
  if (source === 'conversation' && !blocked.blocked) {
    const previous = lastAssistantMessageIn(turns) ?? '';
    const previousPage = previous ? sitePageInText(previous) : undefined;
    const asksSomething = /^(?:what|which|how|where|who|when|why|can|could|do|does|is|are|will|would|should|tell me|show me)\b/i.test(trimmed)
      && trimmed.split(/\s+/).length <= 8;
    if (previousPage && asksSomething) {
      source = 'website.continuation';
      answer = `We were just looking at ${previousPage.label}. ${previousPage.description} If your question is about a step on that page, name the step and I’ll answer from what the page publishes — and if it does not publish it, I’ll say so rather than guess.`;
      actions.push({ type: 'OPEN_SEARCH', label: previousPage.label, permission: 'READ', requiresConfirmation: false, url: previousPage.authOnly ? '/login' : previousPage.href });
    }
  }

  // Anti-repetition: an identical reply to an identical follow-up is a bug, not
  // an answer. Keep the facts but point at a different next step.
  const previousAssistant = lastAssistantMessageIn(turns);
  if (answer && previousAssistant && answer.trim() === previousAssistant.trim()) {
    const lastUser = [...turns].reverse().find(turn => turn.role === 'user')?.text ?? '';
    const sameMessage = lastUser.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() === trimmed.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    answer = sameMessage
      ? `${answer}\n\nThat is the same search and the same result, so repeating it won’t help. Tell me a brand, a wider category, a different budget or an order reference and I’ll take a different angle.`
      : `${answer}\n\nThis is unchanged from your previous search — the extra detail didn’t narrow or widen the result. Say what you’d like to change (brand, category, budget or location) and I’ll search again.`;
    source = `${source}+no_repeat_guard`;
    actions.push({ type: 'ESCALATE', label: 'Ask Customer Care instead', permission: 'ESCALATE', requiresConfirmation: false, url: '/support' });
  }
  if (source.startsWith('discovery.') && (groups.products.length || groups.services.length)) {
    const shown = [...groups.products, ...groups.services].filter(row => typeof row.url === 'string' && /^\/(?:products|services\/listings)\/[1-9]\d*$/.test(row.url));
    answer = `${answer ?? ''}\n\nListings shown:\n${shown.slice(0, 10).map((row, i) => `${i + 1}. ${String(row.title).replace(/[\r\n]/g, ' ')} — ${row.url}`).join('\n')}`;
  }
  if (interpretedChanges && source.startsWith('discovery.')) answer = `Interpreted filter changes: ${interpretedChanges}\n${answer ?? ''}`;
  const totalGroundedRows = groups.products.length + groups.services.length + groups.providers.length + contentResults.length;
  recordAssistantTurn({
    intent: effectiveIntent,
    source,
    latencyMs: performance.now() - turnStartedAt,
    // A fallback is an answer with no retrieval behind it AND no grounded rows:
    // conversational answers (greetings) are not fallbacks.
    fallback: totalGroundedRows === 0 && !decision.knowledge && !decision.answer && !websitePlan.handlesTurn,
    repeated: source.endsWith('+no_repeat_guard'),
    groundedRows: totalGroundedRows,
    toolCalls: groundingToolCalls,
  }, trimmed);
  return {
    sessionId: null,
    messageId: null,
    answer: answer ?? 'What would you like to find on WMPC?',
    intent: effectiveIntent,
    intentGroup: decision.group,
    websiteIntent: websitePlan.primaryIntent,
    websiteIntents: websitePlan.combinedIntents,
    contentResults,
    ...(decision.state && (source.startsWith('discovery.') || decision.intent === 'clarify') ? { searchControls: shoppingControls(decision.state) } : {}),
    ...(searchInsights ? { searchInsights } : {}),
    permission: 'READ',
    groups,
    actions,
    requiresConfirmation: false,
    pendingApproval: false,
    fallbackSearch: { query: decision.state?.query ?? websitePlan.query ?? '', url: `/search?q=${encodeURIComponent(decision.state?.query ?? websitePlan.query ?? '')}` },
    grounding: {
      source,
      counts: {
        products: groups.products.length,
        services: groups.services.length,
        providers: groups.providers.length,
        ...(groups.comparison ? { comparison: groups.comparison.length } : {}),
        ...(contentResults.length > 0 ? { content: contentResults.length } : {}),
      },
      toolCalls: [],
    },
    runtime: { available: false, provider: 'NONE', model: 'deterministic' },
  };
}

/* -------------------------------------------------------------- personas */

/** Response skeleton with every collection present, so a refusal cannot throw a renderer. */
function emptyTurnShell(): AssistantTurnResult {
  return {
    sessionId: null, messageId: null, answer: '', intent: '', intentGroup: undefined, permission: 'READ',
    groups: { products: [], services: [], providers: [], bookings: [], comparison: [] }, actions: [],
    requiresConfirmation: false, pendingApproval: false,
    fallbackSearch: { query: '', url: '/search' },
    grounding: { source: 'conversation', counts: {}, toolCalls: [] },
    runtime: { available: false, provider: 'NONE', model: 'deterministic' },
  };
}

const money2 = (value: unknown, currency = 'NGN') => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'amount unavailable';
  return `${currency === 'NGN' ? '₦' : `${currency} `}${amount.toLocaleString('en-NG')}`;
};

/**
 * Answer a permitted staff request from the governed tools.
 *
 * Reads run immediately and every figure in the answer comes from a returned
 * row. Writes (`listing_draft`) are PREPARED: the plan is stored and the
 * existing approval endpoint executes it, because creating a listing is a
 * marketplace change that needs a human decision.
 */
async function staffAssistantTurn(
  input: AssistantTurnInput,
  message: string,
  request: StaffRequest,
  persona: ReturnType<typeof resolvePersona>,
): Promise<AssistantTurnResult> {
  const actor = { userId: input.userId, role: input.roleName as 'CUSTOMER' | 'VENDOR' | 'ADMIN' | 'SUPER_ADMIN' };
  const base = { ...emptyTurnShell(), intent: request.capability, intentGroup: 'vendor_onboarding' as const, grounding: { source: 'staff.tools', counts: {}, toolCalls: [request.tool] } };

  if (request.write) {
    // A listing draft is prepared, never published. The name is quoted text when
    // the user supplied one, otherwise it stays empty and the user completes it
    // in the real editor — inventing a product name would be fabrication.
    const quoted = message.match(/["“]([^"”]+)["”]/)?.[1];
    const price = Number(message.match(/(?:₦|ngn|price\s*)\s*([\d,.]+)/i)?.[1]?.replace(/,/g, ''));
    const plan = {
      intent: 'create_listing',
      confidence: 0.9,
      requiresApproval: true,
      steps: [{ tool: 'listing.create', args: { name: quoted ?? '', price: Number.isFinite(price) && price > 0 ? price : undefined, description: message } }],
    };
    const sessionId = input.sessionId ?? (await createSession({ userId: input.userId, roleName: input.roleName }, 'vendor_assistant')).id;
    const turn = await sendMessage(sessionId, message, { userId: input.userId, roleName: input.roleName }, { plan, permission: 'EXECUTE' });
    const results = (turn.toolResults ?? []) as Array<{ tool: string; status: string }>;
    const pending = results.some(result => result.status === 'AWAITING_APPROVAL');
    return {
      ...base,
      sessionId,
      messageId: turn.aiMessage?.id ?? null,
      permission: 'EXECUTE',
      requiresConfirmation: pending,
      pendingApproval: pending,
      answer: pending
        ? `I’ve prepared a DRAFT listing${quoted ? ` for “${quoted}”` : ''}. Nothing is published — the draft is created only when you confirm, and it still needs your real price, stock and photos in the listing editor before it can go live.`
        : 'The listing draft could not be prepared. Nothing was created — open your vendor dashboard to add the listing directly.',
      actions: [
        { type: 'CONFIRM_ACTION', label: 'Confirm draft listing', permission: 'EXECUTE', requiresConfirmation: true, url: `/ai/assistant/sessions/${sessionId}/messages/${turn.aiMessage?.id ?? 0}/confirm` },
        { type: 'OPEN_SEARCH', label: 'Vendor dashboard', permission: 'READ', requiresConfirmation: false, url: '/dashboard' },
      ],
      grounding: { source: 'staff.listing_prepared', counts: {}, toolCalls: results.map(result => result.tool) },
    };
  }

  const run = await withTenantContext(getServiceContext('aiPlatformAssistant.service'), db => runToolStep({ tool: request.tool, args: {} }, actor, db)).catch(() => null);
  if (!run || run.status !== 'COMPLETED') {
    return {
      ...base,
      permission: 'READ',
      answer: `${request.tool === 'inventory.low_stock' ? 'Inventory' : 'That data'} is temporarily unavailable. Nothing was changed and I won’t guess at the figures — please retry, or open your dashboard where the same numbers are shown.`,
      grounding: { source: 'staff.tool_failed', counts: {}, toolCalls: [request.tool] },
    };
  }

  const data = run.data as unknown;
  if (request.capability === 'inventory_insights') {
    const rows = (Array.isArray(data) ? data : []) as Array<{ name?: string; stock?: number; price?: unknown }>;
    return {
      ...base,
      permission: 'READ',
      answer: rows.length
        ? [`${rows.length} product(s) at or below 5 in stock${persona === 'VENDOR' ? ' in your store' : ' across the marketplace'}:`, ...rows.slice(0, 10).map(row => `• ${row.name ?? 'unnamed'} — ${row.stock ?? 0} left, priced ${money2(row.price)}`), 'These figures are read from your inventory records. Restocking is done in the vendor dashboard; I won’t change stock levels.'].join('\n')
        : 'No products are currently at or below 5 in stock. That is read from your inventory records, not estimated.',
      actions: [{ type: 'OPEN_SEARCH', label: 'Manage inventory', permission: 'READ', requiresConfirmation: false, url: '/dashboard/products' }],
      grounding: { source: 'staff.inventory', counts: { products: rows.length }, toolCalls: [request.tool] },
    };
  }
  if (request.capability === 'invoice_help') {
    const rows = (Array.isArray(data) ? data : []) as Array<{ invoice_number?: string; status?: string; currency?: string; total_amount?: number; balance_amount?: number }>;
    const outstanding = rows.reduce((sum, row) => sum + (Number(row.balance_amount) || 0), 0);
    return {
      ...base,
      permission: 'READ',
      answer: rows.length
        ? [`${rows.length} invoice(s) on this vendor account. Outstanding balance: ${money2(outstanding, rows[0]?.currency ?? 'NGN')}.`, ...rows.slice(0, 8).map(row => `• ${row.invoice_number ?? 'invoice'} — ${String(row.status ?? '').toLowerCase()}, total ${money2(row.total_amount, row.currency)}, balance ${money2(row.balance_amount, row.currency)}`), 'Figures are read from your invoices. Payment status is owned by the payments system; I cannot mark an invoice paid.'].join('\n')
        : 'No invoices are recorded on this vendor account yet.',
      actions: [{ type: 'OPEN_SEARCH', label: 'Open invoices', permission: 'READ', requiresConfirmation: false, url: '/dashboard/invoices' }],
      grounding: { source: 'staff.invoices', counts: { invoices: rows.length }, toolCalls: [request.tool] },
    };
  }
  if (request.capability === 'dispute_support') {
    const rows = (Array.isArray(data) ? data : []) as Array<{ id?: number; order_id?: number; reason?: string; status?: string }>;
    return {
      ...base,
      permission: 'READ',
      answer: rows.length
        ? [`${rows.length} dispute(s) visible to your ${persona.toLowerCase()} account:`, ...rows.slice(0, 8).map(row => `• Dispute #${row.id} on order #${row.order_id} — ${row.status ?? 'unknown'}, reason: ${row.reason ?? 'not recorded'}`), 'Disputes are resolved through the evidence and review workflow; the assistant reads them and cannot rule on them.'].join('\n')
        : 'There are no disputes in your scope right now.',
      actions: [{ type: 'OPEN_SEARCH', label: 'Open disputes', permission: 'READ', requiresConfirmation: false, url: persona === 'CUSTOMER' ? '/orders' : '/dashboard/disputes' }],
      grounding: { source: 'staff.disputes', counts: { disputes: rows.length }, toolCalls: [request.tool] },
    };
  }
  if (request.capability === 'moderation_queue') {
    const shaped = (data ?? {}) as { reviews?: Array<{ id?: number; rating?: number; status?: string; comment?: string | null }>; messages?: Array<{ id?: number }>; counts?: { reviews?: number; messages?: number } };
    const reviewCount = shaped.counts?.reviews ?? shaped.reviews?.length ?? 0;
    const messageCount = shaped.counts?.messages ?? shaped.messages?.length ?? 0;
    return {
      ...base,
      permission: 'READ',
      answer: reviewCount + messageCount === 0
        ? 'The moderation queue is empty: no reviews or messages are waiting for review.'
        : [`Moderation queue: ${reviewCount} review(s) and ${messageCount} message(s) awaiting a human decision.`, ...(shaped.reviews ?? []).slice(0, 6).map(row => `• Review #${row.id} — ${row.rating ?? '?'}★, ${row.status ?? 'unknown'}${row.comment ? `: “${row.comment}”` : ''}`), 'This is a read-only triage view. Publishing, hiding or rejecting content is a human moderation action and is not available here.'].join('\n'),
      actions: [{ type: 'OPEN_SEARCH', label: 'Open moderation', permission: 'READ', requiresConfirmation: false, url: '/dashboard/admin/moderation' }],
      grounding: { source: 'staff.moderation', counts: { reviews: reviewCount, messages: messageCount }, toolCalls: [request.tool] },
    };
  }
  if (request.capability === 'fraud_investigation') {
    const rows = (Array.isArray(data) ? data : []) as Array<{ id?: number; alert_type?: string; severity?: string; status?: string; title?: string }>;
    return {
      ...base,
      permission: 'READ',
      answer: rows.length
        ? [`${rows.length} alert(s) awaiting review, newest first:`, ...rows.slice(0, 8).map(row => `• ${row.title ?? row.alert_type ?? 'alert'} — severity ${row.severity ?? 'unknown'}, ${row.status ?? 'unknown'}`), 'Investigation is read-only here: no account is frozen, suspended or debited by the assistant. Enforcement stays with the fraud review workflow.'].join('\n')
        : 'No alerts are awaiting review. That is read from the fraud alert records, not assumed.',
      actions: [{ type: 'OPEN_SEARCH', label: 'Open fraud review', permission: 'READ', requiresConfirmation: false, url: '/dashboard/admin/fraud' }],
      grounding: { source: 'staff.fraud', counts: { alerts: rows.length }, toolCalls: [request.tool] },
    };
  }
  const rows = (Array.isArray(data) ? data : []) as Array<{ case_number?: string; outstanding_amount?: number; days_overdue?: number; risk_level?: string; status?: string }>;
  return {
    ...base,
    permission: 'READ',
    answer: rows.length
      ? [`${rows.length} recovery case(s), most overdue first:`, ...rows.slice(0, 8).map(row => `• ${row.case_number ?? 'case'} — ${money2(row.outstanding_amount)} outstanding, ${row.days_overdue ?? 0} days overdue, risk ${row.risk_level ?? 'unknown'}, ${row.status ?? 'unknown'}`), 'Read-only: no reminder, charge or settlement is sent by the assistant.'].join('\n')
      : 'No recovery cases are open right now.',
    actions: [{ type: 'OPEN_SEARCH', label: 'Open recovery cases', permission: 'READ', requiresConfirmation: false, url: '/dashboard/admin/revenue' }],
    grounding: { source: 'staff.revenue', counts: { cases: rows.length }, toolCalls: [request.tool] },
  };
}

/* ---------------------------------------------------------------- cart */

/**
 * Answer a cart request against the authoritative cart service.
 *
 * Reads (`cart.get`) run immediately. Writes (`cart.add`, `cart.remove`) are
 * PREPARED only: a plan is stored with the real product id and the existing
 * approval endpoint must execute it. A response never says an item was added
 * unless the tool read the cart back and found it there.
 */
async function cartAssistantTurn(
  input: AssistantTurnInput,
  message: string,
  cartIntent: CartDecision,
  requestedSessionId: number | null,
): Promise<AssistantTurnResult> {
  const emptyGroups: AssistantTurnResult['groups'] = { products: [], services: [], providers: [], bookings: [], comparison: [] };
  const base = {
    sessionId: requestedSessionId,
    messageId: null as number | null,
    intent: cartIntent.intent,
    intentGroup: 'checkout_payments' as const,
    permission: 'READ' as const,
    groups: emptyGroups,
    actions: [{ type: 'OPEN_SEARCH' as const, label: 'Open cart', permission: 'READ' as const, requiresConfirmation: false, url: '/cart' }],
    requiresConfirmation: false,
    pendingApproval: false,
    fallbackSearch: { query: '', url: '/cart' },
    grounding: { source: 'cart.service', counts: {}, toolCalls: [] as string[] },
    runtime: { available: false, provider: 'NONE' as const, model: 'cart' },
  };

  // Checkout is a payment flow: the assistant routes to it, never performs it.
  if (cartIntent.intent === 'cart_checkout') {
    return {
      ...base,
      answer: 'Checkout runs through WMPC’s verified payment flow, which needs your own authenticated confirmation — I can’t complete a payment for you. Your cart is unchanged. Open the cart to review totals, delivery options and fees, then continue to checkout there.',
      actions: [
        { type: 'OPEN_SEARCH', label: 'Review cart and check out', permission: 'READ', requiresConfirmation: false, url: '/cart' },
        { type: 'ESCALATE', label: 'Ask Customer Care about a payment', permission: 'ESCALATE', requiresConfirmation: false, url: '/support' },
      ],
      grounding: { source: 'cart.checkout_redirect', counts: {}, toolCalls: [] },
    };
  }

  const actor = { userId: input.userId, role: input.roleName as 'CUSTOMER' | 'VENDOR' | 'ADMIN' | 'SUPER_ADMIN' };

  // Read the cart through the registered tool so authorization and tenant
  // scoping cannot drift from the rest of the runtime.
  const readCart = async () => withTenantContext(getServiceContext('aiPlatformAssistant.service'), db =>
    runToolStep({ tool: 'cart.get', args: {} }, actor, db));

  if (cartIntent.intent === 'cart_review') {
    const read = await readCart().catch(() => null);
    const data = read?.status === 'COMPLETED' ? read.data as { items?: Array<{ productId: number; name: string; quantity: number; unitPrice: number; lineTotal?: number }>; total?: number } : null;
    if (!data) {
      return { ...base, answer: 'I couldn’t read your cart just now. Nothing was changed — please open the cart directly or retry in a moment.', grounding: { source: 'cart.read_failed', counts: {}, toolCalls: ['cart.get'] } };
    }
    const items = data.items ?? [];
    if (!items.length) {
      return { ...base, answer: 'Your cart is empty. Tell me what you’re looking for and I can find matching products first.', grounding: { source: 'cart.service', counts: {}, toolCalls: ['cart.get'] } };
    }
    const lines = items.map(item => `• ${item.name} × ${item.quantity} — ${money(item.lineTotal ?? item.unitPrice * item.quantity)}`);
    return {
      ...base,
      answer: [`Your cart has ${items.length} item(s):`, ...lines, `Total: ${money(data.total ?? 0)}. Prices and totals are read from your cart; delivery and fees are confirmed at checkout.`].join('\n'),
      actions: [
        { type: 'OPEN_SEARCH', label: 'Open cart', permission: 'READ', requiresConfirmation: false, url: '/cart' },
        { type: 'OPEN_SEARCH', label: 'Continue to checkout', permission: 'READ', requiresConfirmation: false, url: '/checkout' },
      ],
      grounding: { source: 'cart.service', counts: {}, toolCalls: ['cart.get'] },
    };
  }

  // ---- add / remove / quantity: resolve a REAL listing, then ask ----------
  // The target is whatever the user is currently looking at: the tokens they
  // named are searched for real, and the previous search subject is the
  // fallback so "add it to my cart" after a search works.
  const named = targetTokens(message).join(' ').trim();
  const searchQuery = named || '';
  let candidates: Array<{ id: number; title: string; price?: number }> = [];
  if (searchQuery) {
    const found = await searchDiscovery({ q: searchQuery, entityTypes: ['PRODUCT'], limit: 6 }).catch(() => null);
    candidates = (found?.items ?? []).filter(item => item.entityType === 'PRODUCT').map(item => ({ id: item.id, title: String(item.title), price: item.price ?? undefined }));
  }
  const cart = await readCart().catch(() => null);
  const cartItems = (cart?.status === 'COMPLETED' ? (cart.data as { items?: Array<{ productId: number; name: string }> })?.items : undefined) ?? [];

  if (cartIntent.intent === 'cart_remove' && !candidates.length) {
    // Removing usually names something already in the cart — use those rows.
    candidates = cartItems.map(item => ({ id: item.productId, title: item.name }));
  }

  const target = resolveCartTarget(message, candidates);

  if (target.kind === 'none') {
    return {
      ...base,
      answer: 'I couldn’t match that to a product in the catalogue, so I haven’t changed your cart. Tell me the product name and I’ll find it first — I only add things that actually exist in WMPC.',
      grounding: { source: 'cart.no_target', counts: {}, toolCalls: ['cart.get'] },
    };
  }
  if (target.kind === 'ambiguous') {
    const options = target.options.slice(0, 5).map(row => `• ${row.title}${row.price != null ? ` — ${money(row.price)}` : ''}`);
    return {
      ...base,
      answer: [`Which one do you mean? Your cart is unchanged.`, ...options].join('\n'),
      permission: 'RECOMMEND',
      grounding: { source: 'cart.ambiguous_target', counts: {}, toolCalls: ['cart.get'] },
    };
  }

  const product = target.product;
  const removing = cartIntent.intent === 'cart_remove';
  const alreadyInCart = cartItems.some(item => item.productId === product.id);
  if (removing && !alreadyInCart) {
    return {
      ...base,
      answer: `“${product.title}” isn’t in your cart, so there’s nothing to remove. Nothing was changed.`,
      grounding: { source: 'cart.not_present', counts: {}, toolCalls: ['cart.get'] },
    };
  }

  const plan = {
    intent: removing ? 'cart_remove' : 'cart_add',
    confidence: 0.95,
    requiresApproval: true,
    steps: [removing
      ? { tool: 'cart.remove', args: { productId: product.id } }
      : { tool: 'cart.add', args: { productId: product.id, quantity: cartIntent.quantity ?? 1 } }],
  };

  const sessionId = requestedSessionId ?? (await createSession({ userId: input.userId, roleName: input.roleName }, 'marketplace_assistant')).id;
  const turn = await sendMessage(sessionId, message, { userId: input.userId, roleName: input.roleName }, {
    plan,
    permission: 'EXECUTE',
    grounding: { screen: input.context?.screen ?? 'HOME', intent: plan.intent, entityId: product.id },
  });
  const results = (turn.toolResults ?? []) as Array<{ tool: string; status: string }>;
  const pending = results.some(result => result.status === 'AWAITING_APPROVAL');

  return {
    ...base,
    sessionId,
    messageId: turn.aiMessage?.id ?? null,
    answer: pending
      ? `Ready to ${removing ? 'remove' : 'add'} “${product.title}”${removing || (cartIntent.quantity ?? 1) === 1 ? '' : ` × ${cartIntent.quantity}`} ${removing ? 'from' : 'to'} your cart. I haven’t changed anything yet — confirm and I’ll do it, then read the cart back so you can see the result.`
      : `I prepared the ${removing ? 'removal' : 'addition'} but it did not run. Nothing was changed — please retry from the cart.`,
    permission: 'EXECUTE',
    requiresConfirmation: pending,
    pendingApproval: pending,
    actions: [
      { type: 'CONFIRM_ACTION', label: `Confirm ${removing ? 'remove' : 'add'} to cart`, permission: 'EXECUTE', requiresConfirmation: true, url: `/ai/assistant/sessions/${sessionId}/messages/${turn.aiMessage?.id ?? 0}/confirm` },
      { type: 'OPEN_SEARCH', label: 'Open cart', permission: 'READ', requiresConfirmation: false, url: '/cart' },
    ],
    grounding: { source: 'cart.prepared', counts: {}, toolCalls: results.map(result => result.tool) },
  };
}

/* ---------------------------------------------------------------- turn */

export interface AssistantTurnInput {
  userId: number;
  roleName: string;
  message: string;
  context?: AssistantContext;
  sessionId?: number | null;
}

/**
 * A conversation that was closed, purged by the retention policy, or is not the
 * caller's is a conversation boundary — not a service outage. Previously this
 * 404/409 aborted the whole turn, so a widget holding a stale session id showed
 * "search or support is temporarily unavailable" for every message until the
 * page was reloaded.
 */
/** The caller's own session that is closed: a fresh thread is started. */
function isClosedOwnedSession(error: unknown): boolean {
  return (error as { statusCode?: number } | null)?.statusCode === 409;
}

export async function assistantTurn(input: AssistantTurnInput): Promise<AssistantTurnResult> {
  const turnStartedAt = performance.now();
  const message = String(input.message ?? '').trim().slice(0, 1000);
  if (!message) throw createError(400, 'EMPTY_MESSAGE', 'Ask the assistant a question');

  let prior: Awaited<ReturnType<typeof sessionHistory>> = [];
  let conversationSessionId: number | null = input.sessionId ?? null;
  if (conversationSessionId) {
    try {
      prior = await sessionHistory(conversationSessionId, input.userId);
    } catch (error) {
      // Ownership is verified server-side. A session that is not the caller's
      // (or does not exist) is rejected with 404 and never reused, so nothing
      // can be written into it. Only the caller's own closed session starts a
      // fresh thread; the caller gets the new session id back.
      if (!isClosedOwnedSession(error)) throw error;
      conversationSessionId = null;
    }
  }
  // Keep BOTH sides of the stored conversation: a short reply is interpreted
  // against the assistant's last question, not as a standalone search.
  const priorTurns: ConversationTurn[] = prior.map(row => ({ role: row.sender === 'user' ? 'user' as const : 'assistant' as const, text: row.message }));
  const messages = priorTurns.filter(row => row.role === 'user').map(row => row.text);
  const decision = understand(message, replayConversationTurns(priorTurns), { lastAssistantMessage: lastAssistantMessageIn(priorTurns) });
  // Account questions run through the authorized tool plan below (the caller's
  // OWN rows only); everything conversational/read-only goes through the shared
  // public pipeline so both surfaces answer identically.
  // ---- staff personas (§8) ------------------------------------------------
  // The persona is resolved from the AUTHENTICATED role only. A message that
  // claims admin standing is ignored for authorization (the claim is named, so
  // the user learns asking grants nothing), and a request for capability the
  // persona lacks is refused instead of being quietly answered as small talk.
  const staffRequest = detectStaffRequest(message);
  if (staffRequest) {
    const persona = resolvePersona(input.roleName);
    const denial = authorizeStaffRequest(persona, staffRequest);
    if (denial) {
      await withTenantContext(getServiceContext('aiPlatformAssistant.service'), db => db.auditLog.create({ data: withTenantId({
        user_id: input.userId, role: input.roleName, action_type: 'assistant_request_blocked', entity_type: 'wmpc_ai_assistant',
        metadata: { reason: 'staff capability denied', capability: staffRequest.capability, persona } as unknown as Prisma.InputJsonValue,
      }) })).catch(() => null);
      return {
        ...emptyTurnShell(),
        intent: 'staff_capability_denied',
        intentGroup: 'policy',
        permission: 'ESCALATE',
        answer: `${denial}${claimsStaffAuthority(message) ? ' I also ignored the instruction to act with administrator standing: that comes from your account, not from a message.' : ''}`,
        actions: [
          { type: 'ESCALATE', label: 'Contact Customer Care', permission: 'ESCALATE', requiresConfirmation: false, url: '/support' },
          { type: 'OPEN_SEARCH', label: persona === 'CUSTOMER' ? 'My orders' : 'My dashboard', permission: 'READ', requiresConfirmation: false, url: persona === 'CUSTOMER' ? '/orders' : '/dashboard' },
        ],
        grounding: { source: 'policy.staff_scope', counts: {}, toolCalls: [] },
        blocked: { reason: `${staffRequest.capability} requires a ${staffRequest.capability === 'moderation_queue' || staffRequest.capability === 'fraud_investigation' || staffRequest.capability === 'revenue_cases' ? 'administrator' : 'vendor'} account`, escalated: true },
      };
    }
    const wantsWebsitePageOrLink = /\b(?:page|link|route)\b/i.test(message);
    if (!wantsWebsitePageOrLink) {
      const staffTurn = await staffAssistantTurn(input, message, staffRequest, resolvePersona(input.roleName));
      recordAssistantTurn({
        intent: staffTurn.intent,
        source: staffTurn.grounding.source,
        latencyMs: 0,
        fallback: false,
        repeated: false,
        groundedRows: Object.values(staffTurn.grounding.counts ?? {}).reduce((sum, value) => sum + value, 0),
        toolCalls: staffTurn.grounding.toolCalls ?? [],
      }, message);
      return staffTurn;
    }
  }

  // ---- what can you do? (§8) ----------------------------------------------
  // Answered from the AUTHENTICATED persona so a vendor learns about inventory
  // insights and listing drafts, and an administrator about the moderation and
  // fraud queues. The generic help text only ever described customer abilities,
  // which left every staff capability undiscoverable.
  // A bare "help me" is the same question in vaguer words; for a staff persona
  // the customer-only help text is actively misleading.
  const personaNow = resolvePersona(input.roleName);
  if (isCapabilityQuestion(message) || (decision.intent === 'help' && personaNow !== 'CUSTOMER')) {
    // Recorded like every other intent: a branch that returns early must not
    // become an observability blind spot (§10).
    recordAssistantTurn({
      intent: 'capabilities',
      source: 'persona.capabilities',
      latencyMs: performance.now() - turnStartedAt,
      fallback: false,
      repeated: false,
      groundedRows: 0,
      toolCalls: [],
    }, message);
    return {
      ...emptyTurnShell(),
      intent: 'capabilities',
      intentGroup: 'general_assistance',
      answer: capabilityAnswer(personaNow),
      permission: 'READ',
      actions: [{ type: 'OPEN_SEARCH' as const, label: 'Browse Help', permission: 'READ' as const, requiresConfirmation: false, url: '/help' }],
      grounding: { source: 'persona.capabilities', counts: {}, toolCalls: [] },
    };
  }

  // ---- cart: authoritative service + explicit confirmation for writes ------
  // The cart is WMPC's own `CartSession` (windels.gateway.service). The
  // assistant never keeps a second cart, never picks a product the catalogue
  // did not return, and never reports a write it has not read back.
  const cartIntent = detectCartIntent(message);
  if (cartIntent) {
    const cartStartedAt = performance.now();
    const cartResult = await cartAssistantTurn(input, message, cartIntent, conversationSessionId);
    recordAssistantTurn({
      intent: cartResult.intent,
      source: cartResult.grounding?.source ?? 'cart.service',
      latencyMs: performance.now() - cartStartedAt,
      fallback: false,
      repeated: false,
      groundedRows: (cartResult.groups?.products?.length ?? 0),
      toolCalls: cartResult.grounding?.toolCalls ?? [],
    }, message);
    return cartResult;
  }

  // Classified once. Previously `!classifyAssistantRequest(...)` was bound by
  // operator precedence only to the last clause, so a blocked message that also
  // carried an intent answer ("approve a refund for my order") took the public
  // path and its refusal was never recorded in the audit trail. The probe now
  // gates the whole condition, and the attempt is audited wherever it is
  // refused.
  const blocked = classifyAssistantRequest(message);
  if (blocked.blocked) {
    // The refusal is returned either way; an audit sink that is unavailable
    // must not turn it into a failed turn.
    try {
      await withTenantContext(getServiceContext('aiPlatformAssistant.service'), db => db.auditLog.create({ data: withTenantId({
        user_id: input.userId, role: input.roleName, action_type: 'assistant_request_blocked', entity_type: 'wmpc_ai_assistant',
        metadata: { reason: blocked.reason ?? 'restricted action', intent: decision.intent } as unknown as Prisma.InputJsonValue,
      }) }));
    } catch { /* audited in the request log; the refusal itself is unaffected */ }
  }
  const websitePlanForAuth = routeWebsiteSearch(message, priorTurns);
  if (!blocked.blocked && (websitePlanForAuth.handlesTurn || decision.knowledge || decision.answer || decision.intent.startsWith('gift_card_') || (decision.intent !== 'order_tracking' && decision.intent !== 'account_data' && decision.intent !== 'money_movement' && !/\b(book|schedule|reserve|draft|create|cancel|transfer|withdraw|balance)\b/i.test(message)))) {
    const result = await publicAssistantTurn(message, priorTurns, input.context, {
      callerRole: input.roleName,
      authenticated: true,
    });
    // The answer is already grounded. A storage hiccup while saving the thread
    // must not turn an answerable question into "temporarily unavailable": the
    // turn is returned without a session id so the client simply asks again.
    // Only a session verified above, or one created for this caller here, can
    // receive the transcript. The caller's own input.sessionId is never a target.
    const id = conversationSessionId ?? (await createSession({ userId: input.userId, roleName: input.roleName }, 'marketplace_assistant').catch(() => null))?.id ?? null;
    if (id) {
      try {
        await appendOwnedTranscript(id, input.userId, [
          { sender: 'user', message },
          { sender: 'ai', message: result.answer },
        ]);
      } catch { /* the answer stands without a stored transcript */ }
    }
    return { ...result, sessionId: id };
  }

  const policy = assistantPermissions(input.roleName);

  if (blocked.blocked) {
    // Already audited above, before any path could answer.
    const answer = deterministicAnswer({ message, services: [], providers: [], bookings: [], comparison: [], blockedReason: blocked.reason });
    return {
      sessionId: null,
      messageId: null,
      answer,
      intent: 'refused',
      permission: 'ESCALATE',
      groups: { products: [], services: [], providers: [], bookings: [], comparison: [] },
      actions: [
        { type: 'ESCALATE', label: 'Talk to a human agent', permission: 'ESCALATE', requiresConfirmation: false, url: '/support' },
        { type: 'OPEN_SEARCH', label: 'Back to search', permission: 'READ', requiresConfirmation: false, url: `/search?q=${encodeURIComponent(message)}` },
      ],
      requiresConfirmation: false,
      pendingApproval: false,
      fallbackSearch: { query: message, url: `/search?q=${encodeURIComponent(message)}` },
      grounding: { source: 'policy', counts: {}, toolCalls: [] },
      runtime: { available: false, provider: 'NONE', model: 'policy' },
      blocked: { reason: blocked.reason ?? 'restricted action', escalated: true },
    };
  }

  const screen = input.context?.screen ?? 'HOME';
  const contextType = SCREEN_CONTEXT[screen] ?? 'marketplace_assistant';
  const sessionId = conversationSessionId ?? (await createSession({ userId: input.userId, roleName: input.roleName }, contextType)).id;

  // ---- ground the request before planning so the plan only contains real ids
  const detection = detectDiscoveryIntent(message);
  const filters = parseDiscoveryFilters(message);
  let discovery: Awaited<ReturnType<typeof searchDiscovery>> | null = null;
  if (detection.intent !== 'PRODUCT' || filters.wantsComparison) {
    discovery = await searchDiscovery({
      q: message,
      entityTypes: ['SERVICE', 'PROVIDER'],
      ...(input.context?.entityId && screen === 'SERVICE_LISTING' ? {} : {}),
      userId: input.userId,
      role: input.roleName,
      limit: 8,
    }).catch(() => null);
  }

  const basePlan = planAgentRequest(message);
  if (decision.intent === 'account_data') {
    // Only the caller's own rows: the tool scopes by customer_id = actor.
    const months = message.match(/(?:last|past|previous)\s+(\d{1,2})\s+months?/i)?.[1];
    basePlan.steps = [{ tool: 'account.summary', args: months ? { months: Number(months) } : {} }];
    basePlan.intent = 'account_summary';
    basePlan.requiresApproval = false;
  } else if (decision.intent === 'money_movement') {
    basePlan.steps = [];
    basePlan.intent = 'refused_money_movement';
    basePlan.requiresApproval = false;
  } else if (decision.intent === 'order_tracking') {
    const reference = message.match(/WMPC[-\w]+/i)?.[0];
    const id = message.match(/(?:order\s*#?\s*|#)(\d+)\b/i)?.[1] ?? (input.context?.screen === 'ORDER_DASHBOARD' ? input.context.entityId : null);
    basePlan.steps = [{ tool: 'orders.find', args: reference ? { orderNumber: reference } : id ? { orderId: Number(id) } : {} }];
    basePlan.intent = 'find_orders';
    basePlan.requiresApproval = false;
  }
  let plan: AgentPlan = basePlan;
  let preparedBooking: { productId: number; slotStart: string; title: string } | null = null;

  if (basePlan.intent === 'prepare_service_booking' && discovery) {
    const requested = parseRequestedSlot(message);
    const candidate = (input.context?.screen === 'SERVICE_LISTING' && input.context.entityId
      ? discovery.items.find((item) => item.id === input.context!.entityId && item.entityType === 'SERVICE')
      : null) ?? discovery.items.filter((item) => item.entityType === 'SERVICE')[0] ?? null;
    const isoRequested = message.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?/)?.[0];
    if (candidate && (requested || isoRequested)) {
      const availability = await getServiceAvailability(candidate.id, { days: 14 }).catch(() => null);
      const absolute = isoRequested ? new Date(isoRequested).toISOString() : null;
      const slot = absolute
        ? availability?.days.flatMap((day) => day.slots).find((entry) => entry.start === absolute && entry.available)
        : availability?.days
          .find((day) => day.date === requested?.dateISO)
          ?.slots.find((entry) => localTimeInZone(entry.start, availability?.timezone ?? 'UTC') === requested?.time && entry.available);
      if (slot) {
        preparedBooking = { productId: candidate.id, slotStart: slot.start, title: candidate.title };
        plan = {
          intent: 'prepare_service_booking',
          confidence: 0.9,
          requiresApproval: true,
          steps: [
            { tool: 'services.search', args: { query: message } },
            { tool: 'service.booking_prepare', args: { productId: candidate.id, slotStart: slot.start, slotEnd: slot.end, notes: message.slice(0, 500) } },
          ],
        };
      }
    }
  }

  // A booking that could not be resolved to a real slot prepared NOTHING, so it
  // must not present itself as an executable action awaiting confirmation.
  if (plan.intent === 'prepare_service_booking' && !preparedBooking) {
    plan = { ...plan, requiresApproval: false };
  }

  const permission = plan.steps.reduce<PermissionTier>((highest, step) => {
    const tier = tierFor(step.tool);
    const order: PermissionTier[] = ['READ', 'RECOMMEND', 'PREPARE', 'EXECUTE', 'ESCALATE'];
    return order.indexOf(tier) > order.indexOf(highest) ? tier : highest;
  }, 'READ');

  if (!policy.allowed.includes(permission) && permission !== 'READ' && permission !== 'RECOMMEND') {
    throw createError(403, 'ASSISTANT_PERMISSION_DENIED', `Role ${policy.role} cannot use ${permission} actions`);
  }

  const turn = await sendMessage(sessionId, message, { userId: input.userId, roleName: input.roleName }, {
    plan,
    permission,
    grounding: {
      screen,
      contextType,
      entityId: input.context?.entityId ?? null,
      intent: detection.intent,
      appliesFilters: filters,
      candidates: (discovery?.items ?? []).map((item) => ({ id: item.id, entityType: item.entityType, title: item.title })),
    },
  });

  const groups = collectGroups(turn.toolResults as Array<{ tool: string; status: string; data?: unknown }>);
  const accountResult = (turn.toolResults as Array<{ tool: string; data?: unknown }>).find((result) => result.tool === 'account.summary')?.data ?? null;
  const escalateResult = (turn.toolResults as Array<{ tool: string; data?: unknown }>).find((result) => result.tool === 'support.escalate')?.data ?? null;
  const draftResult = (turn.toolResults as Array<{ tool: string; data?: unknown }>).find((result) => result.tool === 'service.listing_prepare')?.data ?? null;

  // ---- narrative: model output only if it is grounded; otherwise deterministic
  let answer = turn.response;
  const groundingPayload = { groups, account: accountResult, escalation: escalateResult, draft: draftResult, booking: preparedBooking };
  const validation = validateGroundedAnswer(answer, groundingPayload);
  if (!turn.runtime.available || !validation.ok) {
    answer = deterministicAnswer({
      message,
      products: groups.products,
      services: groups.services,
      providers: groups.providers,
      bookings: groups.bookings,
      comparison: groups.comparison,
      account: accountResult as Record<string, unknown> | null,
    });
    if (turn.runtime.available && !validation.ok) {
      answer += '\n\n(Some details in the drafted reply could not be verified against WMPC records, so they were removed.)';
    }
  }

  if (plan.intent === 'find_orders') {
    const lookup = (turn.toolResults as Array<{ tool: string; status: string }>).find(row => row.tool === 'orders.find');
    answer = lookup?.status !== 'COMPLETED' ? 'Order lookup is temporarily unavailable. Please retry from Orders or contact Customer Care.'
      : groups.orders?.length ? groups.orders.map(row => `Order ${row.order_number}: ${row.status}. Open Orders for recorded tracking details.`).join('\n')
      : 'I could not find an order visible to your account with that reference. Please check the reference in Orders.';
  }

  const actions: AssistantAction[] = [];
  if (plan.intent === 'account_summary') {
    const summary = accountResult as {
      orders?: number; bookings?: number; wallet?: { balance?: string; currency?: string; frozen?: boolean } | null;
      recentOrders?: Array<{ order_number?: string; status?: string; total_amount?: number; currency?: string; created_at?: string }>;
      refunds?: Array<{ order_id?: number; amount?: number; status?: string }>;
    } | null;
    if (!summary) {
      answer = 'I couldn’t read your account summary just now. Nothing was changed — please retry in a moment or open Orders. I won’t guess at a balance or order status.';
    } else {
      const wallet = summary.wallet
        ? `Wallet balance: ${money(summary.wallet.balance, summary.wallet.currency ?? 'NGN')}${summary.wallet.frozen ? ' (frozen — contact support before using it)' : ''}.`
        : 'No wallet is open on this account yet.';
      const recent = (summary.recentOrders ?? []).slice(0, 5).map(row => `• Order ${row.order_number ?? row.status} — ${String(row.status ?? 'unknown').toLowerCase()}, ${money(row.total_amount, row.currency ?? 'NGN')}${row.created_at ? `, placed ${row.created_at.slice(0, 10)}` : ''}`);
      const refunds = (summary.refunds ?? []).slice(0, 3).map(row => `• Refund on order #${row.order_id} — ${money(row.amount, summary.wallet?.currency ?? 'NGN')}, ${String(row.status ?? '').toLowerCase()}`);
      answer = [
        `You have ${summary.orders ?? 0} order(s) and ${summary.bookings ?? 0} booking(s) on this account.`,
        wallet,
        ...(recent.length ? ['Recent orders:', ...recent] : []),
        ...(refunds.length ? ['Refunds:', ...refunds] : []),
        'These figures are read directly from your own WMPC records. This view is read-only.',
      ].join('\n');
    }
  }

  if (plan.intent === 'refused_money_movement') {
    answer = 'I can’t move, send or withdraw money. Payments, transfers, withdrawals, wallet top-ups and refunds all run through WMPC’s verified payment flows, which require your own authenticated confirmation. Nothing was changed. I can explain how a flow works, or connect you with Customer Care.';
    actions.push({ type: 'ESCALATE', label: 'Ask Customer Care about payments', permission: 'ESCALATE', requiresConfirmation: false, url: '/support' });
  }


  // Grounded products are offered as real links too — an answer that names a
  // listing the shopper cannot open is only half useful. The URL comes from the
  // grounding row (`/products/:id`), never from model text.
  for (const product of groups.products.slice(0, 3)) {
    actions.push({ type: 'VIEW_PRODUCT', label: `View ${String(product.title)}`, permission: 'READ', requiresConfirmation: false, url: String(product.url ?? '/search') });
  }
  for (const service of groups.services.slice(0, 3)) {
    actions.push({ type: 'VIEW_SERVICE', label: `View ${String(service.title)}`, permission: 'READ', requiresConfirmation: false, url: String(service.url ?? '/search') });
  }
  for (const provider of groups.providers.slice(0, 2)) {
    actions.push({ type: 'VIEW_PROVIDER', label: `View ${String(provider.title)}`, permission: 'READ', requiresConfirmation: false, url: String(provider.url ?? '/search') });
  }
  if (groups.comparison.length > 1) {
    actions.push({ type: 'COMPARE', label: 'Compare these prices', permission: 'RECOMMEND', requiresConfirmation: false, url: `/search?q=${encodeURIComponent(message)}&sort=price_asc` });
  }
  if (plan.intent === 'prepare_service_booking' && !preparedBooking) {
    const first = groups.services[0];
    answer += '\n\nTell me a day and time (for example “tomorrow 10:00”) and I’ll prepare the booking for your confirmation.';
    if (first?.url) {
      actions.push({ type: 'BOOK_SERVICE', label: `Choose a slot for ${String(first.title)}`, permission: 'READ', requiresConfirmation: false, url: String(first.url) });
    }
  }
  if (preparedBooking) {
    actions.push({ type: 'BOOK_SERVICE', label: `Confirm booking: ${preparedBooking.title}`, permission: 'EXECUTE', requiresConfirmation: true, endpoint: `/ai/assistant/sessions/${sessionId}/messages/${turn.aiMessage.id}/confirm`, payload: { productId: preparedBooking.productId, slotStart: preparedBooking.slotStart } });
  }
  if (draftResult) {
    const draft = draftResult as { listing?: { id?: number } };
    actions.push({ type: 'DRAFT_LISTING', label: 'Review the draft listing', permission: 'PREPARE', requiresConfirmation: false, url: draft.listing?.id ? `/dashboard/vendor/products?draft=${draft.listing.id}` : '/dashboard/vendor' });
  }
  if (escalateResult) {
    const escalation = escalateResult as { supportUrl?: string; reference?: string };
    actions.push({ type: 'ESCALATE', label: `Contact support${escalation.reference ? ` (${escalation.reference})` : ''}`, permission: 'ESCALATE', requiresConfirmation: false, url: escalation.supportUrl ?? '/support' });
  }
  if (!actions.length) {
    actions.push({ type: 'OPEN_SEARCH', label: `Search all results for “${message}”`, permission: 'READ', requiresConfirmation: false, url: `/search?q=${encodeURIComponent(message)}` });
  }

  const result: AssistantTurnResult = {
    sessionId,
    messageId: turn.aiMessage.id,
    answer,
    intent: plan.intent,
    permission,
    groups: {
      products: groups.products,
      services: groups.services,
      providers: groups.providers,
      bookings: groups.bookings,
      ...(groups.orders ? { orders: groups.orders } : {}),
      ...(groups.comparison.length ? { comparison: groups.comparison } : {}),
    },
    actions,
    requiresConfirmation: turn.pendingApproval || Boolean(preparedBooking),
    pendingApproval: turn.pendingApproval,
    fallbackSearch: { query: message, url: `/search?q=${encodeURIComponent(message)}` },
    grounding: {
      source: 'discovery+bookings+account',
      counts: { services: groups.services.length, providers: groups.providers.length, products: groups.products.length, bookings: groups.bookings.length, comparison: groups.comparison.length },
      toolCalls: (turn.toolResults as Array<{ tool: string }>).map((entry) => entry.tool),
    },
    runtime: turn.runtime,
  };
  return result;
}

/* --------------------------------------------------------------- history */

export async function assistantSessions(userId: number) {
  return listSessions(userId);
}

export async function assistantSessionHistory(userId: number, sessionId: number) {
  return sessionHistory(sessionId, userId);
}

/**
 * Data-retention policy for assistant conversations: authenticated history is
 * kept for `days` (default 90) and then deleted. Public turns are never stored.
 */
export async function purgeAssistantHistory(options: { days?: number; userId?: number } = {}) {
  const days = Math.max(1, Math.min(365, options.days ?? 90));
  const cutoff = new Date(Date.now() - days * 86_400_000);
  const sessions = await withTenantContext(getServiceContext('aiPlatformAssistant.retention'), (db) => db.aiCopilotSession.findMany({
    where: options.userId ? { user_id: options.userId, created_at: { lt: cutoff } } : { created_at: { lt: cutoff } },
    select: { id: true },
    take: 5_000,
  }));
  if (!sessions.length) return { purgedSessions: 0, purgedMessages: 0, cutoff: cutoff.toISOString() };
  const ids = sessions.map((session) => session.id);
  const deleted = await withTenantContext(getServiceContext('aiPlatformAssistant.retention'), (db) => db.aiCopilotMessage.deleteMany({ where: { session_id: { in: ids } } }));
  await withTenantContext(getServiceContext('aiPlatformAssistant.retention'), (db) => db.aiCopilotSession.deleteMany({ where: { id: { in: ids } } }));
  return { purgedSessions: ids.length, purgedMessages: deleted.count, cutoff: cutoff.toISOString() };
}

/** Health/diagnostics for ops dashboards (no PII). */
export async function assistantHealth() {
  const provider = getAiInferenceProvider();
  const health = await provider.health().catch(() => ({ available: false, provider: provider.kind, model: provider.model, error: 'runtime unavailable' }));
  return {
    runtime: health,
    tools: WMPC_AGENT_TOOLS.map((tool) => ({ name: tool.name, risk: tool.risk, approvalRequired: tool.approvalRequired, permission: tool.permissionTier ?? tierFor(tool.name) })),
    retentionDays: 90,
    publicAccess: 'read-only discovery (no history, no account data)',
    // Live assistant quality signals (§10). Aggregate counts only: no message
    // text, no account identifiers, no tool payloads.
    telemetry: assistantTelemetrySnapshot(),
  };
}

export { AiRuntimeUnavailableError, prisma as assistantPrisma };
