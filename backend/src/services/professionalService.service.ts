/**
 * Professional services — provider profiles, listings, availability, bookings.
 *
 * Design constraints (deliberate):
 *  • A service listing IS a catalogue product (product_type = SERVICE) with a
 *    1:1 `service_products` extension. Cart, checkout, orders, reviews, vendor
 *    ownership, RLS and the existing product pages keep working unchanged.
 *  • Provider identity (skills, credentials, portfolio, availability, service
 *    location) lives in `professional_service_profiles` — one row per provider.
 *  • Bookings reuse the existing `appointments` table and `bookAppointment`
 *    conflict/slot-capacity rules; this module only adds schedule validation.
 *  • Every mutation commits first and only then publishes a real-time event and
 *    refreshes the search index (never inside the business transaction).
 */
import { Prisma, ProductStatus, ServiceDeliveryMode, ServicePricingUnit, ProviderKind } from '@prisma/client';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { getServiceContext, withFreshTenantContext, withTenantContext, withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { searchPlatformContext } from './search.service.js';
import { productVendorContext, resolveProductVendor } from './product.service.js';
import { bookAppointment, detectAppointmentConflict, listVendorAppointments } from './appointment.service.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';
import { indexEntity } from './searchIntelligence.service.js';
import { SERVICE_CATEGORIES, nextAvailableDate, parseSchedule, worksOnDay, type ServiceSchedule } from './discoveryIntent.js';
import {
  PRIVATE_SECURITY_CATEGORY_SLUG,
  assertSecurityListingBookable,
  assertVendorCanTradeSecurity,
  firstApprovedSecurityServiceType,
  loadSecurityVerificationStatus,
} from './privateSecurity.service.js';

const prisma = new PrismaClient(prismaClientOptions());

/**
 * Audience adapter over the platform's realtime outbox (main).
 * Professional-service writes publish the same `RealtimeEvent` rows every other
 * marketplace write publishes — the dispatcher, Socket.IO fan-out and the
 * SSE/polling fallback therefore work without a second realtime stack.
 */
type RealtimeAudience = {
  scope?: 'USER' | 'VENDOR' | 'TENANT' | 'PUBLIC';
  userIds?: number[];
  vendorIds?: number[];
  roles?: string[];
};

type RealtimePublishInput = {
  type: string;
  aggregateType: string;
  aggregateId: number | null;
  tenantId: number | null;
  audience?: RealtimeAudience;
  payload: Record<string, unknown>;
  discriminator?: number;
};

/**
 * Append to the platform realtime outbox under a context that MATCHES the row.
 *
 * This used to hand `appendRealtimeEvent` the module-level client while the
 * caller's tenant context was still ambient. `withTenantId()` then stamped the
 * vendor's tenant_id onto the row but no connection GUC backed it, so FORCE RLS
 * rejected the insert ("new row violates row-level security policy for table
 * realtime_events"). All five call sites wrapped it in `.catch(() => undefined)`,
 * so profile, listing and booking changes emitted NOTHING and no log said so —
 * the failure only surfaced as an empty outbox in
 * professionalServicesDiscoveryDb.test.ts. `input.tenantId` was accepted and
 * then dropped on the floor.
 *
 * Two things fix it:
 *   • 'realtime.outbox' is the service identity the tenant_isolation policy on
 *     realtime_events admits explicitly, and it is the same identity
 *     realtimeEvent.service.ts uses for its own outbox access.
 *   • the tenant is forced to the AGGREGATE's tenant, not the ambient one, so a
 *     cross-tenant call cannot attribute an event to the wrong tenant.
 */
async function publishRealtime(input: RealtimePublishInput): Promise<void> {
  const audience = input.audience;
  const ctx = {
    ...getServiceContext('realtime.outbox', { tenantId: input.tenantId }),
    tenantId: input.tenantId,
    serviceIdentity: 'realtime.outbox',
  };
  try {
    await withFreshTenantContext(ctx, (tx) =>
      appendRealtimeEvent(tx, {
        eventType: input.type,
        entityType: input.aggregateType,
        entityId: input.aggregateId ?? null,
        userIds: [...(audience?.userIds ?? []), ...(audience?.vendorIds ?? [])],
        roles: audience?.roles ?? [],
        tenantAudience: !audience || audience.scope === 'TENANT',
        publicAudience: audience?.scope === 'PUBLIC',
        payload: input.payload,
      }),
    );
  } catch (err) {
    // Still best-effort — the business write has already committed, so a failed
    // invalidation event must not fail the caller. But best-effort no longer
    // means invisible: the swallow that hid this for months is now a log line
    // naming the event and the aggregate it was for.
    console.error(
      `[professional-services] realtime outbox append failed for ${input.type} (${input.aggregateType} ${input.aggregateId ?? 'n/a'}):`,
      err instanceof Error ? err.message : String(err),
    );
  }
}

const DEFAULT_SLOTS = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
const MAX_HORIZON_DAYS = 90;

export interface ProviderProfileInput {
  displayName: string;
  headline: string;
  bio?: string | null;
  categories?: string[];
  skills?: string[];
  languages?: string[];
  yearsExperience?: number;
  hourlyRate?: number | null;
  currency?: string;
  providerKind?: 'FREELANCER' | 'BUSINESS' | 'AGENCY';
  deliveryModes?: Array<'REMOTE' | 'ONSITE' | 'HYBRID'>;
  countryId?: number | null;
  stateId?: number | null;
  cityId?: number | null;
  countryName?: string | null;
  stateName?: string | null;
  cityName?: string | null;
  serviceRadiusKm?: number;
  credentials?: Array<{ title: string; issuer?: string | null; year?: number | null; verified?: boolean }>;
  portfolio?: Array<{ title?: string; description?: string | null; image?: string | null; url?: string | null }>;
  availability?: ServiceSchedule;
  responseTimeHours?: number;
}

export interface ServiceListingInput {
  name: string;
  headline?: string | null;
  description?: string | null;
  price: number;
  categoryId?: number | null;
  serviceCategory: string;
  skills?: string[];
  languages?: string[];
  pricingUnit?: 'HOUR' | 'DAY' | 'WEEK' | 'PROJECT' | 'SESSION';
  deliveryMode?: 'REMOTE' | 'ONSITE' | 'HYBRID';
  durationMinutes?: number;
  countryId?: number | null;
  stateId?: number | null;
  cityId?: number | null;
  countryName?: string | null;
  stateName?: string | null;
  cityName?: string | null;
  serviceRadiusKm?: number;
  availability?: ServiceSchedule;
  credentials?: Array<Record<string, unknown>>;
  portfolio?: Array<Record<string, unknown>>;
  contactAction?: 'MESSAGE' | 'CALL' | 'BOOK';
  bookingHorizonDays?: number;
  images?: string[];
  tags?: string[];
  status?: 'DRAFT' | 'ACTIVE' | 'INACTIVE';
}

function isServiceCategory(slug: string): boolean {
  return SERVICE_CATEGORIES.some((category) => category.slug === slug);
}

function appendCategoryTag(tags: string[], serviceCategory: string): string[] {
  const set = new Set((tags ?? []).map((tag) => tag.toLowerCase()));
  set.add(serviceCategory);
  return [...set];
}

function slugify(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80) || 'service';
}

async function uniqueServiceSlug(name: string): Promise<string> {
  const base = `${slugify(name)}-service`;
  let slug = base;
  let index = 1;
  while (await withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.product.findUnique({ where: { slug }, select: { id: true } }))) {
    slug = `${base}-${index++}`;
  }
  return slug;
}

function scheduleFrom(availability: unknown, fallback?: ServiceSchedule): ServiceSchedule {
  const parsed = parseSchedule(availability);
  if (parsed.days?.length || parsed.weekends) return { ...parsed, slots: parsed.slots?.length ? parsed.slots : fallback?.slots ?? DEFAULT_SLOTS };
  return { days: fallback?.days ?? [1, 2, 3, 4, 5], slots: fallback?.slots ?? DEFAULT_SLOTS, timezone: parsed.timezone ?? fallback?.timezone ?? 'Africa/Lagos' };
}

/* ------------------------------------------------------------ provider profile */

export async function upsertProviderProfile(userId: number, input: ProviderProfileInput) {
  const vendor = await resolveProductVendor(userId);
  if (input.categories?.some((slug) => !isServiceCategory(slug))) {
    throw createError(400, 'INVALID_SERVICE_CATEGORY', `Unknown service category. Allowed: ${SERVICE_CATEGORIES.map((category) => category.slug).join(', ')}`);
  }
  const availability = (input.availability ?? {}) as Prisma.InputJsonValue;
  const credentials = (input.credentials ?? []) as unknown as Prisma.InputJsonValue;
  const portfolio = (input.portfolio ?? []) as unknown as Prisma.InputJsonValue;
  const data = {
    display_name: input.displayName.trim(),
    headline: input.headline.trim(),
    bio: input.bio ?? null,
    categories: input.categories ?? [],
    skills: (input.skills ?? []).map((skill) => skill.trim()).filter(Boolean),
    languages: input.languages ?? [],
    years_experience: Math.max(0, Math.min(60, input.yearsExperience ?? 0)),
    hourly_rate: input.hourlyRate ?? null,
    currency: (input.currency ?? 'NGN').toUpperCase().slice(0, 3),
    provider_kind: (input.providerKind ?? 'FREELANCER') as ProviderKind,
    delivery_modes: (input.deliveryModes ?? ['REMOTE']) as ServiceDeliveryMode[],
    country_id: input.countryId ?? null,
    state_id: input.stateId ?? null,
    city_id: input.cityId ?? null,
    country_name: input.countryName ?? null,
    state_name: input.stateName ?? null,
    city_name: input.cityName ?? null,
    service_radius_km: Math.max(0, Math.min(500, input.serviceRadiusKm ?? 0)),
    credentials,
    portfolio,
    availability,
    response_time_hours: Math.max(1, Math.min(168, input.responseTimeHours ?? 24)),
  };

  const profile = await withTenantContext(productVendorContext(vendor.tenant_id, userId), (dbtx) => dbtx.professionalServiceProfile.upsert({
    where: { user_id: userId },
    update: data,
    create: withTenantId({ user_id: userId, ...data, status: 'ACTIVE' }),
  }));

  await publishRealtime({
    type: 'service.profile_updated',
    aggregateType: 'professional_service_profile',
    aggregateId: userId,
    tenantId: vendor.tenant_id ?? null,
    payload: {
      userId,
      displayName: profile.display_name,
      headline: profile.headline,
      categories: profile.categories,
      cityName: profile.city_name,
      isVerified: profile.is_verified,
      revision: new Date(profile.updated_at).getTime(),
    },
    discriminator: new Date(profile.updated_at).getTime(),
  });

  return profile;
}

export async function getProviderProfile(userId: number, options: { includeInactive?: boolean } = {}) {
  const profile = await withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.professionalServiceProfile.findUnique({
    where: { user_id: userId },
    include: { user: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true, logo_url: true, is_verified: true, what_are_you_selling: true } } } } },
  }));
  if (!profile) throw createError(404, 'PROVIDER_PROFILE_NOT_FOUND', 'Professional service profile not found');
  if (profile.status !== 'ACTIVE' && !options.includeInactive) throw createError(404, 'PROVIDER_PROFILE_NOT_FOUND', 'Professional service profile not found');

  const listings = await withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.product.findMany({
    where: { vendor_id: userId, status: options.includeInactive ? undefined : 'ACTIVE', product_type: 'SERVICE' },
    include: { service_extension: true, category: { select: { id: true, name: true, slug: true } } },
    orderBy: { created_at: 'desc' },
    take: 50,
  })).catch(() => []);

  const verifiedCredentials = (Array.isArray(profile.credentials) ? profile.credentials : []).filter(
    (credential) => Boolean((credential as { verified?: boolean })?.verified),
  ).length;

  return {
    userId: profile.user_id,
    displayName: profile.display_name,
    headline: profile.headline,
    bio: profile.bio,
    categories: profile.categories,
    skills: profile.skills,
    languages: profile.languages,
    yearsExperience: profile.years_experience,
    hourlyRate: profile.hourly_rate != null ? Number(profile.hourly_rate) : null,
    currency: profile.currency,
    providerKind: profile.provider_kind,
    deliveryModes: profile.delivery_modes,
    location: { country: profile.country_name, state: profile.state_name, city: profile.city_name, countryId: profile.country_id, stateId: profile.state_id, cityId: profile.city_id },
    serviceRadiusKm: profile.service_radius_km,
    credentials: profile.credentials,
    verifiedCredentialCount: verifiedCredentials,
    portfolio: profile.portfolio,
    availability: profile.availability,
    nextAvailable: nextAvailableDate(parseSchedule(profile.availability)),
    responseTimeHours: profile.response_time_hours,
    isVerified: profile.is_verified,
    verificationStatus: profile.verification_status,
    rating: Number(profile.rating_average),
    ratingCount: profile.rating_count,
    completedJobs: profile.completed_jobs,
    status: profile.status,
    storeUrl: `/stores/${profile.user_id}`,
    businessName: profile.user?.vendor_profile?.business_name ?? profile.display_name,
    businessVerified: Boolean(profile.user?.vendor_profile?.is_verified),
    listings: listings.map((listing) => ({
      id: listing.id,
      name: listing.name,
      headline: listing.service_extension?.headline ?? listing.name,
      price: Number(listing.price),
      currency: listing.currency,
      pricingUnit: listing.service_extension?.pricing_unit ?? 'PROJECT',
      category: listing.category?.name ?? null,
      url: `/services/listings/${listing.id}`,
      image: (listing.images as { images?: string[] } | null)?.images?.[0] ?? null,
    })),
  };
}

export async function getMyProviderProfile(userId: number) {
  const profile = await withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.professionalServiceProfile.findUnique({ where: { user_id: userId } }));
  return profile ?? null;
}

/* ---------------------------------------------------------------- listings */

function validateListingInput(input: ServiceListingInput) {
  if (!input.name?.trim()) throw createError(400, 'INVALID_SERVICE_LISTING', 'A service title is required');
  if (!Number.isFinite(input.price) || input.price < 0) throw createError(400, 'INVALID_SERVICE_LISTING', 'A non-negative price is required');
  if (!isServiceCategory(input.serviceCategory)) {
    throw createError(400, 'INVALID_SERVICE_CATEGORY', `serviceCategory must be one of: ${SERVICE_CATEGORIES.map((category) => category.slug).join(', ')}`);
  }
  if (input.pricingUnit && !['HOUR', 'DAY', 'WEEK', 'PROJECT', 'SESSION'].includes(input.pricingUnit)) {
    throw createError(400, 'INVALID_PRICING_UNIT', 'pricingUnit must be HOUR, DAY, WEEK, PROJECT or SESSION');
  }
}

async function ensureProviderProfile(userId: number) {
  const profile = await getMyProviderProfile(userId);
  if (!profile) {
    throw createError(409, 'PROVIDER_PROFILE_REQUIRED', 'Create a professional service profile before publishing a service listing');
  }
  return profile;
}

/** Private Security Hire: approved-verification precheck for listing writes. */
async function assertVendorApprovedForSecurityCategory(
  userId: number,
  input: Partial<ServiceListingInput>,
  profile: { country_name?: string | null; country_id?: number | null },
) {
  // Resolve an ISO code from the explicit country name when it already is
  // one, else fall back to the profile. The authoritative per-type check
  // happens on the security detail; here we refuse unverified vendors early.
  const rawCountry = (input.countryName ?? profile.country_name ?? '').trim().toUpperCase();
  const countryCode = /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : null;
  const status = await loadSecurityVerificationStatus(userId);
  if (status !== 'APPROVED') {
    throw createError(403, 'SECURITY_NOT_ELIGIBLE', 'Private Security Hire listings require an approved WMPC security provider verification');
  }
  if (countryCode) {
    // Full per-country policy check needs a service type; use the first
    // approved type as the probe — detail attachment re-checks precisely.
    const serviceType = await firstApprovedSecurityServiceType(userId);
    if (serviceType) {
      await assertVendorCanTradeSecurity(userId, { serviceType, countryCode });
    }
  }
}

export async function createServiceListing(userId: number, input: ServiceListingInput) {
  validateListingInput(input);
  const vendor = await resolveProductVendor(userId);
  const profile = await ensureProviderProfile(userId);
  if (input.serviceCategory === PRIVATE_SECURITY_CATEGORY_SLUG) {
    // Regulated category: only verified security providers may publish.
    // The precise service type is gated again when the security detail is
    // attached (POST /private-security/listings/:id/detail) and at booking.
    await assertVendorApprovedForSecurityCategory(userId, input, profile);
  }

  const availability = scheduleFrom(input.availability ?? profile.availability, parseSchedule(profile.availability));
  const tags = appendCategoryTag(input.tags ?? [], input.serviceCategory);
  const images = input.images?.length ? { images: input.images, videos: [] } : undefined;

  const created = await withTenantContext(productVendorContext(vendor.tenant_id, userId), async (dbtx) => {
    const wanted = (input.status ?? 'ACTIVE') as ProductStatus;
    const { supplierNeedsReview } = await import('./supplier.service.js');
    const initialStatus: ProductStatus = await supplierNeedsReview(dbtx, userId, 'DRAFT', wanted) ? 'PENDING_REVIEW' : wanted;
    const product = await dbtx.product.create({
      data: withTenantId({
        vendor_id: userId,
        category_id: input.categoryId ?? null,
        name: input.name.trim(),
        slug: await uniqueServiceSlug(input.name),
        description: input.description ?? null,
        price: new Prisma.Decimal(input.price),
        currency: (profile.currency ?? 'NGN').slice(0, 3),
        status: initialStatus,
        product_type: 'SERVICE',
        images: images ?? undefined,
        tags,
      }),
    });
    await dbtx.serviceProduct.create({
      data: withTenantId({
        product_id: product.id,
        headline: input.headline ?? null,
        intake_form: {} as Prisma.InputJsonValue,
        milestones: [] as Prisma.InputJsonValue,
        skills: (input.skills ?? profile.skills).map((skill) => skill.trim()).filter(Boolean),
        languages: input.languages ?? profile.languages,
        pricing_unit: (input.pricingUnit ?? 'PROJECT') as ServicePricingUnit,
        delivery_mode: (input.deliveryMode ?? 'REMOTE') as ServiceDeliveryMode,
        duration_minutes: Math.max(15, Math.min(1_440, input.durationMinutes ?? 60)),
        country_id: input.countryId ?? profile.country_id,
        state_id: input.stateId ?? profile.state_id,
        city_id: input.cityId ?? profile.city_id,
        country_name: input.countryName ?? profile.country_name,
        state_name: input.stateName ?? profile.state_name,
        city_name: input.cityName ?? profile.city_name,
        service_radius_km: input.serviceRadiusKm ?? profile.service_radius_km,
        availability: availability as unknown as Prisma.InputJsonValue,
        credentials: (input.credentials ?? (profile.credentials as unknown as Array<Record<string, unknown>>)) as unknown as Prisma.InputJsonValue,
        portfolio: (input.portfolio ?? (profile.portfolio as unknown as Array<Record<string, unknown>>)) as unknown as Prisma.InputJsonValue,
        contact_action: input.contactAction ?? 'BOOK',
        booking_horizon_days: Math.max(1, Math.min(MAX_HORIZON_DAYS, input.bookingHorizonDays ?? 30)),
      }),
    });
    // Reuse the booking extension so appointments enforce slot capacity.
    await dbtx.bookingProduct.create({
      data: withTenantId({
        product_id: product.id,
        availability: availability as unknown as Prisma.InputJsonValue,
        timezone: availability.timezone ?? 'Africa/Lagos',
        max_per_slot: 1,
      }),
    });
    return product;
  });

  await publishRealtime({
    type: 'service.listing_created',
    aggregateType: 'product',
    aggregateId: created.id,
    tenantId: created.tenant_id ?? null,
    payload: {
      id: created.id,
      name: created.name,
      headline: input.headline ?? created.name,
      price: String(created.price),
      currency: created.currency,
      serviceCategory: input.serviceCategory,
      providerId: userId,
      cityName: input.cityName ?? profile.city_name,
      status: created.status,
    },
  });
  await indexServiceListing(created.id).catch(() => undefined);
  return getServiceListing(created.id);
}

export async function updateServiceListing(productId: number, userId: number, input: Partial<ServiceListingInput>) {
  const vendor = await resolveProductVendor(userId);
  const updated = await withTenantContext(productVendorContext(vendor.tenant_id, userId), async (dbtx) => {
    const product = await dbtx.product.findUnique({ where: { id: productId }, include: { service_extension: true } });
    if (!product) throw createError(404, 'NOT_FOUND', 'Service listing not found');
    if (product.vendor_id !== userId) throw createError(403, 'FORBIDDEN', 'You can only manage your own service listings');
    if (product.product_type !== 'SERVICE') throw createError(400, 'TYPE_MISMATCH', 'This listing is not a professional service');

    if (input.serviceCategory && !isServiceCategory(input.serviceCategory)) {
      throw createError(400, 'INVALID_SERVICE_CATEGORY', 'Unknown service category');
    }
    const effectiveCategory = input.serviceCategory ?? product.tags.find((tag) => isServiceCategory(tag)) ?? null;
    if (effectiveCategory === PRIVATE_SECURITY_CATEGORY_SLUG && (input.status === 'ACTIVE' || (!input.status && String(product.status) === 'ACTIVE'))) {
      await assertVendorApprovedForSecurityCategory(userId, input, {
        country_name: product.service_extension?.country_name ?? null,
      });
    }
    const nextPrice = input.price != null ? new Prisma.Decimal(input.price) : undefined;
    const nextStatus = input.status ? (input.status as ProductStatus) : undefined;
    const { supplierNeedsReview } = await import('./supplier.service.js');
    if (nextStatus && await supplierNeedsReview(dbtx, userId, product.status, nextStatus)) {
      throw createError(409, 'REVIEW_REQUIRED', 'This listing must be approved by the marketplace first');
    }
    const availability = input.availability
      ? scheduleFrom(input.availability, parseSchedule(product.service_extension?.availability))
      : null;

    const nextProduct = await dbtx.product.update({
      where: { id: productId },
      data: {
        ...(input.name ? { name: input.name, slug: `${slugify(input.name)}-service-${productId}` } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(nextPrice ? { price: nextPrice } : {}),
        ...(nextStatus ? { status: nextStatus } : {}),
        ...(input.categoryId !== undefined ? { category_id: input.categoryId } : {}),
        ...(input.tags || input.serviceCategory ? { tags: appendCategoryTag(input.tags ?? product.tags, input.serviceCategory ?? product.tags[0] ?? 'other-services') } : {}),
        ...(input.images ? { images: { images: input.images, videos: [] } } : {}),
      },
    });

    await dbtx.serviceProduct.update({
      where: { product_id: productId },
      data: {
        ...(input.headline !== undefined ? { headline: input.headline } : {}),
        ...(input.skills ? { skills: input.skills } : {}),
        ...(input.languages ? { languages: input.languages } : {}),
        ...(input.pricingUnit ? { pricing_unit: input.pricingUnit as ServicePricingUnit } : {}),
        ...(input.deliveryMode ? { delivery_mode: input.deliveryMode as ServiceDeliveryMode } : {}),
        ...(input.durationMinutes ? { duration_minutes: Math.max(15, Math.min(1_440, input.durationMinutes)) } : {}),
        ...(input.countryName !== undefined ? { country_name: input.countryName } : {}),
        ...(input.stateName !== undefined ? { state_name: input.stateName } : {}),
        ...(input.cityName !== undefined ? { city_name: input.cityName } : {}),
        ...(input.cityId !== undefined ? { city_id: input.cityId } : {}),
        ...(input.serviceRadiusKm !== undefined ? { service_radius_km: input.serviceRadiusKm } : {}),
        ...(availability ? { availability: availability as unknown as Prisma.InputJsonValue } : {}),
        ...(input.credentials ? { credentials: input.credentials as unknown as Prisma.InputJsonValue } : {}),
        ...(input.portfolio ? { portfolio: input.portfolio as unknown as Prisma.InputJsonValue } : {}),
        ...(input.contactAction ? { contact_action: input.contactAction } : {}),
        ...(input.bookingHorizonDays ? { booking_horizon_days: Math.max(1, Math.min(MAX_HORIZON_DAYS, input.bookingHorizonDays)) } : {}),
      },
    });

    if (availability) {
      await dbtx.bookingProduct.upsert({
        where: { product_id: productId },
        update: { availability: availability as unknown as Prisma.InputJsonValue, timezone: availability.timezone ?? 'Africa/Lagos' },
        create: withTenantId({ product_id: productId, availability: availability as unknown as Prisma.InputJsonValue, timezone: availability.timezone ?? 'Africa/Lagos', max_per_slot: 1 }),
      });
    }
    return nextProduct;
  });

  const paused = String(updated.status) !== 'ACTIVE';
  await publishRealtime({
    type: paused ? 'service.listing_paused' : 'service.listing_updated',
    aggregateType: 'product',
    aggregateId: updated.id,
    tenantId: updated.tenant_id ?? null,
    payload: {
      id: updated.id,
      name: updated.name,
      price: String(updated.price),
      status: updated.status,
      providerId: userId,
      availabilityChanged: Boolean(input.availability),
      revision: new Date(updated.updated_at).getTime(),
    },
    discriminator: new Date(updated.updated_at).getTime(),
  });
  await indexServiceListing(updated.id).catch(() => undefined);
  // The provider must still see a listing they just unpublished.
  return getServiceListing(updated.id, { includeInactive: true });
}

export async function getServiceListing(productId: number, options: { includeInactive?: boolean; withAvailability?: boolean } = {}) {
  const row = await withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.product.findUnique({
    where: { id: productId },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      vendor: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true, logo_url: true, is_verified: true, what_are_you_selling: true, business_description: true } } } },
      service_extension: true,
      booking_extension: true,
    },
  }));
  if (!row || row.product_type !== 'SERVICE') throw createError(404, 'SERVICE_LISTING_NOT_FOUND', 'Service listing not found');
  if (row.status !== 'ACTIVE' && !options.includeInactive) throw createError(404, 'SERVICE_LISTING_NOT_FOUND', 'Service listing not found');

  const profile = await withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.professionalServiceProfile.findUnique({ where: { user_id: row.vendor_id } })).catch(() => null);
  const schedule = scheduleFrom(row.service_extension?.availability ?? row.booking_extension?.availability, parseSchedule(profile?.availability));

  return {
    id: row.id,
    name: row.name,
    headline: row.service_extension?.headline ?? row.name,
    description: row.description,
    price: Number(row.price),
    currency: row.currency,
    pricingUnit: row.service_extension?.pricing_unit ?? 'PROJECT',
    deliveryMode: row.service_extension?.delivery_mode ?? 'REMOTE',
    durationMinutes: row.service_extension?.duration_minutes ?? 60,
    category: {
      catalogId: row.category?.id ?? null,
      catalogName: row.category?.name ?? null,
      serviceCategory: row.tags.find((tag) => isServiceCategory(tag)) ?? null,
    },
    skills: row.service_extension?.skills ?? [],
    languages: row.service_extension?.languages ?? [],
    location: {
      country: row.service_extension?.country_name ?? null,
      state: row.service_extension?.state_name ?? null,
      city: row.service_extension?.city_name ?? null,
      countryId: row.service_extension?.country_id ?? null,
      stateId: row.service_extension?.state_id ?? null,
      cityId: row.service_extension?.city_id ?? null,
      serviceRadiusKm: row.service_extension?.service_radius_km ?? 0,
    },
    availability: schedule,
    nextAvailable: nextAvailableDate(schedule),
    credentials: row.service_extension?.credentials ?? [],
    portfolio: row.service_extension?.portfolio ?? [],
    contactAction: row.service_extension?.contact_action ?? 'BOOK',
    bookingHorizonDays: row.service_extension?.booking_horizon_days ?? 30,
    status: row.status,
    images: (row.images as { images?: string[] } | null)?.images ?? [],
    rating: Number(row.average_rating),
    ratingCount: row.rating_count,
    url: `/services/listings/${row.id}`,
    provider: {
      userId: row.vendor_id,
      businessName: row.vendor?.vendor_profile?.business_name ?? null,
      displayName: profile?.display_name ?? [row.vendor?.first_name, row.vendor?.last_name].filter(Boolean).join(' '),
      headline: profile?.headline ?? row.vendor?.vendor_profile?.what_are_you_selling ?? null,
      bio: profile?.bio ?? row.vendor?.vendor_profile?.business_description ?? null,
      logoUrl: row.vendor?.vendor_profile?.logo_url ?? null,
      isVerified: Boolean(profile?.is_verified ?? row.vendor?.vendor_profile?.is_verified),
      verificationStatus: profile?.verification_status ?? 'UNVERIFIED',
      rating: profile ? Number(profile.rating_average) : Number(row.average_rating),
      ratingCount: profile?.rating_count ?? row.rating_count,
      completedJobs: profile?.completed_jobs ?? 0,
      responseTimeHours: profile?.response_time_hours ?? 24,
      skills: profile?.skills ?? row.service_extension?.skills ?? [],
      credentials: profile?.credentials ?? row.service_extension?.credentials ?? [],
      portfolio: profile?.portfolio ?? row.service_extension?.portfolio ?? [],
      storeUrl: `/stores/${row.vendor_id}`,
      contactAction: row.service_extension?.contact_action ?? 'BOOK',
      bookingUrl: `/bookings?service=${row.id}`,
    },
    ...(options.withAvailability ? { availabilityCalendar: await getServiceAvailability(row.id) } : {}),
  };
}

/* ------------------------------------------------------------- availability */

function timezoneOffsetMinutes(timeZone: string, at: Date): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(at).reduce<Record<string, string>>((acc, part) => {
      if (part.type !== 'literal') acc[part.type] = part.value;
      return acc;
    }, {});
    const asUTC = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
    return Math.round((asUTC - at.getTime()) / 60_000);
  } catch {
    return 0;
  }
}

/** A wall-clock date+time in the provider's timezone → the real instant. */
export function zonedSlot(dateISO: string, time: string, timeZone: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  const naive = new Date(`${dateISO}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00.000Z`);
  const offset = timezoneOffsetMinutes(timeZone || 'UTC', naive);
  return new Date(naive.getTime() - offset * 60_000);
}

export interface AvailabilitySlot { start: string; end: string; available: boolean; reason?: 'PAST' | 'BOOKED' | 'FULL' }
export interface AvailabilityDay { date: string; weekday: number; slots: AvailabilitySlot[] }

export async function getServiceAvailability(productId: number, options: { from?: Date; days?: number; durationMinutes?: number } = {}): Promise<{ timezone: string; durationMinutes: number; days: AvailabilityDay[] }> {
  const row = await withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.product.findUnique({
    where: { id: productId },
    include: { service_extension: true, booking_extension: true },
  }));
  if (!row) throw createError(404, 'SERVICE_LISTING_NOT_FOUND', 'Service listing not found');
  const schedule = scheduleFrom(row.service_extension?.availability ?? row.booking_extension?.availability);
  const timezone = schedule.timezone ?? row.booking_extension?.timezone ?? 'Africa/Lagos';
  const durationMinutes = Math.max(15, Math.min(480, options.durationMinutes ?? row.service_extension?.duration_minutes ?? 60));
  const maxPerSlot = row.booking_extension?.max_per_slot ?? 1;
  const now = new Date();
  const from = options.from ?? now;
  const horizon = Math.max(1, Math.min(MAX_HORIZON_DAYS, options.days ?? row.service_extension?.booking_horizon_days ?? 30));

  const windowStart = new Date(from.getTime() - 86_400_000);
  const windowEnd = new Date(from.getTime() + horizon * 86_400_000);
  const existing = await withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.appointment.findMany({
    where: { product_id: productId, status: { notIn: ['CANCELLED'] }, slot_start: { gte: windowStart, lte: windowEnd } },
    select: { slot_start: true, slot_end: true },
  })).catch(() => [] as Array<{ slot_start: Date; slot_end: Date }>);

  const startDateISO = new Date(from.getTime());
  startDateISO.setUTCHours(0, 0, 0, 0);
  const days: AvailabilityDay[] = [];
  for (let offset = 0; offset < horizon; offset++) {
    const dayCursor = new Date(startDateISO.getTime() + offset * 86_400_000);
    const dateISO = dayCursor.toISOString().slice(0, 10);
    const weekday = new Date(`${dateISO}T12:00:00.000Z`).getUTCDay();
    if (!worksOnDay(schedule, new Date(`${dateISO}T12:00:00.000Z`))) continue;
    const slots: AvailabilitySlot[] = [];
    for (const time of (schedule.slots ?? DEFAULT_SLOTS)) {
      const start = zonedSlot(dateISO, time, timezone);
      const end = new Date(start.getTime() + durationMinutes * 60_000);
      if (start.getTime() <= now.getTime()) {
        slots.push({ start: start.toISOString(), end: end.toISOString(), available: false, reason: 'PAST' });
        continue;
      }
      const overlapping = existing.filter((appointment) => detectAppointmentConflict([{ slot_start: new Date(appointment.slot_start), slot_end: new Date(appointment.slot_end) }], { slot_start: start, slot_end: end })).length;
      if (overlapping >= maxPerSlot) {
        slots.push({ start: start.toISOString(), end: end.toISOString(), available: false, reason: overlapping > 1 ? 'FULL' : 'BOOKED' });
        continue;
      }
      slots.push({ start: start.toISOString(), end: end.toISOString(), available: true });
    }
    days.push({ date: dateISO, weekday, slots });
  }
  return { timezone, durationMinutes, days };
}

/* ---------------------------------------------------------------- bookings */

export interface BookServiceInput {
  customerId: number;
  productId: number;
  slotStart: Date;
  notes?: string;
  timezone?: string;
  /** Set by the AI EXECUTE flow after the user confirms the prepared action. */
  confirmed?: boolean;
}

export async function bookServiceListing(input: BookServiceInput) {
  const listing = await getServiceListing(input.productId, { withAvailability: true });
  if (listing.category.serviceCategory === PRIVATE_SECURITY_CATEGORY_SLUG) {
    await assertSecurityListingBookable(input.productId);
  }
  if (!input.confirmed) {
    // A direct API booking is the explicit confirmation; the AI path sets this
    // flag only after the user approves the prepared action.
  }
  if (listing.contactAction === 'CALL') {
    throw createError(409, 'LISTING_REQUIRES_CONTACT', 'This provider takes bookings by phone. Use the contact action instead.');
  }
  const start = new Date(input.slotStart);
  if (Number.isNaN(start.getTime())) throw createError(400, 'INVALID_SLOT', 'A valid slotStart is required');
  if (start.getTime() < Date.now()) throw createError(400, 'SLOT_IN_PAST', 'Choose a future slot');

  const horizonEnd = new Date(Date.now() + listing.bookingHorizonDays * 86_400_000);
  if (start.getTime() > horizonEnd.getTime()) throw createError(400, 'SLOT_OUT_OF_HORIZON', `Bookings open ${listing.bookingHorizonDays} days ahead`);

  const calendar = listing.availabilityCalendar!;
  const day = calendar.days.find((entry) => entry.slots.some((slot) => slot.start === start.toISOString()));
  if (!day) throw createError(400, 'SLOT_NOT_OFFERED', 'That time is not in the provider’s availability');
  const slot = day.slots.find((entry) => entry.start === start.toISOString())!;
  if (!slot.available) {
    throw createError(409, 'SLOT_UNAVAILABLE', slot.reason === 'FULL' ? 'That slot is fully booked' : 'That slot is no longer available');
  }

  const durationMinutes = calendar.durationMinutes;
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  const appointment = await bookAppointment({
    productId: input.productId,
    vendorId: listing.provider.userId,
    customerId: input.customerId,
    slotStart: start,
    slotEnd: end,
    timezone: input.timezone ?? calendar.timezone,
    notes: input.notes,
  });

  const tenantId = (appointment as { tenant_id?: number | null }).tenant_id ?? null;
  await publishRealtime({
    type: 'booking.created',
    aggregateType: 'appointment',
    aggregateId: appointment.id,
    tenantId,
    audience: { scope: 'USER', userIds: [input.customerId] },
    payload: {
      id: appointment.id,
      productId: input.productId,
      serviceTitle: listing.name,
      slotStart: start.toISOString(),
      slotEnd: end.toISOString(),
      status: appointment.status,
      providerId: listing.provider.userId,
    },
  });
  await publishRealtime({
    type: 'booking.updated',
    aggregateType: 'appointment',
    aggregateId: appointment.id,
    tenantId,
    audience: { scope: 'VENDOR', vendorIds: [listing.provider.userId] },
    payload: {
      id: appointment.id,
      productId: input.productId,
      serviceTitle: listing.name,
      slotStart: start.toISOString(),
      slotEnd: end.toISOString(),
      status: appointment.status,
      customerId: input.customerId,
    },
  });

  return {
    id: appointment.id,
    productId: appointment.product_id,
    vendorId: appointment.vendor_id,
    customerId: appointment.customer_id,
    slotStart: new Date(appointment.slot_start).toISOString(),
    slotEnd: new Date(appointment.slot_end).toISOString(),
    status: appointment.status,
    timezone: appointment.timezone,
    serviceTitle: listing.name,
    meetingUrl: appointment.meeting_url,
    bookingUrl: '/bookings',
  };
}

export async function listProviderBookings(userId: number, role: string) {
  if (role === 'VENDOR') return listVendorAppointments(userId);
  const tenantRows = await withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.appointment.findMany({
    where: { customer_id: userId, status: { notIn: ['CANCELLED'] }, slot_start: { gte: new Date(Date.now() - 86_400_000) } },
    include: { product: { select: { id: true, name: true, product_type: true } } },
    orderBy: { slot_start: 'asc' },
    take: 50,
  })).catch(() => []);
  return tenantRows;
}

/* ---------------------------------------------------------- search indexing */

export async function indexServiceListing(productId: number): Promise<{ indexed: boolean }> {
  const listing = await getServiceListing(productId, { includeInactive: true });
  const content = [
    listing.name,
    listing.headline,
    listing.description ?? '',
    listing.category.serviceCategory ?? '',
    listing.skills.join(' '),
    listing.provider.displayName ?? '',
    listing.provider.businessName ?? '',
    listing.location.city ?? '',
    listing.location.state ?? '',
  ].join(' \n ');
  await indexEntity('service', productId, content, listing.headline);
  return { indexed: true };
}

/**
 * The caller's own service listings — including drafts and paused rows.
 * Public search only ever sees ACTIVE products; providers must still be able to
 * find and reactivate what they paused.
 */
export async function listMyServiceListings(userId: number) {
  const rows = await withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.product.findMany({
    where: { vendor_id: userId, product_type: 'SERVICE' },
    include: { service_extension: true, category: { select: { id: true, name: true, slug: true } } },
    orderBy: { created_at: 'desc' },
    take: 100,
  }));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    headline: row.service_extension?.headline ?? row.name,
    description: row.description,
    price: Number(row.price),
    currency: row.currency,
    pricingUnit: row.service_extension?.pricing_unit ?? 'PROJECT',
    deliveryMode: row.service_extension?.delivery_mode ?? 'REMOTE',
    durationMinutes: row.service_extension?.duration_minutes ?? 60,
    serviceCategory: row.tags.find((tag) => isServiceCategory(tag)) ?? null,
    category: row.category ? { id: row.category.id, name: row.category.name } : null,
    status: row.status,
    nextAvailable: nextAvailableDate(scheduleFrom(row.service_extension?.availability)),
    bookings: 0,
    url: `/services/listings/${row.id}`,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

/** Rebuild the search index for every published service listing (ops command). */
export async function reindexServiceListings(): Promise<{ indexed: number; failed: number }> {
  const rows = await withFreshTenantContext(searchPlatformContext(), (dbtx) => dbtx.product.findMany({
    where: { product_type: 'SERVICE', status: 'ACTIVE' },
    select: { id: true },
    take: 2_000,
  }));
  let indexed = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      await indexServiceListing(row.id);
      indexed += 1;
    } catch {
      failed += 1;
    }
  }
  return { indexed, failed };
}
