#!/usr/bin/env node
/**
 * Realistic professional-services discovery data (local/CI/staging).
 *
 * Creates the reference geography the service search filters need (Nigeria +
 * Abuja/Lagos with coordinates), the catalogue categories service listings are
 * filed under, and six real-shaped providers with listings, skills, credentials,
 * portfolios and weekly availability. Everything is written through the SAME
 * services the API uses (product vendor context, provider profile, service
 * listing) — no back-door inserts of fake rows and no second catalogue.
 *
 * Idempotent: re-running updates the provider profile and skips listings that
 * already exist (matched by provider + title).
 *
 * Usage:
 *   node --env-file=.env.local --import tsx scripts/seed-professional-services.ts
 *   npm run db:seed:services
 */
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import { withTenantContext } from '../src/config/database.js';
import { authIdentityContext } from '../src/services/auth.service.js';
import { randomBytes } from 'node:crypto';
import { hashPassword } from '../src/utils/hash.js';
import { upsertProviderProfile, createServiceListing, getMyProviderProfile } from '../src/services/professionalService.service.js';
import { searchPlatformContext } from '../src/services/search.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Sample provider accounts are created WITHOUT a usable password: each gets a
// random, never-displayed secret, so nobody can sign in to them with a shared
// or guessable credential. A real owner claims an account through the normal
// password-reset flow. This script is for local/staging discovery data only.
if (process.env.NODE_ENV === 'production') {
  throw new Error('seed-professional-services refuses to run with NODE_ENV=production');
}

const SERVICES_CATEGORY = { name: 'Professional Services', slug: 'professional-services' };
const CATEGORY_DEFS = [
  { name: 'Repairs & maintenance', slug: 'services-repairs' },
  { name: 'Home & property', slug: 'services-home' },
  { name: 'Tech & digital', slug: 'services-tech' },
  { name: 'Events & catering', slug: 'services-events' },
];

const SCHEDULE_WEEKDAY = { days: [1, 2, 3, 4, 5], slots: ['09:00', '10:00', '11:00', '14:00', '15:00'], timezone: 'Africa/Lagos' };
const SCHEDULE_ALL_WEEK = { days: [0, 1, 2, 3, 4, 5, 6], slots: ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00'], timezone: 'Africa/Lagos' };
const SCHEDULE_WEEKEND = { days: [4, 5, 6], slots: ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00'], timezone: 'Africa/Lagos' };

interface ProviderSeed {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  businessName: string;
  selling: string;
  profile: Parameters<typeof upsertProviderProfile>[1];
  listings: Array<Parameters<typeof createServiceListing>[1]>;
}

const PROVIDERS: ProviderSeed[] = [
  {
    email: 'adaora.web@windels.test',
    firstName: 'Adaora',
    lastName: 'Okafor',
    phone: '+2348030000101',
    businessName: 'Adaora Web Studio',
    selling: 'Professional website development, e-commerce builds and web maintenance for Nigerian businesses.',
    profile: {
      displayName: 'Adaora Okafor',
      headline: 'Professional website developer — React, Node.js, WordPress',
      bio: 'I build fast, mobile-first websites and online stores for small businesses. Seven years of delivery across Abuja and remote clients, with handover documentation and a 30-day support window.',
      categories: ['tech-digital'],
      skills: ['react', 'node.js', 'wordpress', 'ecommerce', 'seo', 'web design', 'website developer'],
      languages: ['English', 'Igbo'],
      yearsExperience: 7,
      hourlyRate: 15000,
      providerKind: 'FREELANCER',
      deliveryModes: ['REMOTE', 'ONSITE'],
      countryName: 'Nigeria', stateName: 'FCT', cityName: 'Abuja', serviceRadiusKm: 25,
      credentials: [
        { title: 'B.Sc Computer Science', issuer: 'University of Nigeria, Nsukka', year: 2016, verified: true },
        { title: 'Google Mobile Web Specialist', issuer: 'Google', year: 2020, verified: true },
      ],
      portfolio: [
        { title: 'Fabric store e-commerce', description: 'WooCommerce store with Paystack checkout and delivery zones.', image: null, url: null },
        { title: 'Clinic booking site', description: 'Appointment booking site with SMS reminders.', image: null, url: null },
      ],
      availability: SCHEDULE_WEEKDAY,
      responseTimeHours: 4,
    },
    listings: [
      {
        name: 'Professional website development',
        headline: 'Professional website developer — business sites from ₦250,000',
        description: 'A complete business website: discovery call, 5-page responsive build, contact/WhatsApp integration, SEO basics, analytics, training and 30 days of support. Fixed scope, fixed price.',
        price: 250000, serviceCategory: 'tech-digital', skills: ['react', 'wordpress', 'seo', 'web design'],
        pricingUnit: 'PROJECT', deliveryMode: 'REMOTE', durationMinutes: 60, cityName: 'Abuja', stateName: 'FCT', countryName: 'Nigeria',
        availability: SCHEDULE_WEEKDAY, bookingHorizonDays: 30, contactAction: 'BOOK',
        tags: ['website', 'web development', 'developer'],
      },
      {
        name: 'Website consultation and technical audit',
        headline: 'One-hour website consultation — performance, SEO and conversion review',
        description: 'Screen-share consultation covering your current site, performance, SEO and checkout conversion. You receive a written action list within 24 hours.',
        price: 25000, serviceCategory: 'tech-digital', skills: ['seo', 'consulting', 'web design'],
        pricingUnit: 'SESSION', deliveryMode: 'REMOTE', durationMinutes: 60, cityName: 'Abuja', stateName: 'FCT', countryName: 'Nigeria',
        availability: SCHEDULE_WEEKDAY, bookingHorizonDays: 21, contactAction: 'BOOK',
        tags: ['consultation', 'website audit'],
      },
    ],
  },
  {
    email: 'ibrahim.design@windels.test',
    firstName: 'Ibrahim',
    lastName: 'Bello',
    phone: '+2348030000102',
    businessName: 'Bello Graphic House',
    selling: 'Brand identity, logo and social media design for startups and growing businesses.',
    profile: {
      displayName: 'Ibrahim Bello',
      headline: 'Graphic designer — brand identity, logos and social media kits',
      bio: 'Brand designer working with founders on identity systems: logo, colour, type and templates. Every project includes source files and a short brand guide.',
      categories: ['tech-digital', 'business-legal'],
      skills: ['graphic design', 'branding', 'logo', 'illustrator', 'photoshop', 'social media design'],
      languages: ['English', 'Hausa'],
      yearsExperience: 5,
      hourlyRate: 7500,
      providerKind: 'FREELANCER',
      deliveryModes: ['REMOTE'],
      countryName: 'Nigeria', stateName: 'Lagos', cityName: 'Lagos', serviceRadiusKm: 0,
      credentials: [{ title: 'Adobe Certified Professional', issuer: 'Adobe', year: 2021, verified: true }],
      portfolio: [
        { title: 'Fintech brand identity', description: 'Logo, palette and pitch deck for a lending startup.', image: null, url: null },
        { title: 'Restaurant menu system', description: 'Menu, packaging and social templates.', image: null, url: null },
      ],
      availability: SCHEDULE_WEEKDAY,
      responseTimeHours: 6,
    },
    listings: [
      {
        name: 'Brand identity and logo design',
        headline: 'Complete brand identity package — logo, colours, type and brand guide',
        description: 'Three logo directions, two refinement rounds, final logo suite, colour palette, typography and a 10-page brand guide. Source files included.',
        price: 85000, serviceCategory: 'tech-digital', skills: ['graphic design', 'branding', 'logo'],
        pricingUnit: 'PROJECT', deliveryMode: 'REMOTE', durationMinutes: 45, cityName: 'Lagos', stateName: 'Lagos', countryName: 'Nigeria',
        availability: SCHEDULE_WEEKDAY, bookingHorizonDays: 30, contactAction: 'BOOK',
        tags: ['graphic design', 'logo', 'branding'],
      },
    ],
  },
  {
    email: 'chinedu.plumbing@windels.test',
    firstName: 'Chinedu',
    lastName: 'Eze',
    phone: '+2348030000103',
    businessName: 'Eze Plumbing Services',
    selling: 'Plumbing repairs, leak detection, pipe installation and bathroom fittings in Abuja.',
    profile: {
      displayName: 'Chinedu Eze',
      headline: 'Plumber — leak repair, pipe installation and bathroom fittings',
      bio: 'Licensed plumber serving Abuja households and small offices. Same-day call-outs for leaks, with a written quote before any work starts.',
      categories: ['home-services'],
      skills: ['plumbing', 'leak repair', 'pipe installation', 'bathroom fitting'],
      languages: ['English', 'Igbo'],
      yearsExperience: 11,
      hourlyRate: 8000,
      providerKind: 'BUSINESS',
      deliveryModes: ['ONSITE'],
      countryName: 'Nigeria', stateName: 'FCT', cityName: 'Abuja', serviceRadiusKm: 30,
      credentials: [{ title: 'Certified Plumber', issuer: 'FCT Trade Association', year: 2015, verified: true }],
      portfolio: [{ title: 'Bathroom refit — Gwarinpa', description: 'Full bathroom pipe replacement and fittings.', image: null, url: null }],
      availability: SCHEDULE_ALL_WEEK,
      responseTimeHours: 2,
    },
    listings: [
      {
        name: 'Plumbing repair and leak fixing',
        headline: 'Plumbers near you — leak repair and pipe fixing in Abuja',
        description: 'Diagnosis and repair of leaking pipes, taps, cisterns and water heaters. Price covers the first two hours on site; parts are quoted separately.',
        price: 25000, serviceCategory: 'home-services', skills: ['plumbing', 'leak repair', 'pipe installation'],
        pricingUnit: 'SESSION', deliveryMode: 'ONSITE', durationMinutes: 120, cityName: 'Abuja', stateName: 'FCT', countryName: 'Nigeria',
        availability: SCHEDULE_ALL_WEEK, bookingHorizonDays: 14, contactAction: 'BOOK', serviceRadiusKm: 30,
        tags: ['plumber', 'plumbing', 'repair'],
      },
    ],
  },
  {
    email: 'ngozi.cleaning@windels.test',
    firstName: 'Ngozi',
    lastName: 'Adeyemi',
    phone: '+2348030000104',
    businessName: 'Sparkle Home Cleaning',
    selling: 'Home and office deep cleaning, post-construction cleaning and laundry in Abuja.',
    profile: {
      displayName: 'Ngozi Adeyemi',
      headline: 'Cleaning service vendor — deep cleaning for homes and offices',
      bio: 'Vetted cleaning team covering Abuja. Two-person crew, own equipment and eco-friendly supplies. Satisfaction check before payment.',
      categories: ['home-services'],
      skills: ['home cleaning', 'deep clean', 'office cleaning', 'post construction cleaning', 'laundry'],
      languages: ['English', 'Yoruba'],
      yearsExperience: 6,
      hourlyRate: 5000,
      providerKind: 'BUSINESS',
      deliveryModes: ['ONSITE'],
      countryName: 'Nigeria', stateName: 'FCT', cityName: 'Abuja', serviceRadiusKm: 20,
      credentials: [{ title: 'Background-checked team', issuer: 'WMPC verification', year: 2025, verified: true }],
      portfolio: [{ title: 'Post-construction clean — Wuse II', description: 'Three-bedroom duplex handover clean.', image: null, url: null }],
      availability: SCHEDULE_ALL_WEEK,
      responseTimeHours: 3,
    },
    listings: [
      {
        name: 'Deep home cleaning',
        headline: 'Deep cleaning service vendors in Abuja — homes and offices',
        description: 'Full deep clean of a two-to-three bedroom home: kitchen, bathrooms, living areas, windows and floors. Supplies and equipment included.',
        price: 35000, serviceCategory: 'home-services', skills: ['home cleaning', 'deep clean', 'office cleaning'],
        pricingUnit: 'SESSION', deliveryMode: 'ONSITE', durationMinutes: 180, cityName: 'Abuja', stateName: 'FCT', countryName: 'Nigeria',
        availability: SCHEDULE_ALL_WEEK, bookingHorizonDays: 21, contactAction: 'BOOK', serviceRadiusKm: 20,
        tags: ['cleaning', 'home cleaning', 'deep clean'],
      },
    ],
  },
  {
    email: 'tunde.photography@windels.test',
    firstName: 'Tunde',
    lastName: 'Bakare',
    phone: '+2348030000105',
    businessName: 'Bakare Lens Photography',
    selling: 'Event, portrait and product photography with same-week edited galleries.',
    profile: {
      displayName: 'Tunde Bakare',
      headline: 'Photographer — events, portraits and product photography',
      bio: 'Lagos-based photographer covering weddings, corporate events and product shoots. Edited gallery delivered within five working days.',
      categories: ['events-catering', 'tech-digital'],
      skills: ['photography', 'event photography', 'portrait', 'product photography', 'videography'],
      languages: ['English', 'Yoruba'],
      yearsExperience: 9,
      hourlyRate: 20000,
      providerKind: 'FREELANCER',
      deliveryModes: ['ONSITE', 'HYBRID'],
      countryName: 'Nigeria', stateName: 'Lagos', cityName: 'Lagos', serviceRadiusKm: 40,
      credentials: [{ title: 'Nikon Professional Services member', issuer: 'Nikon', year: 2019, verified: true }],
      portfolio: [
        { title: 'Corporate gala — Victoria Island', description: 'Two-camera coverage of a 400-guest gala.', image: null, url: null },
        { title: 'Product catalogue shoot', description: '60 SKUs shot for an online store.', image: null, url: null },
      ],
      availability: SCHEDULE_WEEKEND,
      responseTimeHours: 8,
    },
    listings: [
      {
        name: 'Event and portrait photography',
        headline: 'Photographer available this weekend — events and portraits',
        description: 'Half-day event coverage with one photographer, edited gallery within five working days and a print-release licence. Weekend and evening slots available.',
        price: 150000, serviceCategory: 'events-catering', skills: ['photography', 'event photography', 'portrait'],
        pricingUnit: 'DAY', deliveryMode: 'ONSITE', durationMinutes: 240, cityName: 'Lagos', stateName: 'Lagos', countryName: 'Nigeria',
        availability: SCHEDULE_WEEKEND, bookingHorizonDays: 45, contactAction: 'BOOK', serviceRadiusKm: 40,
        tags: ['photographer', 'photography', 'events'],
      },
    ],
  },
  {
    email: 'grace.repairs@windels.test',
    firstName: 'Grace',
    lastName: 'Nwosu',
    phone: '+2348030000106',
    businessName: 'FixIt Laptop Clinic',
    selling: 'Laptop and phone repair, screen replacement and data recovery in Abuja.',
    profile: {
      displayName: 'Grace Nwosu',
      headline: 'Laptop repair technician — screens, batteries and data recovery',
      bio: 'Certified laptop technician with a walk-in clinic in Abuja and pickup within the city. Free diagnosis, 90-day warranty on parts.',
      categories: ['repairs'],
      skills: ['laptop repair', 'phone repair', 'screen replacement', 'data recovery', 'hardware diagnostics'],
      languages: ['English'],
      yearsExperience: 8,
      hourlyRate: 6000,
      providerKind: 'BUSINESS',
      deliveryModes: ['ONSITE', 'REMOTE'],
      countryName: 'Nigeria', stateName: 'FCT', cityName: 'Abuja', serviceRadiusKm: 15,
      credentials: [
        { title: 'CompTIA A+', issuer: 'CompTIA', year: 2018, verified: true },
        { title: 'Apple Certified Mac Technician', issuer: 'Apple', year: 2021, verified: false },
      ],
      portfolio: [{ title: 'MacBook logic board repair', description: 'Board-level repair and data recovery for a design studio.', image: null, url: null }],
      availability: SCHEDULE_ALL_WEEK,
      responseTimeHours: 3,
    },
    listings: [
      {
        name: 'Laptop repair and diagnostics',
        headline: 'Book a laptop repair service — diagnosis, screens and batteries',
        description: 'Free diagnosis, then a quoted repair. Screen replacement, keyboard, battery, charging port and software recovery. 90-day warranty on replaced parts.',
        price: 20000, serviceCategory: 'repairs', skills: ['laptop repair', 'screen replacement', 'data recovery'],
        pricingUnit: 'SESSION', deliveryMode: 'ONSITE', durationMinutes: 90, cityName: 'Abuja', stateName: 'FCT', countryName: 'Nigeria',
        availability: SCHEDULE_ALL_WEEK, bookingHorizonDays: 14, contactAction: 'BOOK', serviceRadiusKm: 15,
        tags: ['laptop repair', 'repair', 'technician'],
      },
    ],
  },
];

const GEO = {
  country: { iso2: 'NG', iso3: 'NGA', name: 'Nigeria', phone_code: '+234', currency: 'NGN', region: 'Africa', subregion: 'Western Africa', lat: 9.0820, lng: 8.6753 },
  states: [
    { code: 'FC', name: 'FCT', lat: 9.0579, lng: 7.4951 },
    { code: 'LA', name: 'Lagos', lat: 6.5244, lng: 3.3792 },
  ],
  cities: [
    { stateCode: 'FC', name: 'Abuja', lat: 9.0765, lng: 7.3986, timezone: 'Africa/Lagos' },
    { stateCode: 'LA', name: 'Lagos', lat: 6.5244, lng: 3.3792, timezone: 'Africa/Lagos' },
  ],
};

async function ensureGeography(): Promise<{ countryId: number; stateIds: Record<string, number>; cityIds: Record<string, number>; cityStateIds: Record<string, number> }> {
  return withTenantContext(searchPlatformContext(), async (db) => {
    const country = await db.country.upsert({
      where: { iso2: 'NG' },
      update: { name: GEO.country.name },
      create: GEO.country,
    });
    const stateIds: Record<string, number> = {};
    for (const state of GEO.states) {
      const row = await db.state.upsert({
        where: { country_id_code: { country_id: country.id, code: state.code } },
        update: { name: state.name },
        create: { country_id: country.id, code: state.code, name: state.name, lat: state.lat, lng: state.lng },
      }).catch(async () => {
        const existing = await db.state.findFirst({ where: { country_id: country.id, code: state.code } });
        return existing ?? db.state.create({ data: { country_id: country.id, code: state.code, name: state.name, lat: state.lat, lng: state.lng } });
      });
      stateIds[state.code] = row.id;
    }
    const cityIds: Record<string, number> = {};
    const cityStateIds: Record<string, number> = {};
    for (const city of GEO.cities) {
      const stateId = stateIds[city.stateCode];
      const existing = await db.city.findFirst({ where: { state_id: stateId, name: city.name } });
      const row = existing ?? await db.city.create({
        data: { state_id: stateId, country_id: country.id, name: city.name, lat: city.lat, lng: city.lng, timezone: city.timezone },
      });
      cityIds[city.name] = row.id;
      cityStateIds[city.name] = stateId;
    }
    return { countryId: country.id, stateIds, cityIds, cityStateIds };
  });
}

async function ensureCategories(): Promise<Record<string, number>> {
  return withTenantContext(searchPlatformContext(), async (db) => {
    const parent = await db.productCategory.upsert({
      where: { slug: SERVICES_CATEGORY.slug },
      update: { name: SERVICES_CATEGORY.name },
      create: { name: SERVICES_CATEGORY.name, slug: SERVICES_CATEGORY.slug },
    });
    const map: Record<string, number> = {};
    for (const def of CATEGORY_DEFS) {
      const row = await db.productCategory.upsert({
        where: { slug: def.slug },
        update: { name: def.name, parent_id: parent.id },
        create: { name: def.name, slug: def.slug, parent_id: parent.id },
      });
      map[def.slug] = row.id;
    }
    return map;
  });
}

async function ensureTenant(): Promise<number> {
  const tenant = await withTenantContext(authIdentityContext(), async (db) => db.tenant.findFirst({ where: { status: 'ACTIVE' }, orderBy: { id: 'asc' } }));
  if (!tenant) throw new Error('No active tenant found — run migrations first');
  return tenant.id;
}

async function ensureVendor(input: ProviderSeed, tenantId: number, passwordHash: string): Promise<number> {
  const role = await withTenantContext(authIdentityContext(), async (db) => db.role.findUnique({ where: { name: 'VENDOR' } }));
  if (!role) throw new Error('VENDOR role missing — run the reference seed first');

  return withTenantContext({ ...searchPlatformContext(), tenantId, userId: null, platformRole: 'SUPER_ADMIN', serviceIdentity: 'seed-professional-services' }, async (db) => {
    const existing = await db.user.findUnique({ where: { email: input.email } });
    if (existing) {
      await db.vendorProfile.upsert({
        where: { user_id: existing.id },
        update: { business_name: input.businessName, what_are_you_selling: input.selling, vendor_type: 'SERVICE' },
        create: { tenant_id: tenantId, user_id: existing.id, vendor_type: 'SERVICE', business_name: input.businessName, what_are_you_selling: input.selling },
      });
      return existing.id;
    }
    const user = await db.user.create({
      data: {
        tenant_id: tenantId,
        email: input.email,
        password_hash: passwordHash,
        first_name: input.firstName,
        last_name: input.lastName,
        phone: input.phone,
        role_id: role.id,
        account_status: 'ACTIVE',
        email_verified: true,
      },
    });
    await db.vendorProfile.create({
      data: { tenant_id: tenantId, user_id: user.id, vendor_type: 'SERVICE', business_name: input.businessName, what_are_you_selling: input.selling },
    });
    return user.id;
  });
}

async function main() {
  const tenantId = await ensureTenant();
  const passwordHash = await hashPassword(randomBytes(32).toString('hex'));
  const { countryId, stateIds, cityIds, cityStateIds } = await ensureGeography();
  const categories = await ensureCategories();
  console.log(`Tenant #${tenantId} · country #${countryId} · categories #${Object.values(categories).join(',')}`);

  let listingsCreated = 0;
  for (const provider of PROVIDERS) {
    const userId = await ensureVendor(provider, tenantId, passwordHash);
    const cityName = provider.profile.cityName ?? 'Abuja';
    const stateName = provider.profile.stateName ?? 'FCT';
    await upsertProviderProfile(userId, {
      ...provider.profile,
      countryId,
      stateId: cityStateIds[cityName] ?? Object.values(stateIds)[0] ?? null,
      cityId: cityIds[cityName] ?? null,
      countryName: 'Nigeria',
      stateName,
      cityName,
    });

    const profile = await getMyProviderProfile(userId);
    if (!profile) throw new Error(`Provider profile missing for ${provider.email}`);

    const existing = await withTenantContext(searchPlatformContext(), async (db) => db.product.findMany({ where: { vendor_id: userId, product_type: 'SERVICE' }, select: { name: true } }));
    const existingNames = new Set(existing.map((row) => row.name));
    for (const listing of provider.listings) {
      if (existingNames.has(listing.name)) continue;
      await createServiceListing(userId, {
        ...listing,
        categoryId: categories[listing.serviceCategory] ?? null,
        countryId,
        stateId: cityStateIds[listing.cityName ?? cityName] ?? Object.values(stateIds)[0] ?? null,
        cityId: cityIds[listing.cityName ?? cityName] ?? null,
        countryName: 'Nigeria',
        stateName: listing.stateName ?? stateName,
        cityName: listing.cityName ?? cityName,
      });
      listingsCreated += 1;
    }
    console.log(`✓ ${provider.businessName} (user #${userId})`);
  }

  console.log(`\nProfessional services seed complete — ${PROVIDERS.length} providers, ${listingsCreated} new listings.`);
  console.log('Provider accounts have no usable password; claim one through the password-reset flow.');
  console.log('Try: "Plumbers near me", "Cleaning service vendors in Abuja", "Affordable photographers available this weekend"');
}

main()
  .catch((error) => { console.error('[seed] failed:', error); process.exitCode = 1; })
  .finally(async () => { await prisma.$disconnect(); });
