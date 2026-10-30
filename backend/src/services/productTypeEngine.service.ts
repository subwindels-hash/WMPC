import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext } from '../config/database.js';
import { productVendorContext, resolveProductVendor } from './product.service.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, ProductType, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { scheduleVisualIndex } from './imageSearch.service.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';
import { recordListingPrice, normalizeCurrency, getPricingConfig } from './listingPricing.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 36 — Product Commerce Type Engine (Module 1)
// The vendor-facing "Select a Product Type" engine: a single
// source of truth for the 14 WMPC commerce types (cards with icon/
// description/use-cases/key-features), the type-specific creation
// workflow field schemas, backend per-type validation (spec §27),
// a unified typed-create endpoint, and SuperAdmin availability
// control (enable/disable + country/vendor-category scope — §22).
// Reuses the Session 14 polymorphic products table + extension
// tables; no parallel product system.
// ============================================================

export interface ProductTypeCard {
  type: string;
  name: string;
  icon: string;
  description: string;
  useCases: string[];
  keyFeatures: string[];
  vendorVisible: boolean;
  extensionTable: string | null;
}

export interface WorkflowField {
  key: string;
  label: string;
  kind: 'text' | 'textarea' | 'number' | 'select' | 'boolean' | 'list' | 'json';
  required: boolean;
  group: 'core' | 'type';
  options?: string[];
  placeholder?: string;
  help?: string;
}

/** The 14 native WMPC commerce types (GIFT_CARD is first-party/system only). */
export const PRODUCT_TYPE_CARDS: ProductTypeCard[] = [
  {
    type: 'PHYSICAL', name: 'Physical Product', icon: '📦', extensionTable: null, vendorVisible: true,
    description: 'Tangible goods with inventory, SKU, shipping and fulfillment.',
    useCases: ['Fashion & apparel', 'Electronics & gadgets', 'Groceries & household', 'Furniture & appliances'],
    keyFeatures: ['Inventory & stock levels', 'SKU + variants (size/color)', 'Shipping profiles & zones', 'Courier tracking & delivery', 'Returns & refunds', 'Weight/dimensions'],
  },
  {
    type: 'DIGITAL', name: 'Digital Product', icon: '💾', extensionTable: null, vendorVisible: true,
    description: 'Downloadable files — eBooks, templates, software, music, design assets.',
    useCases: ['eBooks & PDFs', 'Templates & printables', 'Software & source code', 'Music & graphics', 'Documents & ZIP archives'],
    keyFeatures: ['Secure file hosting', 'Multiple-file upload', 'Download limits & expiry', 'License keys', 'Instant delivery after payment', 'Protected download URLs'],
  },
  {
    type: 'EVENT_TICKET', name: 'Ticket & Masterclass', icon: '🎟️', extensionTable: null, vendorVisible: true,
    description: 'Event tickets, masterclasses, workshops, webinars and conferences.',
    useCases: ['Conferences & concerts', 'Masterclasses & workshops', 'Webinars & trainings', 'Hybrid events'],
    keyFeatures: ['Ticket types & pricing', 'QR/barcode tickets', 'Seat & ticket limits', 'Check-in & attendance', 'Reminder notifications', 'Waitlist'],
  },
  {
    type: 'SUBSCRIPTION', name: 'Subscription', icon: '🔁', extensionTable: null, vendorVisible: true,
    description: 'Recurring products and services with automatic renewal.',
    useCases: ['SaaS & software', 'Content subscriptions', 'Box deliveries', 'Premium services'],
    keyFeatures: ['Monthly/annual billing', 'Auto-renewal', 'Upgrade/downgrade', 'Failed-payment recovery', 'Grace periods', 'Subscription dashboard'],
  },
  {
    type: 'SERVICE', name: 'Professional Service', icon: '🛠️', extensionTable: 'service_extension', vendorVisible: true,
    description: 'One-time professional services — consulting, design, repairs, coaching.',
    useCases: ['Consulting & coaching', 'Design & creative', 'Legal & professional', 'Repairs & installation'],
    keyFeatures: ['Intake forms & questionnaires', 'Requirement file uploads', 'Milestone tracking', 'Customer messaging', 'Completion confirmation', 'Reviews'],
  },
  {
    type: 'COURSE', name: 'Course', icon: '🎓', extensionTable: 'course_extension', vendorVisible: true,
    description: 'Hosted learning courses with chapters, lessons, quizzes and certificates.',
    useCases: ['Video courses', 'Skill training', 'Exam prep', 'Certification programs'],
    keyFeatures: ['Chapters & lessons', 'Video/audio/PDF lessons', 'Quizzes & progress tracking', 'Certificates', 'Downloadable resources', 'Student dashboard'],
  },
  {
    type: 'BOOKING', name: 'Appointment Booking', icon: '📅', extensionTable: 'booking_extension', vendorVisible: true,
    description: 'Scheduled appointments — consultations, tutoring, beauty, repairs.',
    useCases: ['Consultations', 'Coaching sessions', 'Tutoring', 'Beauty appointments', 'Repairs'],
    keyFeatures: ['Working hours & time slots', 'Buffer time', 'Calendar integration', 'Reminders', 'Rescheduling & cancellation', 'No-show tracking'],
  },
  {
    type: 'BUNDLE', name: 'Product Bundle', icon: '🎁', extensionTable: null, vendorVisible: true,
    description: 'Combine multiple of your WMPC products into one discounted package.',
    useCases: ['Starter/pro/premium kits', 'Course + template combos', 'Cross-sell packages', 'Gift sets'],
    keyFeatures: ['Reference existing products', 'Bundle discount pricing', 'Tiered bundles', 'Bundle analytics', 'Upselling'],
  },
  {
    type: 'MEMBERSHIP', name: 'Membership Course', icon: '👑', extensionTable: 'membership_extension', vendorVisible: true,
    description: 'Recurring learning memberships with locked and scheduled content.',
    useCases: ['Learning memberships', 'Member-only content', 'Drip-fed courses', 'Premium communities'],
    keyFeatures: ['Membership tiers', 'Recurring billing', 'Locked lessons', 'Scheduled content release', 'Member dashboard', 'Auto access removal on cancel'],
  },
  {
    type: 'STREAM', name: 'Online Streaming', icon: '📺', extensionTable: 'stream_extension', vendorVisible: true,
    description: 'Streaming-only video/audio — movies, podcasts, recordings, premium media.',
    useCases: ['Movies & shows', 'Podcasts', 'Webinar recordings', 'Conference replays', 'Premium media'],
    keyFeatures: ['Secure streaming', 'Video/audio player', 'Replay access', 'Access expiration', 'Session controls', 'No download (streaming-only)'],
  },
  {
    type: 'INSTALLMENT', name: 'Flexible Payment (Installment)', icon: '💳', extensionTable: null, vendorVisible: true,
    description: 'High-value products paid via an initial deposit + scheduled installments.',
    useCases: ['₦1M+ products', 'Luxury items', 'High-value services', 'B2B purchases'],
    keyFeatures: ['Initial deposit', 'Installment schedule', 'Payment reminders', 'Failed-payment recovery', 'Outstanding balance', 'Early payoff'],
  },
  {
    type: 'COMMUNITY', name: 'Community', icon: '👥', extensionTable: 'community_extension', vendorVisible: true,
    description: 'Paid access to communities — discussions, posts, events and member areas.',
    useCases: ['Creator communities', 'Professional networks', 'Fan communities', 'Organizations'],
    keyFeatures: ['Membership tiers', 'Private discussions', 'Community posts & events', 'Member directory & roles', 'Recurring billing', 'Automatic access control'],
  },
  {
    type: 'ANIMAL', name: 'Animal & Livestock', icon: '🐄', extensionTable: 'animal_extension', vendorVisible: true,
    description: 'Permitted animals/livestock with health documentation and regulatory compliance.',
    useCases: ['Livestock & cattle', 'Poultry', 'Goats & sheep', 'Fish/aquaculture'],
    keyFeatures: ['Species/breed/age/sex', 'Health & veterinary docs', 'Regulatory compliance', 'Location restrictions', 'Delivery/collection options', 'Moderation review'],
  },
  {
    type: 'GIFT_CARD', name: 'WMPC Gift Card', icon: '🎫', extensionTable: null, vendorVisible: false,
    description: 'First-party WMPC store-value gift cards (system-managed, not vendor-creatable).',
    useCases: ['WMPC platform gift cards', 'Corporate gifting programs', 'Rewards & incentives'],
    keyFeatures: ['Native WMPC store value', 'Wallet settlement', 'Reload & expiry reminders', 'Merchant payment network', 'PIN + barcode/NFC references'],
  },
];

export const PRODUCT_TYPE_BY_KEY: Record<string, ProductTypeCard> = Object.fromEntries(
  PRODUCT_TYPE_CARDS.map((c) => [c.type, c]),
);

export function isValidCommerceType(type: string): type is ProductType {
  return PRODUCT_TYPE_CARDS.some((c) => c.type === type);
}

/** Platform read posture — capability config is platform-level (like catalogPlatformContext). */
export function productTypePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'productTypeEngine.public',
    requestId: undefined,
  };
}

// Stable service-category slugs shared with the frontend taxonomy. Keeping this
// allowlist server-side prevents a provider from assigning arbitrary filters.
export const SERVICE_CATEGORY_SLUGS = [
  'home-repairs', 'cleaning', 'beauty-wellness', 'professional-business',
  'design-creative', 'education-coaching', 'events-photography',
  'transport-delivery', 'other-services',
] as const;

// ---- Type-specific creation workflow field schemas (spec §1/§2) ----

export const WORKFLOW_FIELDS: Record<string, WorkflowField[]> = {
  PHYSICAL: [
    { key: 'name', label: 'Product title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Description', kind: 'textarea', required: true, group: 'core' },
    { key: 'price', label: 'Price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Product images (URLs)', kind: 'list', required: false, group: 'core' },
    { key: 'stock', label: 'Stock quantity', kind: 'number', required: true, group: 'type', help: 'Inventory on hand. Oversell is blocked at checkout.' },
    { key: 'sku', label: 'SKU / reference', kind: 'text', required: false, group: 'type' },
    { key: 'weightKg', label: 'Weight (kg)', kind: 'number', required: false, group: 'type' },
    { key: 'dimensions', label: 'Dimensions (e.g. 20x10x5 cm)', kind: 'text', required: false, group: 'type' },
    { key: 'lowStockThreshold', label: 'Low-stock threshold', kind: 'number', required: false, group: 'type' },
  ],
  DIGITAL: [
    { key: 'name', label: 'Product title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Description', kind: 'textarea', required: true, group: 'core' },
    { key: 'price', label: 'Price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Preview images (URLs)', kind: 'list', required: false, group: 'core' },
    { key: 'assets', label: 'Digital files (JSON: [{name,fileUrl,fileSizeBytes,contentType}])', kind: 'json', required: true, group: 'type', help: 'At least one valid digital asset is required (spec §27).' },
    { key: 'licenseEnabled', label: 'License keys enabled', kind: 'boolean', required: false, group: 'type' },
    { key: 'licenseInfo', label: 'License information', kind: 'textarea', required: false, group: 'type' },
    { key: 'maxDownloads', label: 'Download limit per customer', kind: 'number', required: false, group: 'type' },
    { key: 'expiryDays', label: 'Download expiry (days)', kind: 'number', required: false, group: 'type' },
  ],
  EVENT_TICKET: [
    { key: 'name', label: 'Product title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Description', kind: 'textarea', required: true, group: 'core' },
    { key: 'price', label: 'Price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Event images (URLs)', kind: 'list', required: false, group: 'core' },
    { key: 'eventId', label: 'Event ID (from your Events)', kind: 'number', required: true, group: 'type', help: 'Link this ticket product to one of your published events.' },
    { key: 'ticketTypeId', label: 'Ticket type ID (optional — defaults to the first type)', kind: 'number', required: false, group: 'type' },
  ],
  SUBSCRIPTION: [
    { key: 'name', label: 'Product title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Description', kind: 'textarea', required: true, group: 'core' },
    { key: 'price', label: 'Recurring price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Images (URLs)', kind: 'list', required: false, group: 'core' },
    { key: 'billingCycle', label: 'Billing interval', kind: 'select', options: ['WEEKLY', 'MONTHLY', 'QUARTERLY', 'ANNUAL'], required: true, group: 'type' },
    { key: 'trialDays', label: 'Trial days', kind: 'number', required: false, group: 'type' },
    { key: 'features', label: 'Plan features (one per line)', kind: 'list', required: false, group: 'type' },
  ],
  SERVICE: [
    { key: 'serviceCategory', label: 'Service category', kind: 'select', options: [...SERVICE_CATEGORY_SLUGS], required: true, group: 'core', help: 'Choose the category that best matches the service you provide.' },
    { key: 'name', label: 'Service title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Service description', kind: 'textarea', required: true, group: 'core' },
    { key: 'price', label: 'Price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Images (URLs)', kind: 'list', required: false, group: 'core' },
    { key: 'durationMinutes', label: 'Duration (minutes)', kind: 'number', required: false, group: 'type' },
    { key: 'intakeForm', label: 'Intake form (JSON questions)', kind: 'json', required: false, group: 'type' },
    { key: 'milestones', label: 'Milestones (JSON [{title,description}])', kind: 'json', required: false, group: 'type' },
  ],
  COURSE: [
    { key: 'name', label: 'Course title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Description', kind: 'textarea', required: true, group: 'core' },
    { key: 'price', label: 'Price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Cover image (URL)', kind: 'text', required: false, group: 'core' },
    { key: 'lessons', label: 'Lessons (JSON [{title,videoUrl,durationMin}])', kind: 'json', required: true, group: 'type', help: 'At least one lesson is required.' },
    { key: 'certificateEnabled', label: 'Certificate enabled', kind: 'boolean', required: false, group: 'type' },
  ],
  BOOKING: [
    { key: 'serviceCategory', label: 'Service category', kind: 'select', options: [...SERVICE_CATEGORY_SLUGS], required: true, group: 'core', help: 'Choose the category that best matches the appointment service you provide.' },
    { key: 'name', label: 'Booking title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Description', kind: 'textarea', required: true, group: 'core' },
    { key: 'price', label: 'Price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Images (URLs)', kind: 'list', required: false, group: 'core' },
    { key: 'workingDays', label: 'Working days (JSON [1,2,3,4,5] Mon=1)', kind: 'json', required: true, group: 'type' },
    { key: 'slots', label: 'Time slots (JSON ["09:00","10:00"])', kind: 'json', required: true, group: 'type' },
    { key: 'slotDurationMinutes', label: 'Slot duration (minutes)', kind: 'number', required: true, group: 'type', help: 'Minimum 5 minutes.' },
    { key: 'bufferMinutes', label: 'Buffer time (minutes)', kind: 'number', required: false, group: 'type' },
    { key: 'timezone', label: 'Timezone', kind: 'text', required: false, group: 'type' },
  ],
  BUNDLE: [
    { key: 'name', label: 'Bundle title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Description', kind: 'textarea', required: true, group: 'core' },
    { key: 'bundlePrice', label: 'Bundle price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Images (URLs)', kind: 'list', required: false, group: 'core' },
    { key: 'items', label: 'Bundle items (JSON [{productId,quantity}])', kind: 'json', required: true, group: 'type', help: 'At least 2 of your existing ACTIVE products (not bundles themselves).' },
  ],
  MEMBERSHIP: [
    { key: 'name', label: 'Membership title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Description', kind: 'textarea', required: true, group: 'core' },
    { key: 'price', label: 'Recurring price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Images (URLs)', kind: 'list', required: false, group: 'core' },
    { key: 'tierName', label: 'Tier name (e.g. Gold)', kind: 'text', required: true, group: 'type' },
    { key: 'benefits', label: 'Benefits (one per line)', kind: 'list', required: false, group: 'type' },
    { key: 'billingCycle', label: 'Billing interval', kind: 'select', options: ['MONTHLY', 'ANNUAL'], required: true, group: 'type' },
  ],
  STREAM: [
    { key: 'name', label: 'Stream title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Description', kind: 'textarea', required: true, group: 'core' },
    { key: 'price', label: 'Price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Poster image (URL)', kind: 'text', required: false, group: 'core' },
    { key: 'streamType', label: 'Stream type', kind: 'select', options: ['VOD', 'LIVE'], required: true, group: 'type' },
    { key: 'mediaUrl', label: 'Media URL (VOD — required)', kind: 'text', required: false, group: 'type' },
    { key: 'streamId', label: 'Existing LiveStream ID (LIVE)', kind: 'number', required: false, group: 'type' },
    { key: 'drmEnabled', label: 'DRM enabled', kind: 'boolean', required: false, group: 'type' },
    { key: 'replayDays', label: 'Replay access (days)', kind: 'number', required: false, group: 'type' },
  ],
  INSTALLMENT: [
    { key: 'name', label: 'Product title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Description', kind: 'textarea', required: true, group: 'core' },
    { key: 'totalPrice', label: 'Total price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Images (URLs)', kind: 'list', required: false, group: 'core' },
    { key: 'depositAmount', label: 'Initial deposit', kind: 'number', required: true, group: 'type' },
    { key: 'installments', label: 'Number of installments', kind: 'number', required: true, group: 'type' },
    { key: 'intervalDays', label: 'Interval between payments (days)', kind: 'number', required: true, group: 'type' },
  ],
  COMMUNITY: [
    { key: 'name', label: 'Community title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Description', kind: 'textarea', required: true, group: 'core' },
    { key: 'price', label: 'Membership price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Images (URLs)', kind: 'list', required: false, group: 'core' },
    { key: 'accessType', label: 'Access type', kind: 'select', options: ['PAID', 'FREE', 'INVITE'], required: true, group: 'type' },
    { key: 'billingCycle', label: 'Billing interval (for PAID)', kind: 'select', options: ['MONTHLY', 'ANNUAL'], required: false, group: 'type' },
  ],
  ANIMAL: [
    { key: 'name', label: 'Listing title', kind: 'text', required: true, group: 'core' },
    { key: 'description', label: 'Description', kind: 'textarea', required: true, group: 'core' },
    { key: 'price', label: 'Price', kind: 'number', required: true, group: 'core' },
    { key: 'currency', label: 'Currency', kind: 'select', required: false, group: 'core', options: ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED'], help: 'The currency you price in. The WMPC default-currency equivalent is calculated automatically.' },
    { key: 'images', label: 'Images (URLs)', kind: 'list', required: false, group: 'core' },
    { key: 'animalCategory', label: 'Animal category', kind: 'select', options: ['LIVESTOCK', 'POULTRY', 'BIRDS', 'FISH_AQUACULTURE', 'RABBITS', 'GOATS', 'SHEEP', 'CATTLE', 'OTHER'], required: true, group: 'type' },
    { key: 'species', label: 'Species', kind: 'text', required: true, group: 'type' },
    { key: 'breed', label: 'Breed', kind: 'text', required: false, group: 'type' },
    { key: 'sex', label: 'Sex', kind: 'select', options: ['MALE', 'FEMALE', 'UNKNOWN'], required: false, group: 'type' },
    { key: 'quantity', label: 'Quantity', kind: 'number', required: true, group: 'type' },
    { key: 'healthDocs', label: 'Health/veterinary docs (JSON)', kind: 'json', required: false, group: 'type' },
    { key: 'confirmedCompliance', label: 'Regulatory compliance confirmed', kind: 'boolean', required: true, group: 'type', help: 'Restricted/prohibited animal sales are rejected at moderation; this confirmation is mandatory.' },
  ],
};

// ============================================================
// Per-type backend validation (spec §27). Never rely on frontend
// validation alone — this is the authoritative gate.
// ============================================================

export interface TypedProductInput {
  name?: string;
  description?: string;
  price?: number;
  /** Seller's pricing currency (ISO 4217). Server-side converted to the platform default. */
  currency?: string;
  serviceCategory?: string;
  images?: string[];
  videos?: string[];
  stock?: number;
  /** Catalogue category (any tier) the listing is filed under. */
  categoryId?: number;
  // type-specific
  assets?: Array<{ name?: string; fileUrl?: string; fileSizeBytes?: number; contentType?: string }>;
  licenseEnabled?: boolean;
  licenseInfo?: string;
  maxDownloads?: number;
  expiryDays?: number;
  eventId?: number;
  ticketTypeId?: number;
  billingCycle?: string;
  trialDays?: number;
  features?: string[];
  durationMinutes?: number;
  intakeForm?: unknown;
  milestones?: unknown;
  lessons?: Array<{ title?: string; videoUrl?: string; durationMin?: number }>;
  certificateEnabled?: boolean;
  workingDays?: number[];
  slots?: string[];
  slotDurationMinutes?: number;
  bufferMinutes?: number;
  timezone?: string;
  bundlePrice?: number;
  items?: Array<{ productId?: number; quantity?: number }>;
  tierName?: string;
  benefits?: string[];
  streamType?: string;
  mediaUrl?: string;
  streamId?: number;
  drmEnabled?: boolean;
  replayDays?: number;
  totalPrice?: number;
  depositAmount?: number;
  installments?: number;
  intervalDays?: number;
  accessType?: string;
  animalCategory?: string;
  species?: string;
  breed?: string;
  sex?: string;
  quantity?: number;
  healthDocs?: unknown;
  confirmedCompliance?: boolean;
  publish?: boolean;
}

export function validateTypedProduct(type: string, input: TypedProductInput): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const err = (msg: string) => errors.push(msg);

  if (!isValidCommerceType(type)) return { ok: false, errors: ['INVALID_TYPE: unknown product type'] };

  // Core fields shared by every type.
  if (!input.name || String(input.name).trim().length < 2) err('name: a title of at least 2 characters is required');
  if (!input.description || String(input.description).trim().length < 5) err('description: required (min 5 characters)');
  const priceKey = type === 'INSTALLMENT' ? input.totalPrice : type === 'BUNDLE' ? input.bundlePrice : input.price;
  if (!Number.isFinite(priceKey) || Number(priceKey) <= 0) err('price: a positive price is required');
  if (input.currency !== undefined && !/^[A-Za-z]{3}$/.test(String(input.currency).trim())) {
    err('currency: must be a 3-letter ISO currency code (e.g. NGN, USD, GBP)');
  }

  switch (type) {
    case 'PHYSICAL': {
      if (!Number.isInteger(input.stock) || Number(input.stock) < 0) err('stock: non-negative integer stock quantity required');
      break;
    }
    case 'DIGITAL': {
      const assets = Array.isArray(input.assets) ? input.assets : [];
      if (assets.length === 0) err('assets: at least one valid digital asset is required (spec §27)');
      else if (assets.some((a) => !a?.name || !(a?.fileUrl))) err('assets: every asset needs name + fileUrl');
      if (input.maxDownloads !== undefined && (!Number.isInteger(input.maxDownloads) || input.maxDownloads < 1)) err('maxDownloads: positive integer or omit');
      if (input.expiryDays !== undefined && (!Number.isInteger(input.expiryDays) || input.expiryDays < 1)) err('expiryDays: positive integer or omit');
      break;
    }
    case 'EVENT_TICKET': {
      if (!Number.isInteger(input.eventId) || Number(input.eventId) < 1) err('eventId: link this ticket product to one of your events (required)');
      if (input.ticketTypeId !== undefined && (!Number.isInteger(input.ticketTypeId) || Number(input.ticketTypeId) < 1)) err('ticketTypeId: positive integer or omit');
      break;
    }
    case 'SUBSCRIPTION': {
      if (!['WEEKLY', 'MONTHLY', 'QUARTERLY', 'ANNUAL'].includes(String(input.billingCycle))) err('billingCycle: must be WEEKLY|MONTHLY|QUARTERLY|ANNUAL');
      if (input.trialDays !== undefined && (!Number.isInteger(input.trialDays) || Number(input.trialDays) < 0)) err('trialDays: non-negative integer or omit');
      break;
    }
    case 'SERVICE': {
      if (input.serviceCategory === undefined || input.serviceCategory === null || input.serviceCategory === '') err('serviceCategory: required — choose a service category');
      else if (!SERVICE_CATEGORY_SLUGS.includes(input.serviceCategory as typeof SERVICE_CATEGORY_SLUGS[number])) err('serviceCategory: choose a valid service category');
      if (input.durationMinutes !== undefined && (!Number.isInteger(input.durationMinutes) || Number(input.durationMinutes) < 1)) err('durationMinutes: positive integer or omit');
      break;
    }
    case 'COURSE': {
      const lessons = Array.isArray(input.lessons) ? input.lessons : [];
      if (lessons.length === 0) err('lessons: at least one lesson is required (spec §27)');
      else if (lessons.some((l) => !l?.title)) err('lessons: every lesson needs a title');
      break;
    }
    case 'BOOKING': {
      if (input.serviceCategory === undefined || input.serviceCategory === null || input.serviceCategory === '') err('serviceCategory: required — choose a service category');
      else if (!SERVICE_CATEGORY_SLUGS.includes(input.serviceCategory as typeof SERVICE_CATEGORY_SLUGS[number])) err('serviceCategory: choose a valid service category');
      const days = Array.isArray(input.workingDays) ? input.workingDays : [];
      const slots = Array.isArray(input.slots) ? input.slots : [];
      if (days.length === 0) err('workingDays: availability configuration required (spec §27)');
      if (slots.length === 0) err('slots: at least one time slot required');
      if (!Number.isInteger(input.slotDurationMinutes) || Number(input.slotDurationMinutes) < 5) err('slotDurationMinutes: minimum 5 minutes');
      break;
    }
    case 'BUNDLE': {
      const items = Array.isArray(input.items) ? input.items : [];
      if (items.length < 2) err('items: a bundle needs at least 2 products (spec §27)');
      else if (items.some((i) => !Number.isInteger(i.productId) || Number(i.productId) < 1)) err('items: every item needs a valid productId');
      break;
    }
    case 'MEMBERSHIP': {
      if (!input.tierName || String(input.tierName).trim().length < 2) err('tierName: required (e.g. Gold)');
      if (!['MONTHLY', 'ANNUAL'].includes(String(input.billingCycle))) err('billingCycle: must be MONTHLY|ANNUAL');
      break;
    }
    case 'STREAM': {
      if (!['VOD', 'LIVE'].includes(String(input.streamType))) err('streamType: must be VOD|LIVE');
      if (input.streamType === 'VOD' && !input.mediaUrl) err('mediaUrl: valid streaming media required for VOD (spec §27)');
      if (input.streamType === 'LIVE' && !Number.isInteger(input.streamId) && !input.mediaUrl) err('streamId or mediaUrl: valid streaming media required');
      break;
    }
    case 'INSTALLMENT': {
      const total = Number(input.totalPrice);
      const deposit = Number(input.depositAmount ?? 0);
      const count = Number(input.installments);
      const interval = Number(input.intervalDays);
      if (!Number.isInteger(count) || count < 1) err('installments: at least 1 installment required');
      if (!Number.isInteger(interval) || interval < 1) err('intervalDays: positive integer required');
      if (!Number.isFinite(deposit) || deposit < 0) err('depositAmount: non-negative required');
      if (Number.isFinite(total) && total > 0 && deposit >= total && count > 1) err('depositAmount: deposit must be less than the total price when installments > 1');
      if (Number.isFinite(total) && total > 0 && Number.isInteger(count)) {
        // Spec §27: initial payment + remaining schedule must reconcile.
        const perInstallment = Math.round(((total - Math.min(deposit, total)) / count) * 100) / 100;
        const reconciled = Math.round((Math.min(deposit, total) + perInstallment * count) * 100) / 100;
        if (Math.abs(reconciled - total) > 0.01) err('schedule: initial payment + installments must reconcile to the total price (spec §27)');
      }
      break;
    }
    case 'COMMUNITY': {
      if (!['PAID', 'FREE', 'INVITE'].includes(String(input.accessType))) err('accessType: must be PAID|FREE|INVITE');
      break;
    }
    case 'ANIMAL': {
      if (!input.species || String(input.species).trim().length < 2) err('species: required');
      if (!Number.isInteger(input.quantity) || Number(input.quantity) < 1) err('quantity: at least 1 required');
      if (input.confirmedCompliance !== true) err('confirmedCompliance: regulatory compliance confirmation is mandatory for animal listings');
      break;
    }
    default:
      break;
  }
  return { ok: errors.length === 0, errors };
}

// ============================================================
// Discovery + schema (spec §1/§26)
// ============================================================

export interface AvailabilityScope {
  enabledCountries?: number[] | 'ALL';
  disabledCountries?: number[];
  enabledVendorCategories?: number[];
  note?: string;
}

export function availabilityAllowsType(scope: unknown, opts?: { countryId?: number | null; vendorCategoryId?: number | null }): boolean {
  if (!scope || typeof scope !== 'object') return true;
  const s = scope as AvailabilityScope;
  if (!opts) return true;
  if (Array.isArray(s.enabledCountries) && opts.countryId != null && !s.enabledCountries.includes(opts.countryId)) return false;
  if (Array.isArray(s.disabledCountries) && opts.countryId != null && s.disabledCountries.includes(opts.countryId)) return false;
  if (Array.isArray(s.enabledVendorCategories) && s.enabledVendorCategories.length > 0 && opts.vendorCategoryId != null && !s.enabledVendorCategories.includes(opts.vendorCategoryId)) return false;
  return true;
}

export interface ListProductTypesOptions {
  includeInactive?: boolean;
  vendorVisibleOnly?: boolean;
  countryId?: number | null;
  vendorCategoryId?: number | null;
}

export async function listProductTypes(opts: ListProductTypesOptions = {}) {
  // Platform-scoped read (like getProduct's catalogPlatformContext): capability
  // configuration is platform-level and must be visible regardless of the
  // caller's tenant GUC (FORCE RLS hides tenant rows from plain clients).
  return withTenantContext(productTypePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const capabilities = await prisma.productTypeCapability.findMany({});
    const byType = new Map(capabilities.map((c) => [c.product_type, c]));
    const cards = PRODUCT_TYPE_CARDS.filter((c) => (opts.vendorVisibleOnly === false ? true : c.vendorVisible));
    return cards
      .map((c) => {
        const cap = byType.get(c.type);
        const isActive = cap ? cap.is_active : true;
        const allowed = availabilityAllowsType(cap?.availability_scope, { countryId: opts.countryId, vendorCategoryId: opts.vendorCategoryId });
        return {
          ...c,
          isActive: isActive && allowed,
          affiliateEligible: cap?.affiliate_eligible ?? true,
          sharedCapabilities: cap?.shared_capabilities ?? [],
          specializedFeatures: cap?.specialized_features ?? [],
          aiFeatures: cap?.ai_features ?? [],
        };
      })
      .filter((c) => (opts.includeInactive ? true : c.isActive));
  });
}

export async function getProductTypeSchema(type: string) {
  if (!isValidCommerceType(type)) throw createError(404, 'UNKNOWN_PRODUCT_TYPE', `Unknown product type “${type}”`);
  const card = PRODUCT_TYPE_BY_KEY[type];
  return withTenantContext(productTypePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const cap = await prisma.productTypeCapability.findUnique({ where: { product_type: type } });
    return {
      ...card,
      fields: WORKFLOW_FIELDS[type] ?? [],
      isActive: cap?.is_active ?? true,
      affiliateEligible: cap?.affiliate_eligible ?? true,
      sharedCapabilities: cap?.shared_capabilities ?? [],
      specializedFeatures: cap?.specialized_features ?? [],
      aiFeatures: cap?.ai_features ?? [],
    };
  });
}

// ============================================================
// SuperAdmin availability control (spec §22) — enable/disable,
// never delete data.
// ============================================================

export async function setProductTypeAvailability(
  adminId: number,
  type: string,
  patch: { isActive?: boolean; availabilityScope?: AvailabilityScope }
) {
  if (!isValidCommerceType(type)) throw createError(404, 'UNKNOWN_PRODUCT_TYPE', `Unknown product type “${type}”`);
  return withTenantContext(getServiceContext('productTypeEngine.service'), async (dbtx) => {
    const prisma = dbtx;
    const card = PRODUCT_TYPE_BY_KEY[type];
    const existing = await prisma.productTypeCapability.findUnique({ where: { product_type: type } });
    const row = existing
      ? await prisma.productTypeCapability.update({
          where: { product_type: type },
          data: {
            ...(patch.isActive !== undefined ? { is_active: patch.isActive } : {}),
            ...(patch.availabilityScope !== undefined ? { availability_scope: patch.availabilityScope as Prisma.InputJsonValue } : {}),
          },
        })
      : await prisma.productTypeCapability.create({
          data: withTenantId({
            product_type: type,
            display_name: card.name,
            description: card.description,
            is_active: patch.isActive ?? true,
            availability_scope: (patch.availabilityScope ?? {}) as Prisma.InputJsonValue,
          }),
        });
    await prisma.auditLog.create({
      data: withTenantId({
        user_id: adminId,
        action_type: 'product_type_availability_changed',
        entity_type: 'product_type_capability',
        entity_id: row.id,
        metadata: { product_type: type, patch } as never,
      }),
    });
    return row;
  });
}

// ============================================================
// Unified typed-create (spec §1/§27/§28) — validates, then writes
// the base product + the type-specific configuration atomically.
// ============================================================

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface CreateTypedProductResult {
  product: { id: number; name: string; product_type: string; status: string; price: unknown };
  config: Record<string, unknown>;
}

export async function createTypedProduct(
  vendorId: number,
  type: string,
  input: TypedProductInput
): Promise<CreateTypedProductResult> {
  // Resolve the tenant from the persisted vendor identity; never trust an
  // optional X-Tenant-ID header or an ambient service/admin context.
  const vendor = await resolveProductVendor(vendorId);
  const vendorContext = productVendorContext(vendor.tenant_id, vendorId);
  return withTenantContext(vendorContext, async (dbtx) => {
    const prisma = dbtx;

    if (!isValidCommerceType(type)) throw createError(404, 'UNKNOWN_PRODUCT_TYPE', `Unknown product type “${type}”`);
    const card = PRODUCT_TYPE_BY_KEY[type];
    if (!card.vendorVisible) throw createError(403, 'SYSTEM_PRODUCT_TYPE', 'This product type is system-managed and cannot be created by vendors');

    const cap = await withFreshTenantContext(productTypePlatformContext(), async (platformTx) =>
      platformTx.productTypeCapability.findUnique({ where: { product_type: type } }),
    );
    if (cap && !cap.is_active) throw createError(403, 'TYPE_DISABLED', `The “${card.name}” product type is currently disabled by the Super Admin`);

    const validation = validateTypedProduct(type, input);
    if (!validation.ok) throw createError(400, 'TYPE_VALIDATION_FAILED', validation.errors.join('; '));

    const base = slugify(String(input.name)) || 'product';
    const slug = `${base}-${Date.now().toString(36)}`;

    // The listing is filed under the shared catalogue category (any tier).
    // Catalogue rows are platform-global reference data, so the check runs in
    // the platform context — a vendor's tenant GUC must not hide it. An
    // unknown/retired id is a client bug or a stale form, not a hard error:
    // the listing is created unfiled rather than lost.
    let categoryId: number | null = null;
    if (typeof input.categoryId === 'number' && Number.isSafeInteger(input.categoryId) && input.categoryId > 0) {
      const category = await withFreshTenantContext(productTypePlatformContext(), (platformTx) =>
        platformTx.productCategory.findUnique({ where: { id: input.categoryId }, select: { id: true, is_active: true } }),
      );
      if (category?.is_active) categoryId = category.id;
    }

    const product = await prisma.product.create({
      data: withTenantId({
        vendor_id: vendorId,
        name: input.name!,
        slug,
        description: input.description ?? null,
        ...(categoryId != null ? { category_id: categoryId } : {}),
        price: type === 'INSTALLMENT' ? Number(input.totalPrice) : type === 'BUNDLE' ? Number(input.bundlePrice) : Number(input.price),
        // Seller's own currency (validated); converted to the platform
        // default below. Never force pricing in the default currency.
        currency: input.currency ? normalizeCurrency(input.currency) : (await getPricingConfig()).defaultCurrency,
        product_type: type as ProductType,
        ...(type === 'SERVICE' || type === 'BOOKING'
          ? { tags: [`service-category:${input.serviceCategory}`] }
          : {}),
        // Animal listings must stay unpublished until the marketplace policy
        // and seller-eligibility gates have run in createAnimalListing below.
        status: type === 'ANIMAL' ? 'DRAFT' : input.publish ? 'ACTIVE' : 'DRAFT',
        stock: type === 'PHYSICAL' || type === 'ANIMAL' ? Number(input.stock ?? (type === 'ANIMAL' ? input.quantity ?? 0 : 0)) : 0,
        images: input.images?.length || input.videos?.length
          ? ({ images: input.images ?? [], videos: input.videos ?? [] } as Prisma.InputJsonValue)
          : Prisma.JsonNull,
      }),
    });
    await appendRealtimeEvent(prisma, {
      eventType: 'product.created', entityType: 'product', entityId: product.id,
      userIds: [vendorId], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'], publicAudience: product.status === 'ACTIVE',
      payload: { version: product.updated_at.toISOString() },
    });
    // Multi-currency: record the platform-default equivalent with full rate
    // provenance in the SAME transaction (unavailable rates are recorded as
    // UNAVAILABLE — never fabricated).
    await recordListingPrice(prisma, {
      entityType: 'PRODUCT',
      entityId: product.id,
      amount: product.price,
      currency: product.currency,
      actorId: vendorId,
      reason: `product-type:${type}`,
    });
    let responseProduct = product;

    const config: Record<string, unknown> = {};

    // Module 3 (§18) — typed products with a cover image join the
    // visual-search index post-commit (best-effort, never inside the tx).
    scheduleVisualIndex(product.id, input.images ?? undefined);

    switch (type) {
      case 'DIGITAL': {
        const assets = input.assets!;
        const primary = assets[0]!;
        const dp = await prisma.digitalProduct.create({
          data: withTenantId({
            product_id: product.id,
            file_url: primary.fileUrl!,
            file_size_bytes: primary.fileSizeBytes ?? null,
            content_type: primary.contentType ?? null,
            license_enabled: input.licenseEnabled ?? false,
            expiry_days: input.expiryDays ?? null,
            max_downloads: input.maxDownloads ?? null,
          }),
        });
        // Extra files land in the platform digital-asset store (public access level).
        const extras = assets.slice(1).map((a) =>
          withTenantId({ name: a.name!, type: a.contentType?.split('/')[0] ?? 'doc', url: a.fileUrl!, access_level: 'public' })
        );
        if (extras.length) await prisma.digitalAsset.createMany({ data: extras as never });
        config.digitalProductId = dp.id;
        config.assetCount = assets.length;
        break;
      }
      case 'EVENT_TICKET': {
        const event = await prisma.event.findUnique({
          where: { id: Number(input.eventId) },
          include: { tickets: { where: { listing_status: 'ACTIVE' } } },
        });
        if (!event || event.vendor_id !== vendorId) throw createError(403, 'EVENT_FORBIDDEN', 'You can only link your own events');
        const ticketTypeId = Number(input.ticketTypeId) || event.tickets[0]?.id;
        if (!ticketTypeId || !event.tickets.some((t) => t.id === ticketTypeId)) throw createError(400, 'INVALID_TICKET_TYPE', 'Ticket type does not belong to the selected event');
        await prisma.product.update({ where: { id: product.id }, data: { event_id: event.id, ticket_type_id: ticketTypeId } });
        config.eventId = event.id;
        config.ticketTypeId = ticketTypeId;
        break;
      }
      case 'SUBSCRIPTION': {
        const plan = await prisma.subscriptionPlan.create({
          data: withTenantId({
            name: input.name!,
            slug,
            price: Number(input.price),
            billing_cycle: input.billingCycle as never,
            trial_days: input.trialDays ?? 0,
            features: (input.features ?? []) as Prisma.InputJsonValue,
          }),
        });
        await prisma.product.update({ where: { id: product.id }, data: { subscription_plan_id: plan.id } });
        config.planId = plan.id;
        break;
      }
      case 'SERVICE': {
        const row = await prisma.serviceProduct.create({
          data: withTenantId({
            product_id: product.id,
            intake_form: (input.intakeForm ?? {}) as Prisma.InputJsonValue,
            milestones: (input.milestones ?? []) as Prisma.InputJsonValue,
          }),
        });
        config.serviceProductId = row.id;
        break;
      }
      case 'COURSE': {
        const row = await prisma.courseProduct.create({
          data: withTenantId({
            product_id: product.id,
            lessons: (input.lessons ?? []) as Prisma.InputJsonValue,
            certificate_template: input.certificateEnabled ? 'default' : null,
          }),
        });
        config.courseProductId = row.id;
        break;
      }
      case 'BOOKING': {
        const row = await prisma.bookingProduct.create({
          data: withTenantId({
            product_id: product.id,
            availability: ({ days: input.workingDays, slots: input.slots, buffer_min: input.bufferMinutes ?? 15 }) as Prisma.InputJsonValue,
            timezone: input.timezone ?? 'Africa/Lagos',
            max_per_slot: 1,
          }),
        });
        config.bookingProductId = row.id;
        break;
      }
      case 'BUNDLE': {
        const items = input.items!;
        const seen = new Set<number>();
        for (const it of items) {
          if (seen.has(Number(it.productId))) throw createError(400, 'DUPLICATE_BUNDLE_ITEM', 'Duplicate product in bundle');
          seen.add(Number(it.productId));
          const p = await prisma.product.findUnique({ where: { id: Number(it.productId) } });
          if (!p || p.vendor_id !== vendorId) throw createError(403, 'BUNDLE_ITEM_FORBIDDEN', 'You can only bundle your own products');
          if (p.product_type === 'BUNDLE') throw createError(400, 'BUNDLE_CYCLE', 'Bundles cannot contain other bundles');
          if (p.status !== 'ACTIVE') throw createError(400, 'BUNDLE_ITEM_UNAVAILABLE', `“${p.name}” is not ACTIVE`);
        }
        const bundle = await prisma.productBundle.create({
          data: withTenantId({
            vendor_id: vendorId,
            product_id: product.id,
            name: input.name!,
            slug,
            description: input.description ?? null,
            bundle_price: Number(input.bundlePrice),
            items: {
              create: items.map((it) => withTenantId({ product_id: Number(it.productId), quantity: Math.max(1, Number(it.quantity ?? 1)) }) as never),
            },
          }),
          include: { items: true },
        });
        config.bundleId = bundle.id;
        config.itemCount = bundle.items.length;
        break;
      }
      case 'MEMBERSHIP': {
        let planId: number | undefined;
        if (input.billingCycle) {
          const plan = await prisma.subscriptionPlan.create({
            data: withTenantId({
              name: `${input.name} — ${input.tierName}`,
              slug,
              price: Number(input.price),
              billing_cycle: input.billingCycle as never,
              features: ((input.benefits ?? []) as Prisma.InputJsonValue),
            }),
          });
          planId = plan.id;
        }
        const row = await prisma.membershipProduct.create({
          data: withTenantId({
            product_id: product.id,
            tier_name: input.tierName!,
            benefits: (input.benefits ?? []) as Prisma.InputJsonValue,
            billing_plan_id: planId ?? null,
          }),
        });
        config.membershipProductId = row.id;
        config.planId = planId ?? null;
        break;
      }
      case 'STREAM': {
        const row = await prisma.streamProduct.create({
          data: withTenantId({
            product_id: product.id,
            stream_id: Number.isInteger(input.streamId) ? Number(input.streamId) : null,
            drm_enabled: input.drmEnabled ?? false,
            replay_url: input.streamType === 'VOD' ? input.mediaUrl ?? null : null,
          }),
        });
        config.streamProductId = row.id;
        break;
      }
      case 'INSTALLMENT': {
        const row = await prisma.installmentConfig.create({
          data: withTenantId({
            product_id: product.id,
            deposit_amount: Number(input.depositAmount ?? 0),
            installment_count: Number(input.installments),
            interval_days: Number(input.intervalDays),
          }),
        });
        config.installmentConfigId = row.id;
        break;
      }
      case 'COMMUNITY': {
        const row = await prisma.communityProduct.create({
          data: withTenantId({
            product_id: product.id,
            description: input.description ?? null,
            access_type: input.accessType ?? 'PAID',
          }),
        });
        config.communityProductId = row.id;
        break;
      }
      case 'ANIMAL': {
        // Keep the existing animal-marketplace policy, seller eligibility,
        // moderation and status-history logic authoritative for typed creates.
        // Creating animalProduct directly here bypassed those controls.
        const healthInfo = input.healthDocs && typeof input.healthDocs === 'object' && !Array.isArray(input.healthDocs)
          ? input.healthDocs as Record<string, unknown>
          : undefined;
        const { createAnimalListing } = await import('./animalMarketplace.service.js');
        const result = await createAnimalListing({
          vendorId,
          productId: product.id,
          animalCategory: input.animalCategory!,
          species: input.species,
          breed: input.breed,
          sex: input.sex,
          quantity: Number(input.quantity ?? 1),
          healthInfo,
          askingPrice: Number(product.price),
          publish: input.publish,
          metadata: { complianceConfirmedByVendor: input.confirmedCompliance === true },
        });
        responseProduct = result.product;
        config.animalProductId = result.animal.id;
        config.animalDecision = result.decision;
        break;
      }
      default:
        break;
    }

    return { product: { id: responseProduct.id, name: responseProduct.name, product_type: responseProduct.product_type, status: responseProduct.status, price: responseProduct.price }, config };
  });
}

/** Full typed view of one product (base + config) for vendor edit/customer display. */
export async function getTypedProduct(productId: number) {
  // Platform read posture (mirrors product.service.getProduct): the product id
  // is the credential; tenant GUC would hide cross-tenant rows from plain reads.
  return withTenantContext(productTypePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        digital_product: true,
        service_extension: true,
        course_extension: true,
        booking_extension: true,
        membership_extension: true,
        stream_extension: true,
        community_extension: true,
        animal_extension: true,
        installment_config: true,
      },
    });
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    return product;
  });
}
