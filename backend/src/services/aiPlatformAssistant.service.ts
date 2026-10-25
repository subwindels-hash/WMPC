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
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getAiInferenceProvider, AiRuntimeUnavailableError } from './aiInference.service.js';
import {
  authorizeTool,
  executePlan,
  planAgentRequest,
  WMPC_AGENT_TOOLS,
  type AgentActor,
  type AgentPlan,
  type PermissionTier,
} from './aiAgentRuntime.service.js';
import { createSession, listSessions, sendMessage, history as sessionHistory } from './aiAgent.service.js';
import { searchDiscovery, relatedServiceBookings } from './discovery.service.js';
import { searchUnified } from './search.service.js';
import { compareServicePrices, detectDiscoveryIntent, parseDiscoveryFilters, type DiscoveryItem } from './discoveryIntent.js';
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
  type: 'VIEW_PRODUCT' | 'VIEW_SERVICE' | 'VIEW_PROVIDER' | 'COMPARE' | 'BOOK_SERVICE' | 'DRAFT_LISTING' | 'OPEN_SEARCH' | 'ESCALATE';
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
  permission: PermissionTier;
  groups: {
    products: Array<Record<string, unknown>>;
    services: Array<Record<string, unknown>>;
    providers: Array<Record<string, unknown>>;
    bookings: Array<Record<string, unknown>>;
    orders?: Array<Record<string, unknown>>;
    comparison?: Array<Record<string, unknown>>;
  };
  actions: AssistantAction[];
  requiresConfirmation: boolean;
  pendingApproval: boolean;
  fallbackSearch: { query: string; url: string };
  grounding: { source: string; counts: Record<string, number>; toolCalls: string[] };
  runtime: { available: boolean; provider: string; model: string; error?: string };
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
  { pattern: /(wallet|balance|money).{0,40}(transfer|top ?up|credit|debit|withdraw|deduct)/i, reason: 'money movement' },
  { pattern: /(approve|issue|process|release).{0,40}(refund|payout|settlement|payment)/i, reason: 'financial approval' },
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
  return { id: item.id, title: item.title, price: item.price, currency: item.currency, url: item.url, rating: item.rating, vendor: item.vendorName ?? null };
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
  const iso = message.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/);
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

interface GroundedBooking {
  id: number;
  productId: number;
  serviceTitle: string;
  slotStart: string;
  status: string;
  bookingUrl: string;
}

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
  const money = text.match(/(?:₦|NGN\s*)\s?\d[\d,]*(?:\.\d{1,2})?/gi) ?? [];
  for (const raw of money) {
    const numeric = raw.replace(/[^\d.]/g, '');
    const plain = numeric.replace(/\.00$/, '');
    const allowed = haystack.includes(numeric) || haystack.includes(plain) || haystack.includes(Number(numeric).toString());
    if (!allowed) unsupported.push(raw.trim());
  }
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
      lines.push(`• ${row.title} — ${money(row.price, String(row.currency ?? 'NGN'))}${vendor}${rating}`);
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

/* ------------------------------------------------------------- public turn */

interface GroundedListing {
  id: number;
  title: string;
  price: unknown;
  currency: string;
  url: string;
  rating: number;
  vendor: string | null;
  entityType: 'PRODUCT' | 'SERVICE';
}

/**
 * Grounding fallback: the MAIN catalog search (`searchUnified`, the exact
 * service behind `GET /search/unified`).
 *
 * `searchDiscovery` is the richer surface — it parses price bands, cities,
 * availability and provider kinds out of free text — but it applies a relevance
 * floor (`score < 20` is dropped), so a two-word ask like "ankara dress" can
 * come back empty while the plain catalog search happily matches the same
 * listing on one of its tokens. The assistant must not answer "I couldn't find
 * a published product" when WMPC's own search can find one, so an empty
 * discovery result falls back to the catalog search and says which grounding it
 * used (`grounding.source`). Both paths return only real published listings —
 * this widens recall, it never invents anything.
 */
async function groundFromCatalogSearch(
  q: string,
  filters: { minPrice?: number | null; maxPrice?: number | null; minRating?: number | null } = {},
  limit = 6,
): Promise<{
  products: GroundedListing[];
  services: GroundedListing[];
} | null> {
  try {
    // Carry the price/rating band the shopper actually typed ("under 30000
    // naira", "rated 4 and above") into the fallback, so widening recall does
    // not silently drop the constraint they asked for.
    const result = await searchUnified({
      q,
      limit,
      ...(filters.minPrice != null ? { minPrice: filters.minPrice } : {}),
      ...(filters.maxPrice != null ? { maxPrice: filters.maxPrice } : {}),
      ...(filters.minRating != null ? { minRating: filters.minRating } : {}),
    } as never) as {
      products?: Array<Record<string, unknown>>;
      services?: Array<Record<string, unknown>>;
    };
    const map = (row: Record<string, unknown>, entityType: 'PRODUCT' | 'SERVICE'): GroundedListing => {
      const id = Number(row.id);
      const vendorProfile = (row.vendor as { vendor_profile?: { business_name?: string } } | null)?.vendor_profile;
      return {
        id,
        title: String(row.name ?? ''),
        price: row.price ?? null,
        currency: String(row.currency ?? 'NGN'),
        url: entityType === 'SERVICE' ? `/services/${id}` : `/products/${id}`,
        rating: Number(row.average_rating ?? 0),
        vendor: vendorProfile?.business_name ?? null,
        entityType,
      };
    };
    return {
      products: (result?.products ?? []).map((row) => map(row, 'PRODUCT')),
      services: (result?.services ?? []).map((row) => map(row, 'SERVICE')),
    };
  } catch {
    return null;
  }
}

export async function publicAssistantTurn(message: string): Promise<AssistantTurnResult> {
  const trimmed = String(message ?? '').trim().slice(0, 1000);
  if (!trimmed) throw createError(400, 'EMPTY_MESSAGE', 'Ask the assistant a question');
  const blocked = classifyAssistantRequest(trimmed);
  const result = await searchDiscovery({ q: trimmed, limit: 6 }).catch(() => null);
  const groups = {
    products: (result?.items ?? []).filter((item) => item.entityType === 'PRODUCT').map(compactProduct),
    services: (result?.items ?? []).filter((item) => item.entityType === 'SERVICE').map(compactService),
    providers: (result?.items ?? []).filter((item) => item.entityType === 'PROVIDER').map(compactService),
    bookings: [] as Array<Record<string, unknown>>,
  };
  let groundingSource = 'discovery.public';
  if (!groups.products.length && !groups.services.length && !groups.providers.length) {
    const catalog = await groundFromCatalogSearch(trimmed, {
      minPrice: result?.appliedFilters?.minPrice ?? null,
      maxPrice: result?.appliedFilters?.maxPrice ?? null,
      minRating: result?.appliedFilters?.minRating ?? null,
    });
    if (catalog && (catalog.products.length || catalog.services.length)) {
      groups.products = catalog.products as unknown as Array<Record<string, unknown>>;
      groups.services = catalog.services as unknown as Array<Record<string, unknown>>;
      groundingSource = 'catalog.public';
    }
  }
  const answer = deterministicAnswer({ message: trimmed, ...groups, comparison: [], blockedReason: blocked.reason });
  return {
    sessionId: null,
    messageId: null,
    answer,
    intent: result?.intent.intent ?? 'MIXED',
    permission: blocked.blocked ? 'ESCALATE' : 'READ',
    groups: { ...groups, comparison: [] },
    actions: blocked.blocked
      ? [{ type: 'ESCALATE', label: 'Contact support', permission: 'ESCALATE', requiresConfirmation: false, url: '/support' }]
      : [{ type: 'OPEN_SEARCH', label: `Search for “${trimmed}”`, permission: 'READ', requiresConfirmation: false, url: `/search?q=${encodeURIComponent(trimmed)}` }],
    requiresConfirmation: false,
    pendingApproval: false,
    fallbackSearch: { query: trimmed, url: `/search?q=${encodeURIComponent(trimmed)}` },
    grounding: { source: groundingSource, counts: { services: groups.services.length, providers: groups.providers.length, products: groups.products.length }, toolCalls: [] },
    runtime: { available: false, provider: 'NONE', model: 'deterministic' },
    ...(blocked.blocked ? { blocked: { reason: blocked.reason ?? 'restricted action', escalated: true } } : {}),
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

export async function assistantTurn(input: AssistantTurnInput): Promise<AssistantTurnResult> {
  const message = String(input.message ?? '').trim().slice(0, 1000);
  if (!message) throw createError(400, 'EMPTY_MESSAGE', 'Ask the assistant a question');

  const policy = assistantPermissions(input.roleName);
  const blocked = classifyAssistantRequest(message);

  if (blocked.blocked) {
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
  const sessionId = input.sessionId ?? (await createSession({ userId: input.userId, roleName: input.roleName }, contextType)).id;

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

  const actions: AssistantAction[] = [];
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
  };
}

export { AiRuntimeUnavailableError, prisma as assistantPrisma };
