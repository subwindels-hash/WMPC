import { z } from 'zod';

export const CONDITIONS = ['BRAND_NEW', 'FOREIGN_USED', 'NIGERIAN_USED', 'USED'] as const;
export const BODY_TYPES = ['SEDAN', 'SUV', 'COUPE', 'HATCHBACK', 'PICKUP', 'WAGON', 'VAN', 'CONVERTIBLE', 'TRUCK', 'BUS', 'MOTORCYCLE'] as const;
export const TRANSMISSIONS = ['AUTOMATIC', 'MANUAL'] as const;
export const FUEL_TYPES = ['PETROL', 'DIESEL', 'ELECTRIC', 'HYBRID'] as const;
export const DRIVETRAINS = ['FWD', 'RWD', 'AWD', '4WD'] as const;
export const CURRENCIES = ['NGN', 'USD', 'GBP', 'EUR'] as const;
export const DOC_TYPES = ['IDENTITY', 'BUSINESS_REGISTRATION', 'OWNERSHIP', 'CUSTOMS', 'REGISTRATION', 'INSPECTION_REPORT', 'SERVICE_HISTORY'] as const;

const text = (max: number, min = 1) => z.string().trim().min(min).max(max);
const optional = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
const country = z.string().trim().length(2).transform((v) => v.toUpperCase());

export const sellerSchema = z.object({
  seller_type: z.enum(['INDIVIDUAL', 'DEALERSHIP']),
  display_name: text(100, 2),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number'),
  country,
  state: optional(80),
  city: text(80),
  address: optional(200),
  registration_number: optional(60),
  about: optional(1000),
}).strict().refine((v) => v.seller_type !== 'DEALERSHIP' || !!v.registration_number, {
  message: 'Dealerships must provide a business registration number', path: ['registration_number'],
});
export type SellerInput = z.output<typeof sellerSchema>;

// Only our own uploads or bundled demo art may be shown as vehicle photos.
const imageUrl = z.string().max(300).regex(/^\/(uploads|demo-cars)\/[\w.-]+$/, 'Upload photos through WMPC');

export const vehicleSchema = z.object({
  make: text(40),
  model: text(60),
  trim: optional(60),
  year: z.number().int().min(1990).max(new Date().getFullYear() + 1),
  price: z.number().positive().max(9_000_000_000).multipleOf(0.01),
  currency: z.enum(CURRENCIES).default('NGN'),
  condition: z.enum(CONDITIONS),
  body_type: z.enum(BODY_TYPES),
  /** Vehicle subcategory; derived from the other attributes when left out. */
  category_id: z.number().int().positive().nullish(),
  transmission: z.enum(TRANSMISSIONS),
  fuel_type: z.enum(FUEL_TYPES),
  mileage_km: z.number().int().min(0).max(5_000_000),
  color: text(40),
  interior_color: optional(40),
  engine_size: optional(30),
  doors: z.number().int().min(0).max(8).nullish(),
  seats: z.number().int().min(1).max(80).nullish(),
  drivetrain: z.enum(DRIVETRAINS).nullish(),
  vin: z.string().trim().max(32).regex(/^[A-Za-z0-9-]*$/).optional().transform((v) => v?.toUpperCase() || null),
  customs_status: z.enum(['CLEARED', 'NOT_CLEARED', 'NOT_APPLICABLE']).nullish(),
  registration_status: z.enum(['REGISTERED', 'UNREGISTERED']).nullish(),
  accident_history: optional(1000),
  service_history: optional(1000),
  warranty: optional(500),
  financing_info: optional(500),
  delivery_options: optional(500),
  international_shipping: z.boolean().default(false),
  import_notes: optional(1000),
  description: text(5000, 20),
  images: z.array(z.object({ url: imageUrl, kind: z.enum(['EXTERIOR', 'INTERIOR', 'SPIN']) })).min(1).max(36),
  country,
  state: optional(80),
  city: text(80),
}).strict();
export type VehicleInput = z.output<typeof vehicleSchema>;

const int = z.coerce.number().int().min(0).optional();
const flag = z.enum(['1', 'true']).optional().transform(Boolean);
export const searchSchema = z.object({
  q: z.string().trim().max(100).optional(),
  make: z.string().max(40).optional(),
  model: z.string().max(60).optional(),
  condition: z.enum(CONDITIONS).optional(),
  bodyType: z.string().max(120).optional(),
  category: z.string().max(120).regex(/^[a-z0-9-]+$/).optional(),
  transmission: z.enum(TRANSMISSIONS).optional(),
  fuelType: z.string().max(40).optional(),
  drivetrain: z.enum(DRIVETRAINS).optional(),
  customsStatus: z.enum(['CLEARED', 'NOT_CLEARED', 'NOT_APPLICABLE']).optional(),
  registrationStatus: z.enum(['REGISTERED', 'UNREGISTERED']).optional(),
  availability: z.enum(['AVAILABLE', 'RESERVED', 'SOLD']).optional(),
  country: country.optional(),
  state: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  currency: z.enum(CURRENCIES).optional(),
  sellerType: z.enum(['INDIVIDUAL', 'DEALERSHIP']).optional(),
  sellerId: z.coerce.number().int().positive().optional(),
  verifiedOnly: flag,
  featured: flag,
  minYear: int, maxYear: int, minPrice: int, maxPrice: int, minMileage: int, maxMileage: int,
  ids: z.string().max(200).regex(/^\d+(,\d+)*$/).optional().transform((v) => v?.split(',').map(Number)),
  sort: z.enum(['best', 'featured', 'newest', 'price_asc', 'price_desc', 'mileage']).default('best'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
});
export type SearchInput = z.output<typeof searchSchema>;

export const configSchema = z.object({
  marketplace_enabled: z.boolean(),
  inspections_enabled: z.boolean(),
  financing_enabled: z.boolean(),
  auctions_enabled: z.boolean(),
  commission_bps: z.number().int().min(0).max(3000),
  listing_fee: z.number().min(0).max(10_000_000).multipleOf(0.01),
  deposit_bps: z.number().int().min(100).max(10_000),
  reservation_hours: z.number().int().min(1).max(720),
}).partial().strict();
export type ConfigInput = z.output<typeof configSchema>;
