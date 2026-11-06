export const SERVICE_CATEGORIES = [
  { slug: 'repairs', label: 'Repairs & Maintenance', icon: '🛠️', description: 'Technical, appliance, equipment and installation work' },
  { slug: 'home-services', label: 'Home & Property', icon: '🏠', description: 'Plumbing, electrical, cleaning, painting and property care' },
  { slug: 'tech-digital', label: 'Tech & Digital', icon: '💻', description: 'Software, web, IT support, design and digital services' },
  { slug: 'business-legal', label: 'Professional & Business', icon: '💼', description: 'Consulting, legal, finance and business support' },
  { slug: 'beauty-wellness', label: 'Beauty & Wellness', icon: '💆', description: 'Hair, makeup, grooming, fitness and wellness' },
  { slug: 'events-catering', label: 'Events & Catering', icon: '📷', description: 'Event planning, catering, photography and entertainment' },
  { slug: 'education', label: 'Education & Coaching', icon: '📚', description: 'Tutoring, training, lessons and coaching' },
  { slug: 'health-care', label: 'Health & Care', icon: '🩺', description: 'Care, therapy, wellbeing and personal support' },
  { slug: 'logistics', label: 'Transport & Delivery', icon: '🚚', description: 'Moving, local transport, logistics and delivery' },
  { slug: 'construction', label: 'Construction & Trades', icon: '🏗️', description: 'Building, architecture, surveying and skilled trades' },
  { slug: 'private-security-hire', label: 'Private Security Hire', icon: '🛡️', description: 'Verified, licensed security personnel by quotation' },
  { slug: 'other-services', label: 'Other Services', icon: '✨', description: 'Personal, specialised and other professional services' },
] as const;

export type ServiceCategorySlug = (typeof SERVICE_CATEGORIES)[number]['slug'];

/** Read legacy web tags without rewriting listings or their database IDs. */
const LEGACY_CATEGORY_ALIASES: Record<string, ServiceCategorySlug> = {
  'home-repairs': 'repairs',
  cleaning: 'home-services',
  'professional-business': 'business-legal',
  'design-creative': 'tech-digital',
  'education-coaching': 'education',
  'events-photography': 'events-catering',
  'transport-delivery': 'logistics',
};

export function serviceCategoryTag(slug: string): string {
  return `service-category:${slug}`;
}

export function serviceCategoryForTags(tags: string[] | null | undefined) {
  const values = (tags ?? []).flatMap((tag) => {
    const raw = tag.startsWith('service-category:') ? tag.slice('service-category:'.length) : tag;
    return [raw, LEGACY_CATEGORY_ALIASES[raw]].filter(Boolean);
  });
  return SERVICE_CATEGORIES.find((category) => values.includes(category.slug))
    ?? SERVICE_CATEGORIES[SERVICE_CATEGORIES.length - 1];
}
