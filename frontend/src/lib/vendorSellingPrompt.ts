export type VendorType = 'GENERAL' | 'FOOD' | 'DIGITAL' | 'SERVICE';

/**
 * The sign-up question always asks what the vendor sells or what they render.
 * Service providers (repairers, designers, legal and other professionals) are asked about services.
 */
export function vendorSellingPrompt(vendorType: VendorType) {
  if (vendorType === 'SERVICE') {
    return {
      label: 'What services do you render?',
      placeholder: 'e.g. AC repair, phone repair, web design',
    };
  }
  return {
    label: 'What are you selling?',
    placeholder: 'e.g. Ankara dresses, phone accessories',
  };
}

/**
 * The platform's service catalogue — mirrors SERVICE_CATEGORIES in
 * backend/src/services/discoveryIntent.ts (the source of truth used by search,
 * discovery and professional-service listings). The vendor "Create an account"
 * page offers these as pickable answers to "What services do you render?" so a
 * new vendor's answer matches what the marketplace actually merchandises.
 * Keep in sync when the backend catalogue changes.
 */
export const SERVICE_CATALOG: ReadonlyArray<{ slug: string; name: string }> = [
  { slug: 'repairs', name: 'Repairs & maintenance' },
  { slug: 'home-services', name: 'Home & property' },
  { slug: 'tech-digital', name: 'Tech & digital' },
  { slug: 'business-legal', name: 'Business & legal' },
  { slug: 'beauty-wellness', name: 'Beauty & wellness' },
  { slug: 'events-catering', name: 'Events & catering' },
  { slug: 'education', name: 'Education & tutoring' },
  { slug: 'health-care', name: 'Health & care' },
  { slug: 'logistics', name: 'Logistics & delivery' },
  { slug: 'construction', name: 'Construction & trades' },
  { slug: 'other-services', name: 'Other services' },
];

/**
 * Composes the single `whatAreYouSelling` answer sent to /auth/register from
 * the picked service categories plus the optional free-text detail.
 * e.g. (['Repairs & maintenance', 'Tech & digital'], 'AC and laptop repair')
 *   → 'Repairs & maintenance, Tech & digital — AC and laptop repair'
 */
export function composeSellingAnswer(categories: string[], details: string): string {
  const picked = categories.map((c) => c.trim()).filter(Boolean);
  const detail = details.trim();
  if (picked.length > 0 && detail) return `${picked.join(', ')} — ${detail}`;
  if (picked.length > 0) return picked.join(', ');
  return detail;
}

/** Returns true when the answer has real content, not only spaces. */
export function hasSellingAnswer(value: string) {
  return value.trim().length > 0;
}
