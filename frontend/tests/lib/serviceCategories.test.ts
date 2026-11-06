import { describe, expect, it } from 'vitest';
import { SERVICE_CATEGORIES, serviceCategoryForTags } from '@/lib/serviceCategories';

describe('Other Services categories', () => {
  it('uses the backend category slugs for filtering and listing forms', () => {
    expect(SERVICE_CATEGORIES.map((category) => category.slug)).toEqual(expect.arrayContaining([
      'repairs', 'home-services', 'tech-digital', 'business-legal', 'education',
      'health-care', 'logistics', 'construction', 'private-security-hire', 'other-services',
    ]));
    expect(serviceCategoryForTags(['tech-digital']).label).toBe('Tech & Digital');
    expect(serviceCategoryForTags(['service-category:private-security-hire']).slug).toBe('private-security-hire');
  });

  it('retains legacy web tags as compatibility aliases', () => {
    expect(serviceCategoryForTags(['professional-business']).slug).toBe('business-legal');
    expect(serviceCategoryForTags(['service-category:education-coaching']).slug).toBe('education');
    expect(serviceCategoryForTags(['transport-delivery']).slug).toBe('logistics');
  });
});
