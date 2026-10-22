import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CommerceServices } from '@/components/commerce-home/MarketplacesSections';
import { ServicesSection } from '@/components/enterprise-home/CommunitySections';
import { ChristmasServices } from '@/components/christmas-home/ChristmasCommunity';
import type { EnterpriseService } from '@/components/enterprise-home/types';

const service: EnterpriseService = {
  id: 27,
  name: 'Home cleaning',
  icon: '🧹',
  provider: 'Trusted Services Ltd',
  rating: 4.8,
  reviews: 12,
  location: 'Abuja',
  category: 'Services',
};

describe('service marketplace links', () => {
  it.each([
    ['commerce', () => <CommerceServices services={[service]} loading={false} />],
    ['enterprise', () => <ServicesSection services={[service]} loading={false} />],
    ['Christmas', () => <ChristmasServices services={[service]} loading={false} />],
  ])('%s service cards lead to the services page, not product shopping', (_theme, component) => {
    render(component());
    const region = screen.getByRole('region');
    const links = within(region).getAllByRole('link');
    expect(links.length).toBeGreaterThan(1);
    for (const link of links) expect(link).toHaveAttribute('href', '/services');
  });
});
