/**
 * The digital-services (utility) catalogue as the WEBSITE publishes it.
 *
 * WMPC does not pretend these are buyable: `/services` renders the live
 * provider catalogue and, when nothing is purchasable, says so and links to
 * `/dashboard/digital-services`, where every entry is shown as "Unavailable"
 * until a provider and a complete workflow are verified. This module is the
 * pure half — the published list plus the language people use to ask about it.
 * `serviceCatalogueKnowledge.service.ts` adds live availability.
 */
import serviceCatalogue from '../data/digitalServicesCatalog.json';

export interface PlannedService {
  slug: string;
  name: string;
  icon: string;
  description: string;
  group: string;
}

const GROUPS = serviceCatalogue as Array<{ title: string; items: Array<{ slug: string; name: string; icon: string; description: string }> }>;

export const PLANNED_SERVICES: PlannedService[] = GROUPS.flatMap(group =>
  group.items.map(item => ({ ...item, group: group.title })),
);

/**
 * How people actually ask for each published service. These are synonyms for a
 * catalogue entry — never answers. Anything not listed here still matches on
 * the published name itself, so a service added to the website is recognised
 * without touching this table.
 */
const SYNONYMS: Record<string, string[]> = {
  flights: ['flight', 'flights', 'airline', 'airfare', 'air ticket'],
  airtime: ['airtime', 'recharge', 'top up phone', 'mobile top up', 'phone credit'],
  data: ['data', 'mobile data', 'data bundle', 'data plan', 'internet data'],
  internet: ['internet', 'broadband', 'wifi plan', 'fibre', 'fiber'],
  esim: ['esim', 'e sim'],
  'virtual-numbers': ['virtual number', 'virtual phone', 'second number'],
  voip: ['voip', 'internet calling'],
  electricity: ['electricity', 'nepa', 'prepaid meter', 'meter token', 'power bill'],
  water: ['water bill', 'water board'],
  gas: ['gas bill', 'lpg', 'cooking gas'],
  'cable-tv': ['cable tv', 'dstv', 'gotv', 'startimes', 'showmax', 'sltv', 'tv subscription'],
  'school-fees': ['school fees', 'school fee', 'tuition'],
  vtu: ['vtu', 'virtual top up', 'virtual top-up'],
  identity: ['nin', 'bvn', 'nin bvn', 'identity verification', 'id verification'],
  cac: ['cac', 'business registration', 'company registration'],
  trademark: ['trademark', 'trade mark'],
  'social-media': ['social media', 'smm', 'followers', 'instagram growth', 'tiktok growth'],
  'bulk-sms': ['bulk sms', 'bulk text', 'sms campaign', 'campaign messaging', 'mass text'],
  sms: ['sms', 'text messaging', 'text message'],
  whatsapp: ['whatsapp', 'whatsapp business'],
  email: ['email', 'transactional email'],
  otp: ['otp', 'one time password', 'verification code', 'verification message'],
};

const normalise = (value: string): string => ` ${String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()} `;

function aliasesFor(service: PlannedService): string[] {
  return [service.name, ...(SYNONYMS[service.slug] ?? [])]
    .map(alias => alias.toLowerCase().trim())
    .filter(Boolean);
}

/**
 * Which published service is this message about? Longest alias wins, so "bulk
 * sms" is not answered as plain "sms".
 */
export function matchPlannedService(message: string): PlannedService | undefined {
  const text = normalise(message);
  if (!text.trim()) return undefined;
  let best: { service: PlannedService; length: number } | undefined;
  for (const service of PLANNED_SERVICES) {
    for (const alias of aliasesFor(service)) {
      const needle = normalise(alias);
      if (!needle.trim() || !text.includes(needle)) continue;
      if (!best || needle.length > best.length) best = { service, length: needle.length };
    }
  }
  return best?.service;
}

/**
 * Every published service a message names. "Bulk SMS" also contains "sms", so a
 * shorter alias is dropped when a longer matched name covers it — the message is
 * about one service, not two.
 */
export function matchPlannedServices(message: string): PlannedService[] {
  const text = normalise(message);
  if (!text.trim()) return [];
  const hits: Array<{ service: PlannedService; alias: string }> = [];
  for (const service of PLANNED_SERVICES) {
    for (const alias of aliasesFor(service)) {
      const needle = normalise(alias);
      if (!needle.trim() || !text.includes(needle)) continue;
      hits.push({ service, alias: needle });
    }
  }
  const longest = [...hits].sort((a, b) => b.alias.length - a.alias.length);
  const kept: PlannedService[] = [];
  for (const hit of longest) {
    if (kept.some(service => service.slug === hit.service.slug)) continue;
    if (kept.some(service => normalise(service.name).includes(hit.alias) || aliasesFor(service).some(alias => normalise(alias).includes(hit.alias)))) continue;
    kept.push(hit.service);
  }
  return kept;
}

/** A comparison question that names two or more published services. */
const COMPARISON = /\b(compare|comparison|versus|vs\.?|difference between|differences between|which is better|better than)\b/i;

export function classifyServiceComparison(message: string): PlannedService[] | undefined {
  const text = String(message ?? '').trim();
  if (!text || !COMPARISON.test(text) || OTHER_CONTEXT.test(text)) return undefined;
  const services = matchPlannedServices(text);
  return services.length >= 2 ? services : undefined;
}

/** Resolve a service by catalogue slug or published name (for follow-ups). */
export function findPlannedService(identifier: string): PlannedService | undefined {
  const text = String(identifier ?? '').trim().toLowerCase();
  if (!text) return undefined;
  return PLANNED_SERVICES.find(service => service.slug === text || service.name.toLowerCase() === text);
}

/** Questions ABOUT a service, rather than a request to buy one. */
const INFORMATIONAL = /\b(what|whats|what's|how|where|can|do|does|is|are|tell me|explain|which|show me|available|availability|work|works|support)\b/i;
/** A request to actually buy or send something. */
const PURCHASE = /\b(buy|purchase|order|top ?up|recharge|pay|send|subscribe|book|get)\b/i;
/**
 * Follow-ups that only make sense against the service in the current turn
 * ("how do I use it?", "how much does that cost?").
 */
const FOLLOW_UP = /^(how (do|can|would|should) i (use|get|access|start|find|order|buy)( (it|that|this))?|how does (it|that) work|how much (is|does) (it|that)( cost)?|how long does (it|that) take|who provides (it|that)|tell me more( about (it|that))?|more about (it|that)|where (can|do) i (find|get|buy) (it|that)|what about (it|that)|is (it|that) available)$/i;
/**
 * Contexts where the same words mean something else entirely — notifications,
 * a contact address, a receipt. Those keep their normal route.
 */
const OTHER_CONTEXT = /\b(notification|notifications|alert|alerts|remind|reminder|receipt|newsletter|support email|email address|contact me|text me when|notify me|opt out|unsubscribe|privacy|policy|governance|protection|platform|protocol|change|update|edit|reset|settings|preferences|password)\b/i;

export interface ServiceQuestion {
  service: PlannedService;
  /** True when the user asked to buy/send rather than to understand. */
  purchase: boolean;
}

/**
 * Decide whether a message is about a published digital service. Runs after the
 * website-page classifier, so a page that already owns the wording (/smm,
 * /services/flights) keeps it.
 */
export function classifyServiceQuestion(message: string, previousSlug?: string): ServiceQuestion | undefined {
  const text = String(message ?? '').trim();
  if (!text || OTHER_CONTEXT.test(text)) return undefined;

  const followUp = FOLLOW_UP.test(text.replace(/[?.!]+$/, '').trim());
  if (followUp && previousSlug) {
    const service = findPlannedService(previousSlug);
    if (service) return { service, purchase: false };
  }

  const service = matchPlannedService(text);
  if (!service) return undefined;
  // "How do I send bulk SMS?" contains a buying verb but asks for the process,
  // not for a transaction, so an opening asking frame keeps it informational.
  const asking = /^(?:how|what|whats|what's|where|which|who|when|why|is|are|does|do|can|could|would|tell me|explain|show me|please)\b/i.test(text);
  const informational = INFORMATIONAL.test(text) || asking;
  const purchase = PURCHASE.test(text) && !asking;
  if (!informational && !purchase) return undefined;
  // "Send me an email about it" is a mailing request, not the Email service.
  if (purchase && /\b(email|sms|text) me\b/i.test(text)) return undefined;
  return { service, purchase };
}

