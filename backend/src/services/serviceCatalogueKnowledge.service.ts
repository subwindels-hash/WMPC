/**
 * Live availability and answers for the published digital-services catalogue.
 * The catalogue itself (names, descriptions, question matching) lives in
 * `serviceCatalogue.ts`; this module adds the launch gates the API enforces.
 */
import { legacyServiceTestMode } from './nigeria-providers/launchGate.js';
import { withFreshTenantContext } from '../config/database.js';
import { nigerianServicePlatformContext } from './nigerianService.service.js';
import { findPlannedService, matchPlannedServices, type PlannedService } from './serviceCatalogue.js';

export { PLANNED_SERVICES, findPlannedService, matchPlannedService, matchPlannedServices, classifyServiceQuestion, classifyServiceComparison, type PlannedService, type ServiceQuestion } from './serviceCatalogue.js';

export type ServiceAvailability = 'available' | 'workspace' | 'planned';

export interface ServiceStatus {
  availability: ServiceAvailability;
  /** One sentence a customer can act on. */
  status: string;
  /** The page that actually does the thing. */
  actionUrl: string;
  actionLabel: string;
}

/**
 * Live availability, from the same gates the API enforces:
 *  • legacy provider services are launch-gated (`NODE_ENV === 'test'` only),
 *  • SMS campaigns are gated by `WMPC_SMS_ENABLED`,
 *  • a service with no live catalogue row is simply planned.
 */
export async function serviceStatus(service: PlannedService): Promise<ServiceStatus> {
  if (service.slug === 'bulk-sms') {
    const enabled = process.env.WMPC_SMS_ENABLED === 'true';
    return {
      availability: 'workspace',
      status: enabled
        ? 'Bulk SMS runs in the WMPC SMS workspace: request a sending account, get a sender ID approved, then send and track campaigns from your wallet balance.'
        : 'Bulk SMS runs in the WMPC SMS workspace, but sending is not enabled in this environment — no message can be submitted or charged until it is.',
      actionUrl: '/dashboard/sms',
      actionLabel: 'Open the SMS workspace',
    };
  }

  const live = await liveCatalogueTypes();
  if (legacyServiceTestMode() && live.length) {
    return {
      availability: 'available',
      status: 'Availability is provider-dependent: WMPC shows a quote before any wallet debit, and only verified providers are listed.',
      actionUrl: '/services',
      actionLabel: 'Open Services',
    };
  }

  return {
    availability: 'planned',
    status: 'This is a published digital service, but it is not purchasable yet: WMPC only offers one after the provider and the complete workflow are verified.',
    actionUrl: '/services',
    actionLabel: 'See what Services offers today',
  };
}

/** Enabled rows in the live digital-services catalogue. */
export async function liveCatalogueTypes(): Promise<string[]> {
  try {
    const rows = await withFreshTenantContext(nigerianServicePlatformContext(), dbtx => dbtx.nigerianServiceCatalog.findMany({
      where: { is_enabled: true },
      select: { service_type: true },
    }));
    return [...new Set(rows.map(row => String(row.service_type)))];
  } catch {
    return [];
  }
}

export interface ServiceAnswer {
  answer: string;
  source: string;
  links: Array<{ label: string; url: string }>;
}

/** What a follow-up is really asking about a service. */
const PRICE_QUESTION = /\b(price|prices|pricing|cost|costs|charge|charges|charged|fee|fees|how much|rate|rates|tariff)\b/i;
const PROCESS_QUESTION = /\b(how (?:do|can|would|should) i|how does|how do|steps?|process|start|set ?up|sign ?up|request|apply|integrate)\b/i;

/**
 * Compose the answer for one published digital service.
 *
 * `question` is the visitor's wording: follow-ups ("how much does it cost?")
 * are answered as continuations, and pricing is only ever described as the
 * website publishes it — no per-message figure is invented.
 */
export async function buildServiceAnswer(service: PlannedService, question = ''): Promise<ServiceAnswer> {
  const status = await serviceStatus(service);
  const links: Array<{ label: string; url: string }> = [{ label: status.actionLabel, url: status.actionUrl }];
  if (service.slug === 'bulk-sms') links.push({ label: 'SMS API guide', url: '/developer/sms' });
  if (service.slug === 'flights') links.push({ label: 'Flights & travel', url: '/services/flights' });
  if (service.slug === 'social-media') links.push({ label: 'Social media services', url: '/smm' });
  if (service.slug !== 'bulk-sms') links.push({ label: 'Planned services overview', url: '/dashboard/digital-services' });

  const named = String(question).toLowerCase().includes(service.name.toLowerCase());
  const continuation = Boolean(question) && !named;
  const lines = [
    continuation ? `Still on ${service.name} — ${service.description}` : `${service.name} — ${service.description}`,
    `Status: ${status.status}`,
  ];
  if (continuation && PRICE_QUESTION.test(question)) {
    lines.push(status.availability === 'available'
      ? 'Pricing comes from the provider quote shown before any wallet debit — I won’t quote a figure that is not on the page.'
      : 'There is no published price for it yet: nothing can be charged until the service is purchasable, and WMPC does not quote a figure it has not published.');
  }
  if (PROCESS_QUESTION.test(question) && service.slug === 'bulk-sms') {
    lines.push('The workspace sequence is: request a sending account, get a sender ID approved, then send campaigns and read delivery reports from your wallet balance.');
  }
  if (status.availability === 'planned') {
    lines.push('The Services page lists what is real today and marks the rest as unavailable; nothing is charged until a provider and workflow are verified.');
  }
  return { answer: lines.join('\n\n'), source: 'website.service_catalogue', links: links.slice(0, 3) };
}

/**
 * Compare two or more published services on the facts the catalogue publishes:
 * what each one is and whether it can be used today. No price, coverage or
 * performance claim is added, because none is published.
 */
export async function buildServiceComparisonAnswer(services: PlannedService[]): Promise<ServiceAnswer> {
  const settled = await Promise.all(services.slice(0, 4).map(async service => ({ service, status: await serviceStatus(service) })));
  const names = settled.map(entry => entry.service.name).join(' and ');
  const usable = settled.filter(entry => entry.status.availability === 'available');
  const lines = [
    `${names} are published digital services on the Services page. WMPC publishes what each one does and whether it can be used today — not a rating, a speed or a price comparison.`,
  ];
  for (const entry of settled) {
    lines.push(`${entry.service.name} — ${entry.service.description} ${entry.status.status}`);
  }
  lines.push(usable.length
    ? `Usable today: ${usable.map(entry => entry.service.name).join(', ')}. The rest stay listed but unavailable until a provider and a complete workflow are verified.`
    : 'None of them can be bought or sent yet: each stays listed but unavailable until a provider and a complete workflow are verified, so there is nothing to pay for and no figure to compare.');
  const links = settled.map(entry => ({ label: entry.status.actionLabel, url: entry.status.actionUrl }));
  links.push({ label: 'Planned services overview', url: '/dashboard/digital-services' });
  const seen = new Set<string>();
  return {
    answer: lines.join('\n\n'),
    source: 'website.service_catalogue.compare',
    links: links.filter(link => (seen.has(link.url) ? false : (seen.add(link.url), true))).slice(0, 4),
  };
}
