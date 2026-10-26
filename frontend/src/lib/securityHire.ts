/**
 * Private Security Hire — shared taxonomy (keep in sync with
 * backend/src/services/privateSecurity.service.ts).
 *
 * These are category definitions only. Providers, listings, prices and
 * country availability always come from the API — nothing here is a
 * demo provider list.
 */
export const PRIVATE_SECURITY_CATEGORY_SLUG = 'private-security-hire';

export const SECURITY_SERVICE_TYPES = [
  { slug: 'personal-protection', name: 'Personal protection', description: 'Licensed bodyguards and close-protection professionals.', icon: '🧍' },
  { slug: 'event-security', name: 'Event security', description: 'Security personnel for weddings, parties, conferences, concerts and other events.', icon: '🎤' },
  { slug: 'residential-security', name: 'Residential security', description: 'Guards for homes, estates and residential properties.', icon: '🏠' },
  { slug: 'commercial-security', name: 'Commercial security', description: 'Security personnel for offices, shops, warehouses and business premises.', icon: '🏢' },
  { slug: 'executive-protection', name: 'Corporate executive protection', description: 'Qualified protection services for executives and business visitors.', icon: '💼' },
  { slug: 'construction-site-security', name: 'Construction site security', description: 'Security for construction sites, equipment and materials.', icon: '🏗️' },
  { slug: 'retail-facility-security', name: 'Retail and facility security', description: 'Security personnel for shops, facilities and commercial premises.', icon: '🛍️' },
  { slug: 'security-patrol', name: 'Security patrol services', description: 'Authorized patrol services for eligible properties and locations.', icon: '🚓' },
  { slug: 'temporary-staffing', name: 'Temporary security staffing', description: 'Short-term security personnel for specific assignments.', icon: '🗓️' },
  { slug: 'security-consultancy', name: 'Licensed security consultancy', description: 'Lawful security assessments and risk-management services.', icon: '📋' },
] as const;

export type SecurityServiceTypeSlug = (typeof SECURITY_SERVICE_TYPES)[number]['slug'];

export function securityServiceTypeName(slug: string | null | undefined): string {
  return SECURITY_SERVICE_TYPES.find((t) => t.slug === slug)?.name ?? 'Security service';
}

export const SECURITY_DOCUMENT_TYPES = [
  { value: 'BUSINESS_REGISTRATION', label: 'Business registration' },
  { value: 'OPERATING_LICENCE', label: 'Private security operating licence' },
  { value: 'OWNER_ID', label: 'Business owner ID' },
  { value: 'PERSONNEL_ID', label: 'Assigned personnel ID' },
  { value: 'GUARD_LICENCE', label: 'Guard licence' },
  { value: 'TRAINING_CERTIFICATE', label: 'Training certificate' },
  { value: 'INSURANCE', label: 'Insurance certificate' },
  { value: 'FIREARMS_AUTHORISATION', label: 'Firearms authorisation (where lawful)' },
  { value: 'OTHER', label: 'Other supporting document' },
] as const;

export const SECURITY_ARRANGEMENTS = [
  { value: 'ONE_TIME', label: 'One-time' },
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'RECURRING', label: 'Recurring arrangement' },
] as const;

export interface SecurityCatalogCountry {
  countryCode: string;
  regulatorName: string | null;
  regulatoryNote: string | null;
  enabledServiceTypes: string[];
  armedServicesEnabled: boolean;
  cancellationFreeHours: number;
  verificationLimitations: string | null;
}

export interface SecurityProviderSummary {
  vendorId: number;
  legalName: string | null;
  businessName: string | null;
  headline: string | null;
  logoUrl: string | null;
  providerKind: string;
  countryCode: string | null;
  securityVerified: boolean;
  approvedServiceTypes: string[];
  coverageStates: string[];
  coverageCities: string[];
  licence: { number: string | null; issuer: string | null; expiresAt: string | null };
  insurance: { provider: string | null; expiresAt: string | null };
  armedAuthorised: boolean;
  verificationMethod: string;
  verificationLimitations: string | null;
  rating: number;
  ratingCount: number;
  completedJobs: number;
}
