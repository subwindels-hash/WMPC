import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { getServiceContext, withTenantContext, withTenantId } from '../config/database.js';
import { getAiInferenceProvider, AiRuntimeUnavailableError, type AiInferenceProvider } from './aiInference.service.js';
import { triggerWorkflow } from './workflow.service.js';
import { searchDiscovery, relatedServiceBookings } from './discovery.service.js';
import { detectDiscoveryIntent } from './discoveryIntent.js';
import { compareServicePrices } from './discoveryIntent.js';
import { bookServiceListing, listProviderBookings, createServiceListing } from './professionalService.service.js';
import { getWallet } from './wallet.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export type AgentRole = 'CUSTOMER' | 'VENDOR' | 'ADMIN' | 'SUPER_ADMIN';
export interface AgentActor { userId: number; role: AgentRole; }
export type Risk = 'READ' | 'WRITE' | 'IRREVERSIBLE';
/**
 * Platform-wide assistant permission ladder (Session 40 §3).
 *  READ      — read authorized data
 *  RECOMMEND — rank/compare authorized data (still read-only)
 *  PREPARE   — assemble a draft/action that has NO business effect yet
 *  EXECUTE   — perform a business write, only after explicit user confirmation
 *  ESCALATE  — hand the request to a human/support path
 */
export type PermissionTier = 'READ' | 'RECOMMEND' | 'PREPARE' | 'EXECUTE' | 'ESCALATE';

export interface AgentTool {
  name: string;
  description: string;
  roles: AgentRole[];
  risk: Risk;
  approvalRequired: boolean;
  /** Permission ladder tier. Defaults to READ for read tools, EXECUTE for approved writes. */
  permissionTier?: PermissionTier;
  execute: (args: Record<string, unknown>, actor: AgentActor, db: Prisma.TransactionClient) => Promise<unknown>;
}

const ALL_ROLES: AgentRole[] = ['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN'];
const STAFF_ROLES: AgentRole[] = ['VENDOR', 'ADMIN', 'SUPER_ADMIN'];
const ADMIN_ROLES: AgentRole[] = ['ADMIN', 'SUPER_ADMIN'];

/** Internal action registry. Every entry declares RBAC and risk before it can be planned. */
export const WMPC_AGENT_TOOLS: AgentTool[] = [
  {
    name: 'catalog.search', description: 'Search active WMPC listings', roles: ALL_ROLES, risk: 'READ', approvalRequired: false,
    async execute(args, _actor, db) {
      const query = String(args.query ?? '').slice(0, 120);
      return db.product.findMany({
        where: {
          status: 'ACTIVE',
          ...(query && {
            OR: [
              { name: { contains: query, mode: 'insensitive' } },
              { description: { contains: query, mode: 'insensitive' } },
              { vendor: { vendor_profile: { business_name: { contains: query, mode: 'insensitive' } } } },
            ],
          }),
        },
        select: { id: true, vendor_id: true, name: true, description: true, price: true, currency: true, stock: true, average_rating: true },
        take: 10,
      });
    },
  },
  {
    name: 'vendors.search', description: 'Search published WMPC vendors and vendor store pages', roles: ALL_ROLES, risk: 'READ', approvalRequired: false,
    async execute(args, _actor, db) {
      const query = String(args.query ?? '').slice(0, 120).trim();
      const rows = await db.vendorProfile.findMany({
        where: query
          ? {
              OR: [
                { business_name: { contains: query, mode: 'insensitive' } },
                { what_are_you_selling: { contains: query, mode: 'insensitive' } },
                { business_description: { contains: query, mode: 'insensitive' } },
              ],
            }
          : {},
        select: {
          user_id: true,
          business_name: true,
          what_are_you_selling: true,
          business_description: true,
          is_verified: true,
          vendor_type: true,
          logo_url: true,
        },
        orderBy: [{ is_verified: 'desc' }, { updated_at: 'desc' }],
        take: 10,
      });
      return rows.map((row) => ({
        id: row.user_id,
        name: row.business_name,
        whatAreYouSelling: row.what_are_you_selling,
        description: row.business_description,
        isVerified: row.is_verified,
        vendorType: row.vendor_type,
        logoUrl: row.logo_url,
        storeUrl: `/stores/${row.user_id}`,
      }));
    },
  },
  {
    name: 'orders.find', description: 'Find orders visible to the caller', roles: ALL_ROLES, risk: 'READ', approvalRequired: false,
    async execute(args, actor, db) {
      const number = String(args.orderNumber ?? '').trim();
      const ownership = actor.role === 'CUSTOMER' ? { customer_id: actor.userId } : actor.role === 'VENDOR' ? { vendor_id: actor.userId } : {};
      return db.order.findMany({ where: { ...ownership, ...(number && { order_number: { contains: number, mode: 'insensitive' } }) }, select: { id: true, order_number: true, status: true, total_amount: true, currency: true, created_at: true, delivered_at: true }, orderBy: { created_at: 'desc' }, take: 10 });
    },
  },
  {
    name: 'knowledge.search', description: 'Retrieve authorized WMPC knowledge articles (RAG)', roles: ALL_ROLES, risk: 'READ', approvalRequired: false,
    async execute(args, _actor, db) {
      const query = String(args.query ?? '').slice(0, 120);
      if (!query) return [];
      return db.knowledgeBaseArticle.findMany({ where: { OR: [{ title: { contains: query, mode: 'insensitive' } }, { body: { contains: query, mode: 'insensitive' } }, { tags: { has: query.toLowerCase() } }] }, select: { id: true, slug: true, title: true, body: true, tags: true }, take: 5 });
    },
  },
  {
    name: 'marketplace.summary', description: 'Summarize tenant marketplace products and orders', roles: STAFF_ROLES, risk: 'READ', approvalRequired: false,
    async execute(_args, actor, db) {
      const orderWhere = actor.role === 'VENDOR' ? { vendor_id: actor.userId } : {};
      const productWhere = actor.role === 'VENDOR' ? { vendor_id: actor.userId } : {};
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const [orders, products, lowStock, revenue, recentOrders, byStatus, vendorCustomers, tenantUsers] = await Promise.all([
        db.order.count({ where: orderWhere }), db.product.count({ where: productWhere }),
        db.product.count({ where: { ...productWhere, stock: { lte: 5 } } }),
        db.order.aggregate({ where: orderWhere, _sum: { total_amount: true } }),
        db.order.count({ where: { ...orderWhere, created_at: { gte: since } } }),
        db.order.groupBy({ by: ['status'], where: orderWhere, _count: { _all: true } }),
        actor.role === 'VENDOR' ? db.order.groupBy({ by: ['customer_id'], where: orderWhere }) : Promise.resolve([]),
        actor.role === 'VENDOR' ? Promise.resolve(null) : db.user.count(),
      ]);
      return { orders, products, lowStockProducts: lowStock, ordersLast30Days: recentOrders, ordersByStatus: byStatus.map(row => ({ status: row.status, count: row._count._all })), authorizedCustomerCount: actor.role === 'VENDOR' ? vendorCustomers.length : tenantUsers, grossOrderValue: revenue._sum.total_amount ?? 0 };
    },
  },
  {
    name: 'listing.create', description: 'Create a draft marketplace listing', roles: STAFF_ROLES, risk: 'WRITE', approvalRequired: true,
    async execute(args, actor, db) {
      const vendorId = actor.role === 'VENDOR' ? actor.userId : Number(args.vendorId);
      if (!vendorId) throw createError(400, 'INVALID_TOOL_ARGUMENTS', 'vendorId is required for an admin listing');
      const name = String(args.name ?? '').trim();
      const price = Number(args.price);
      if (!name || !Number.isFinite(price) || price < 0) throw createError(400, 'INVALID_TOOL_ARGUMENTS', 'A listing name and non-negative price are required');
      return db.product.create({ data: withTenantId({ vendor_id: vendorId, name, slug: `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${Date.now()}`, description: String(args.description ?? ''), price, currency: String(args.currency ?? 'NGN').slice(0, 3).toUpperCase(), status: 'DRAFT' }), select: { id: true, name: true, status: true, price: true, currency: true } });
    },
  },
  {
    name: 'workflow.trigger', description: 'Start an existing WMPC workflow', roles: ADMIN_ROLES, risk: 'WRITE', approvalRequired: true,
    async execute(args) { return triggerWorkflow(String(args.trigger ?? 'MANUAL'), (args.context as Record<string, unknown>) ?? {}); },
  },
  {
    name: 'agent.delegate', description: 'Delegate work to an active specialized WMPC agent', roles: ALL_ROLES, risk: 'WRITE', approvalRequired: false,
    async execute(args, _actor, db) {
      const type = String(args.agentType ?? 'customer_support');
      const agent = await db.aiAgent.findFirst({ where: { agent_type: type, status: 'ACTIVE' }, orderBy: { id: 'asc' } });
      if (!agent) return { status: 'NOT_DELEGATED', reason: `No active ${type} agent is registered` };
      return db.aiAgentTask.create({ data: withTenantId({ agent_id: agent.id, input: (args.task as Prisma.InputJsonValue) ?? {}, status: 'PENDING' }), select: { id: true, agent_id: true, status: true, created_at: true } });
    },
  },

  // ---- Domain read tools (2026-10-17 AI workforce) ----
  // Read-only projections used by the governed workforce. Every one is
  // tenant-scoped by the ambient RLS policy and by the actor's own row
  // filter where ownership applies. Deliberately NO financial writer is
  // registered: refunds, payouts, escrow releases and ledger entries remain
  // human-only operations behind the existing WMPC services.
  {
    name: 'revenue.cases', description: 'Read revenue recovery cases and promises', roles: ADMIN_ROLES, risk: 'READ', approvalRequired: false,
    async execute(args, _actor, db) {
      const status = typeof args.status === 'string' ? args.status : undefined;
      const cases = await db.revenueRecoveryCase.findMany({
        where: status ? { status } : {},
        select: { id: true, case_number: true, customer_id: true, outstanding_amount: true, days_overdue: true, risk_level: true, status: true },
        orderBy: { days_overdue: 'desc' }, take: 20,
      });
      return cases.map((row) => ({ ...row, outstanding_amount: Number(row.outstanding_amount) }));
    },
  },
  {
    name: 'fraud.alerts', description: 'Read open fraud alerts (no enforcement action)', roles: ADMIN_ROLES, risk: 'READ', approvalRequired: false,
    async execute(args, _actor, db) {
      const status = typeof args.status === 'string' ? args.status : 'PENDING_REVIEW';
      return db.fraudAlert.findMany({
        where: { status: status as never },
        select: { id: true, alert_type: true, severity: true, status: true, target_user_id: true, title: true, created_at: true },
        orderBy: { created_at: 'desc' }, take: 20,
      });
    },
  },
  {
    name: 'disputes.list', description: 'Read disputes in the caller scope', roles: ALL_ROLES, risk: 'READ', approvalRequired: false,
    async execute(args, actor, db) {
      const status = typeof args.status === 'string' ? args.status : undefined;
      const scoped = actor.role === 'CUSTOMER' ? { opened_by: actor.userId }
        : actor.role === 'VENDOR' ? { order: { vendor_id: actor.userId } }
        : {};
      return db.dispute.findMany({
        where: { ...scoped, ...(status ? { status: status as never } : {}) },
        select: { id: true, order_id: true, opened_by: true, reason: true, status: true, created_at: true },
        orderBy: { created_at: 'desc' }, take: 20,
      });
    },
  },
  {
    name: 'refunds.list', description: 'Read refund requests (never approves or issues one)', roles: ALL_ROLES, risk: 'READ', approvalRequired: false,
    async execute(args, actor, db) {
      const status = typeof args.status === 'string' ? args.status : undefined;
      const scoped = actor.role === 'CUSTOMER' ? { order: { customer_id: actor.userId } }
        : actor.role === 'VENDOR' ? { order: { vendor_id: actor.userId } }
        : {};
      return db.refund.findMany({
        where: { ...scoped, ...(status ? { status: status as never } : {}) },
        select: { id: true, order_id: true, amount: true, reason: true, status: true, created_at: true },
        orderBy: { created_at: 'desc' }, take: 20,
      });
    },
  },
  {
    name: 'inventory.low_stock', description: 'List low-stock products for the caller vendor scope', roles: STAFF_ROLES, risk: 'READ', approvalRequired: false,
    async execute(_args, actor, db) {
      return db.product.findMany({
        where: { stock: { lte: 5 }, ...(actor.role === 'VENDOR' ? { vendor_id: actor.userId } : {}) },
        select: { id: true, name: true, stock: true, price: true, vendor_id: true, status: true },
        orderBy: { stock: 'asc' }, take: 20,
      });
    },
  },
  {
    name: 'care.handoff_status', description: 'Check whether a conversation is owned by a human', roles: ALL_ROLES, risk: 'READ', approvalRequired: false,
    async execute(args, _actor, db) {
      const sessionKey = String(args.sessionKey ?? '');
      if (!sessionKey) return { sessionKey: '', status: 'UNKNOWN', aiMayReply: true };
      const session = await db.aiAgentSession.findUnique({ where: { session_key: sessionKey }, select: { status: true, context: true } });
      return { sessionKey, status: session?.status ?? 'NOT_FOUND', aiMayReply: (session?.status ?? 'OPEN') === 'OPEN' };
    },
  },
  /* ------------------- Session 40 — professional services ------------------- */
  {
    name: 'services.search', description: 'Search published professional services and service providers (skills, location, price, availability)', roles: ALL_ROLES, risk: 'READ', approvalRequired: false, permissionTier: 'READ',
    async execute(args, _actor, _db) {
      const result = await searchDiscovery({
        q: String(args.query ?? args.q ?? '').slice(0, 200) || undefined,
        entityTypes: ['SERVICE', 'PROVIDER'],
        city: args.city ? String(args.city).slice(0, 100) : undefined,
        maxPrice: Number.isFinite(Number(args.maxPrice)) ? Number(args.maxPrice) : undefined,
        availability: ['today', 'tomorrow', 'weekend', 'week', 'any'].includes(String(args.availability)) ? args.availability as 'today' | 'tomorrow' | 'weekend' | 'week' | 'any' : undefined,
        limit: 12,
      });
      const compact = result.items.map((item) => ({
        entityType: item.entityType,
        id: item.id,
        title: item.title,
        subtitle: item.subtitle,
        url: item.url,
        provider: item.vendorName,
        price: item.price,
        priceUnit: item.priceUnit,
        currency: item.currency,
        rating: item.rating,
        ratingCount: item.ratingCount,
        verified: item.verified,
        skills: (item.skills ?? []).slice(0, 8),
        city: item.location?.city ?? null,
        state: item.location?.state ?? null,
        nextAvailable: item.nextAvailable,
        deliveryModes: item.deliveryModes ?? [],
        providerKind: item.providerKind ?? null,
        bookingUrl: item.bookingUrl,
        matchedOn: item.matchedOn,
      }));
      return { intent: result.intent, groups: { services: result.groups.services.total, providers: result.groups.providers.total }, services: compact.filter((row) => row.entityType === 'SERVICE'), providers: compact.filter((row) => row.entityType === 'PROVIDER'), facets: result.facets };
    },
  },
  {
    name: 'services.compare', description: 'Compare authorised service package prices and availability', roles: ALL_ROLES, risk: 'READ', approvalRequired: false, permissionTier: 'RECOMMEND',
    async execute(args, _actor, _db) {
      const result = await searchDiscovery({ q: String(args.query ?? '').slice(0, 200) || undefined, entityTypes: ['SERVICE', 'PRODUCT'], limit: 12 });
      return { query: String(args.query ?? ''), rows: compareServicePrices(result.items), currency: result.items[0]?.currency ?? 'NGN', ranking: result.meta.ranking };
    },
  },
  {
    name: 'bookings.list', description: 'List the caller’s own service bookings (customer) or incoming bookings (provider)', roles: ALL_ROLES, risk: 'READ', approvalRequired: false, permissionTier: 'READ',
    async execute(_args, actor, _db) {
      if (actor.role === 'CUSTOMER') return relatedServiceBookings(actor.userId, 'CUSTOMER', 10);
      if (actor.role === 'VENDOR') {
        const rows = await listProviderBookings(actor.userId, 'VENDOR');
        return rows.slice(0, 10);
      }
      return { scope: 'ADMIN', note: 'Booking lists are private to the customer and provider; use the support console for a specific case.' };
    },
  },
  {
    name: 'account.summary', description: 'Read the caller’s own account summary (orders, bookings, wallet balance). Never changes any value.', roles: ALL_ROLES, risk: 'READ', approvalRequired: false, permissionTier: 'READ',
    async execute(_args, actor, db) {
      const [orders, bookings, wallet] = await Promise.all([
        db.order.count({ where: actor.role === 'VENDOR' ? { vendor_id: actor.userId } : { customer_id: actor.userId } }),
        db.appointment.count({ where: actor.role === 'VENDOR' ? { vendor_id: actor.userId } : { customer_id: actor.userId } }),
        getWallet(actor.userId).catch(() => null),
      ]);
      return {
        role: actor.role,
        orders,
        bookings,
        wallet: wallet ? { balance: String(wallet.balance ?? '0.00'), pending: String(wallet.pendingBalance ?? '0.00'), currency: wallet.currency, isFrozen: Boolean(wallet.isFrozen) } : null,
        walletNote: wallet ? 'Balance is read from the wallet ledger and is read-only for the assistant.' : 'Wallet details unavailable for this account.',
      };
    },
  },
  {
    name: 'service.booking_prepare', description: 'Prepare (and, after explicit confirmation, execute) a professional-service booking', roles: ['CUSTOMER', 'ADMIN', 'SUPER_ADMIN'], risk: 'WRITE', approvalRequired: true, permissionTier: 'EXECUTE',
    async execute(args, actor, _db) {
      const productId = Number(args.productId);
      const slotStart = typeof args.slotStart === 'string' ? new Date(args.slotStart) : null;
      if (!Number.isInteger(productId) || productId <= 0 || !slotStart || Number.isNaN(slotStart.getTime())) {
        // Nothing is written: the assistant must show the customer real slots first.
        const result = await searchDiscovery({ q: String(args.query ?? '').slice(0, 200) || undefined, entityTypes: ['SERVICE'], limit: 6 });
        return {
          status: 'NEEDS_INPUT',
          message: 'Choose one of the listed services and an available slot to prepare the booking.',
          candidates: result.items.map((item) => ({ id: item.id, title: item.title, price: item.price, currency: item.currency, priceUnit: item.priceUnit, nextAvailable: item.nextAvailable, url: item.url })),
        };
      }
      // Reached only after the user approved this prepared action.
      const booking = await bookServiceListing({ customerId: actor.userId, productId, slotStart, notes: typeof args.notes === 'string' ? args.notes : undefined, confirmed: true });
      return { status: 'BOOKED', booking };
    },
  },
  {
    name: 'service.listing_prepare', description: 'Create a DRAFT professional-service listing from provider details (requires confirmation)', roles: STAFF_ROLES, risk: 'WRITE', approvalRequired: true, permissionTier: 'EXECUTE',
    async execute(args, actor, _db) {
      const listing = await createServiceListing(actor.userId, {
        name: String(args.name ?? '').slice(0, 160),
        headline: args.headline ? String(args.headline).slice(0, 160) : null,
        description: args.description ? String(args.description).slice(0, 8000) : null,
        price: Number(args.price ?? 0),
        serviceCategory: String(args.serviceCategory ?? 'other-services'),
        skills: Array.isArray(args.skills) ? args.skills.map(String).slice(0, 20) : undefined,
        pricingUnit: ['HOUR', 'DAY', 'WEEK', 'PROJECT', 'SESSION'].includes(String(args.pricingUnit)) ? args.pricingUnit as 'HOUR' | 'DAY' | 'WEEK' | 'PROJECT' | 'SESSION' : 'PROJECT',
        deliveryMode: ['REMOTE', 'ONSITE', 'HYBRID'].includes(String(args.deliveryMode)) ? args.deliveryMode as 'REMOTE' | 'ONSITE' | 'HYBRID' : 'REMOTE',
        cityName: args.cityName ? String(args.cityName).slice(0, 100) : null,
        status: 'DRAFT',
      });
      return { status: 'DRAFT_CREATED', listing };
    },
  },
  {
    name: 'support.escalate', description: 'Escalate to a human support agent with the conversation context', roles: ALL_ROLES, risk: 'READ', approvalRequired: false, permissionTier: 'ESCALATE',
    async execute(args, actor) {
      return {
        status: 'ESCALATED',
        reference: `ESC-${actor.userId}-${Date.now().toString(36).toUpperCase()}`,
        reason: String(args.reason ?? 'Customer requested human support').slice(0, 500),
        supportUrl: '/support',
        note: 'A support ticket reference is issued here; no account, wallet or order value was changed.',
      };
    },
  },
  {
    name: 'campaign.consent_status', description: 'Read a recipient marketing consent before any campaign draft', roles: ADMIN_ROLES, risk: 'READ', approvalRequired: false,
    async execute(args, _actor, db) {
      const userId = Number(args.userId);
      if (!Number.isInteger(userId)) return { userId: null, granted: false, reason: 'userId is required' };
      const record = await db.consentRecord.findFirst({ where: { user_id: userId, consent_type: 'marketing' }, orderBy: { granted_at: 'desc' } });
      const granted = record?.status === 'GRANTED' && (!record.expires_at || record.expires_at > new Date());
      return { userId, granted, status: record?.status ?? 'MISSING', expiresAt: record?.expires_at ?? null };
    },
  },
];

export function toolMetadata() { return WMPC_AGENT_TOOLS.map(({ execute: _execute, ...tool }) => tool); }
export function authorizeTool(tool: AgentTool, actor: AgentActor): void {
  if (!tool.roles.includes(actor.role)) throw createError(403, 'AGENT_TOOL_FORBIDDEN', `Role ${actor.role} cannot use ${tool.name}`);
}

export interface AgentPlan { intent: string; confidence: number; steps: Array<{ tool: string; args: Record<string, unknown> }>; requiresApproval: boolean; }

/** Deterministic safety planner remains available even while local inference is restarting. */
export function planAgentRequest(message: string): AgentPlan {
  const text = message.toLowerCase();
  const quoted = message.match(/["“]([^"”]+)["”]/)?.[1];
  let intent = 'answer_question'; let confidence = 0.62; const steps: AgentPlan['steps'] = [];
  const detection = detectDiscoveryIntent(message);
  const discoveryIntent = detection;
  if (/(create|add|publish).*(listing|product)/.test(text)) {
    intent = 'create_listing'; confidence = 0.9;
    const price = Number(message.match(/(?:₦|ngn|price\s*)\s*([\d,.]+)/i)?.[1]?.replace(/,/g, ''));
    steps.push({ tool: 'listing.create', args: { name: quoted ?? '', price, description: message } });
  } else if (/(draft|write|compose|generate).*(email|message|report|description|announcement|content|listing)/.test(text)) {
    intent = 'generate_content'; confidence = 0.88;
    // Retrieve tenant knowledge first so the native model can ground the draft.
    steps.push({ tool: 'knowledge.search', args: { query: message } });
  } else if (/(order|tracking|delivery)/.test(text)) {
    intent = 'find_orders'; confidence = 0.86;
    steps.push({ tool: 'orders.find', args: { orderNumber: message.match(/(?:WMPC[-\w]+|order\s*#?\s*[-\w]+)/i)?.[0] ?? '' } });
  } else if (/(sales|revenue|business|performance|report|trend)/.test(text)) {
    intent = 'analyze_marketplace'; confidence = 0.82; steps.push({ tool: 'marketplace.summary', args: {} });
  } else if (/(workflow|run process|start process)/.test(text)) {
    intent = 'trigger_workflow'; confidence = 0.8; steps.push({ tool: 'workflow.trigger', args: { trigger: 'MANUAL', context: { request: message } } });
  } else if (/(specialist|delegate|fraud agent|support agent)/.test(text)) {
    intent = 'delegate_agent'; confidence = 0.78; steps.push({ tool: 'agent.delegate', args: { agentType: /fraud/.test(text) ? 'fraud' : 'customer_support', task: { request: message } } });
  } else if (/(talk to (a )?human|speak to (a )?(human|support|agent)|escalate|complain|human support)/.test(text)) {
    intent = 'escalate_support'; confidence = 0.86;
    steps.push({ tool: 'support.escalate', args: { reason: message } });
  } else if (/(my|upcoming).*(bookings?|appointments?|sessions?)/.test(text) || /(bookings?|appointments?)\s+(for|this)\b/.test(text)) {
    intent = 'list_bookings'; confidence = 0.84;
    steps.push({ tool: 'bookings.list', args: {} });
  } else if (/(my|account|wallet).*(account|balance|summary|status|orders?)/.test(text) && !/(order\s*#|track)/.test(text)) {
    intent = 'account_summary'; confidence = 0.8;
    steps.push({ tool: 'account.summary', args: {} });
  } else if (discoveryIntent.intent === 'SERVICE' && detection.wantsBooking) {
    intent = 'prepare_service_booking'; confidence = 0.85;
    const cleanedQuery = quoted ?? message.replace(/\b(book|booking|appointment|schedule|reserve|consultation|consult|service|services|me|a|an|the|for|in|near)\b/gi, ' ').trim();
    steps.push({ tool: 'services.search', args: { query: cleanedQuery || message } });
    steps.push({ tool: 'service.booking_prepare', args: { query: cleanedQuery || message, requestedFor: message } });
  } else if (discoveryIntent.wantsComparison && /(service|services|package|designer|developer|plumber|photographer|cleaner|repair|tutor|price)/.test(text)) {
    intent = 'compare_service_prices'; confidence = 0.82;
    const cleanedQuery = quoted ?? message.replace(/\b(compare|comparison|prices?|price list|cost|how much|service|services|me|the|a|an)\b/gi, ' ').trim();
    steps.push({ tool: 'services.compare', args: { query: cleanedQuery || message } });
  } else if (discoveryIntent.intent === 'SERVICE' || (discoveryIntent.intent === 'MIXED' && /\b(service|services|hire|hiring|professional|freelancer|plumber|electrician|designer|developer|photographer|cleaner|cleaning|repair|technician|tutor|lawyer|accountant|caterer|makeup|barber|mechanic|consultant)\b/.test(text))) {
    intent = 'search_services'; confidence = 0.82;
    const cleanedQuery = quoted ?? message.replace(/\b(find|search|show|hire|hiring|services?|providers?|professionals?|vendors?|in|near|me|for|a|an|the)\b/gi, ' ').trim();
    steps.push({ tool: 'services.search', args: { query: cleanedQuery || message } });
    if (/(vendor|vendors|provider|providers|business|businesses|agency|agencies|freelancer|freelancers)/.test(text)) {
      steps.push({ tool: 'vendors.search', args: { query: cleanedQuery || message } });
    }
  } else if (/(find|search|show|buy|product|listing)/.test(text)) {
    const cleanedQuery = quoted ?? message.replace(/\b(find|search|show|buy|products?|listings?|vendors?|suppliers?|stores?|sellers?|shops?|pages?|me|for)\b/gi, ' ').trim();
    intent = 'search_catalog'; confidence = 0.79; steps.push({ tool: 'catalog.search', args: { query: cleanedQuery } });
    if (/(vendor|vendors|supplier|suppliers|store|stores|seller|sellers|shop|shops)/.test(text)) {
      steps.push({ tool: 'vendors.search', args: { query: cleanedQuery } });
    }
  } else if (/(vendor|vendors|supplier|suppliers|store|stores|seller|sellers|shop|shops)/.test(text)) {
    const cleanedQuery = quoted ?? message.replace(/\b(find|search|show|list|browse|visit|open|vendors?|suppliers?|stores?|sellers?|shops?|pages?|me|for)\b/gi, ' ').trim();
    intent = 'search_vendors'; confidence = 0.84;
    steps.push({ tool: 'vendors.search', args: { query: cleanedQuery } });
  } else {
    steps.push({ tool: 'knowledge.search', args: { query: message } });
  }
  const requiresApproval = steps.some(step => WMPC_AGENT_TOOLS.find(tool => tool.name === step.tool)?.approvalRequired);
  return { intent, confidence, steps, requiresApproval };
}

async function audit(db: Prisma.TransactionClient, actor: AgentActor, action: string, metadata: Record<string, unknown>) {
  await db.auditLog.create({ data: withTenantId({ user_id: actor.userId, role: actor.role, action_type: action, entity_type: 'wmpc_ai_agent', metadata: metadata as Prisma.InputJsonValue }) });
}

/**
 * Execute one registered tool step. Single execution primitive shared by the
 * in-turn runtime and the governed workforce orchestrator, so authorization
 * and tool resolution can never drift between them.
 */
export async function runToolStep(
  step: { tool: string; args: Record<string, unknown> },
  actor: AgentActor,
  db: Prisma.TransactionClient,
): Promise<{ tool: string; status: 'COMPLETED' | 'FAILED'; data?: unknown }> {
  const tool = WMPC_AGENT_TOOLS.find(candidate => candidate.name === step.tool);
  if (!tool) throw createError(400, 'UNKNOWN_AGENT_TOOL', step.tool);
  authorizeTool(tool, actor);
  try {
    const data = await tool.execute(step.args, actor, db);
    return { tool: tool.name, status: 'COMPLETED', data };
  } catch (error) {
    return { tool: tool.name, status: 'FAILED', data: { error: (error as Error).message, code: (error as { code?: string }).code ?? 'TOOL_FAILED' } };
  }
}

export async function executePlan(plan: AgentPlan, actor: AgentActor, approved = false) {
  return withTenantContext(getServiceContext('aiAgentRuntime.service'), async db => {
    const results: Array<{ tool: string; status: string; data?: unknown }> = [];
    for (const step of plan.steps) {
      const tool = WMPC_AGENT_TOOLS.find(candidate => candidate.name === step.tool);
      if (!tool) throw createError(400, 'UNKNOWN_AGENT_TOOL', step.tool);
      authorizeTool(tool, actor);
      if (tool.approvalRequired && !approved) { results.push({ tool: tool.name, status: 'AWAITING_APPROVAL', data: step.args }); continue; }
      const result = await runToolStep(step, actor, db);
      results.push(result);
      if (result.status === 'COMPLETED') {
        await audit(db, actor, 'agent_tool_executed', { tool: tool.name, risk: tool.risk, args: step.args });
      } else {
        await audit(db, actor, 'agent_tool_failed', { tool: tool.name, error: (result.data as { error?: string })?.error ?? 'failed' });
      }
    }
    return results;
  });
}

function systemPrompt(actor: AgentActor, contextType: string): string {
  return `You are the native WMPC AI Agent in context ${contextType}. The caller role is ${actor.role}. Answer only from the supplied authorized WMPC tool results and conversation. Never invent records or claim an unexecuted action completed. Clearly identify pending approvals and failures. Be concise and useful.`;
}

export async function runAgentTurn(input: { message: string; contextType: string; actor: AgentActor; history?: Array<{ role: 'user' | 'assistant'; content: string }>; inference?: AiInferenceProvider; executePlanFn?: typeof executePlan; planOverride?: AgentPlan; }) {
  const plan = input.planOverride ?? planAgentRequest(input.message);
  const toolResults = await (input.executePlanFn ?? executePlan)(plan, input.actor, false);
  const pendingApproval = toolResults.some(result => result.status === 'AWAITING_APPROVAL');
  const provider = input.inference ?? getAiInferenceProvider();
  try {
    const generated = await provider.generate({ system: systemPrompt(input.actor, input.contextType), messages: [...(input.history ?? []).slice(-10), { role: 'user', content: `${input.message}\n\nAuthorized tool results:\n${JSON.stringify(toolResults)}` }], context: { plan } });
    return { response: generated.text, plan, toolResults, pendingApproval, runtime: { available: true, provider: generated.provider, model: generated.model } };
  } catch (error) {
    const unavailable = error instanceof AiRuntimeUnavailableError || (error as { code?: string }).code === 'AI_RUNTIME_UNAVAILABLE';
    return { response: pendingApproval ? 'Your request is ready but requires approval before WMPC will execute it.' : 'The authorized WMPC tools completed, but the local AI model is currently unavailable. Results are included below.', plan, toolResults, pendingApproval, runtime: { available: false, provider: provider.kind, model: provider.model, error: unavailable ? (error as Error).message : 'Local inference failed' } };
  }
}

export async function runtimeHealth() { return getAiInferenceProvider().health(); }
