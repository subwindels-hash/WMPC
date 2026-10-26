export const SERVICE_CATEGORIES = [
  { slug: 'home-repairs', label: 'Home & Repairs', icon: '🛠️', description: 'Plumbing, electrical, appliance and installation work' },
  { slug: 'cleaning', label: 'Cleaning', icon: '🧹', description: 'Home, office, laundry and specialist cleaning' },
  { slug: 'beauty-wellness', label: 'Beauty & Wellness', icon: '💆', description: 'Hair, makeup, grooming, fitness and wellness' },
  { slug: 'professional-business', label: 'Professional & Business', icon: '💼', description: 'Consulting, legal, finance and business support' },
  { slug: 'design-creative', label: 'Design & Creative', icon: '🎨', description: 'Graphic design, writing, video and creative work' },
  { slug: 'education-coaching', label: 'Education & Coaching', icon: '📚', description: 'Tutoring, training, lessons and coaching' },
  { slug: 'events-photography', label: 'Events & Photography', icon: '📷', description: 'Event planning, catering, photography and entertainment' },
  { slug: 'transport-delivery', label: 'Transport & Delivery', icon: '🚚', description: 'Moving, local transport, logistics and delivery' },
  { slug: 'other-services', label: 'Other Services', icon: '✨', description: 'Other professional services offered by providers' },
] as const;

export type ServiceCategorySlug = (typeof SERVICE_CATEGORIES)[number]['slug'];

export function serviceCategoryTag(slug: string): string {
  return `service-category:${slug}`;
}

export function serviceCategoryForTags(tags: string[] | null | undefined) {
  const tag = tags?.find((value) => value.startsWith('service-category:'));
  const byPrefixedTag = SERVICE_CATEGORIES.find((category) => serviceCategoryTag(category.slug) === tag);
  if (byPrefixedTag) return byPrefixedTag;
  // Backend service listings carry the raw category slug as a tag
  // (professionalService.service appendCategoryTag; mobile accepts both).
  const byRawSlug = SERVICE_CATEGORIES.find((category) => tags?.includes(category.slug));
  return byRawSlug ?? SERVICE_CATEGORIES[SERVICE_CATEGORIES.length - 1];
}
