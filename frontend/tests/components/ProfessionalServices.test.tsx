import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProfessionalServices, { PROFESSIONAL_SERVICE_GROUPS } from '@/components/marketplace-home/ProfessionalServices';

describe('ProfessionalServices dropdown', () => {
  it('is a collapsed dropdown titled Professional services', () => {
    const { container } = render(<ProfessionalServices />);
    const details = container.querySelector('details');
    expect(details?.open).toBe(false);
    expect(screen.getByText('Professional services')).toBeTruthy();
  });

  it('lists repair services such as AC repair and phone repair', () => {
    render(<ProfessionalServices />);
    // Current contract: each service link scopes the search to services (entityType=service),
    // which the unified search supports (see UnifiedSearchResults ENTITY_TYPES).
    expect(screen.getByText('AC repair').closest('a')?.getAttribute('href')).toBe('/search?q=AC%20repairer&entityType=service');
    expect(screen.getByText('Phone repair').closest('a')?.getAttribute('href')).toBe('/search?q=phone%20repairer&entityType=service');
  });

  it('has a group for each area with unique labels', () => {
    const titles = PROFESSIONAL_SERVICE_GROUPS.map(group => group.title);
    expect(titles).toEqual(['Repairs', 'Home services', 'Tech & digital', 'Business & legal']);
    const labels = PROFESSIONAL_SERVICE_GROUPS.flatMap(group => group.items.map(item => item.label));
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('links service providers to vendor sign-up for services', () => {
    render(<ProfessionalServices />);
    expect(screen.getByText('Register as a service provider').closest('a')?.getAttribute('href')).toBe('/vendor/register?vendorType=SERVICE');
  });
});
