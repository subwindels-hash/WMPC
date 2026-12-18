import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProfessionalServicesDirectory from '@/components/services/ProfessionalServicesDirectory';
import type { Product } from '@/types/product.types';

const apiMock = vi.hoisted(() => ({ get: vi.fn() }));
const detected = vi.hoisted(() => ({ country: 'GB' }));
vi.mock('@/lib/api', () => ({ default: apiMock }));
vi.mock('@/hooks/useDetectedCountry', () => ({ default: () => detected.country }));
vi.mock('@/components/localization/LocalizedPrice', () => ({
  default: ({ amount, currency }: { amount: string | number; currency: string }) => <span>{`localized ${amount} ${currency}`}</span>,
}));

const listings = [
  { id: 18, product_type: 'SERVICE', name: 'AC repair', description: 'Home air conditioner repair', price: '12000', tags: ['service-category:home-repairs'], vendor: { vendor_profile: { business_name: 'Abuja Repairs' } } },
  { id: 19, product_type: 'BOOKING', name: 'Math tutoring', description: 'One-to-one lesson', price: '8000', tags: ['service-category:education-coaching'], vendor: { vendor_profile: { business_name: 'Learning Hub' } } },
];

const countries = [
  { id: 1, iso2: 'GB', name: 'United Kingdom' },
  { id: 2, iso2: 'US', name: 'United States' },
  { id: 3, iso2: 'NG', name: 'Nigeria' },
];

// The directory uses the service bucket of unified search; category and
// country filters are query parameters, while existing listing URLs remain.
function respond(path: string, config?: { params?: Record<string, unknown> }) {
  if (path === '/locations/countries') return Promise.resolve({ data: { data: countries } });
  if (path === '/search/unified' && config?.params?.entityType === 'service') return Promise.resolve({ data: { data: { services: listings } } });
  if (path === '/search/unified') return Promise.resolve({ data: { data: { vendors: [] } } });
  if (path === '/products/categories') return Promise.resolve({ data: { data: [] } });
  return Promise.reject(new Error(`unexpected request: ${path}`));
}

function service(id: number, name: string, currency: string, country: string): Product {
  return {
    id,
    vendor_id: 70 + id,
    name,
    slug: name.toLowerCase().replace(/\s+/g, '-'),
    description: `${name} description`,
    price: '120',
    currency,
    status: 'ACTIVE',
    stock: 1,
    tags: ['home-services'],
    average_rating: '0',
    rating_count: 0,
    sales_count: 0,
    created_at: '2026-01-01T00:00:00.000Z',
    service_extension: {
      country_id: null,
      country_name: country,
      state_name: null,
      city_name: name.startsWith('London') ? 'London' : null,
      delivery_mode: name.startsWith('International') ? 'REMOTE' : 'ONSITE',
      pricing_unit: 'PROJECT',
    },
    vendor: { id: 70 + id, vendor_profile: { business_name: `${name} provider`, is_verified: true } },
  };
}

describe('Other Services directory', () => {
  beforeEach(() => {
    detected.country = 'GB';
    apiMock.get.mockReset();
    apiMock.get.mockImplementation((path: string, config?: { params?: Record<string, unknown> }) => respond(path, config));
  });

  it('shows service categories and provider posting routes', async () => {
    render(<ProfessionalServicesDirectory />);
    expect(screen.getByRole('link', { name: 'Post your service' })).toHaveAttribute('href', '/vendor/register?vendorType=SERVICE');
    expect(screen.getByRole('link', { name: 'Already a provider? List a service' })).toHaveAttribute('href', '/vendor/products/new?type=SERVICE');
    expect(await screen.findByText('AC repair')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Beauty & Wellness/ }).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /AC repair/ })).toHaveAttribute('href', '/services/18');
  });

  it('stops the branded loader on failure and retries the request', async () => {
    let listingCalls = 0;
    apiMock.get.mockImplementation((path: string, config?: { params?: Record<string, unknown> }) => {
      if (path === '/search/unified' && config?.params?.entityType === 'service') {
        listingCalls += 1;
        if (listingCalls === 1) return Promise.reject(new Error('offline'));
      }
      return respond(path, config);
    });
    render(<ProfessionalServicesDirectory />);

    expect(screen.getByRole('status', { name: 'Loading Other Services…' })).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Service listings are temporarily unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('AC repair')).toBeInTheDocument();
    expect(listingCalls).toBe(2);
    expect(screen.queryByRole('status', { name: 'Loading Other Services…' })).not.toBeInTheDocument();
  });

  it('filters published listings to the provider-selected category, including legacy tags', async () => {
    render(<ProfessionalServicesDirectory />);
    await screen.findByText('AC repair');
    fireEvent.click(screen.getAllByRole('button', { name: /Education & Coaching/ })[0]);
    expect(await screen.findByText('Math tutoring')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('AC repair')).not.toBeInTheDocument());
    expect(within(screen.getByLabelText('Filter Other Services by category')).getByRole('button', { name: /Education & Coaching/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('uses the detected ISO2 country and switches explicitly to international discovery', async () => {
    apiMock.get.mockImplementation((url: string, config?: { params?: Record<string, unknown> }) => {
      if (url === '/search/unified' && config?.params?.entityType === 'vendor') {
        return Promise.resolve({ data: { data: { vendors: [
          { id: 71, name: config.params.country ? 'Local provider' : 'International provider', vendor_type: 'SERVICE', is_verified: true, store_url: 'https://evil.example/redirect' },
        ] } } });
      }
      if (url === '/search/unified' && config?.params?.entityType === 'service') {
        const local = Boolean(config.params.country);
        return Promise.resolve({ data: { data: { services: [local
          ? service(1, 'London plumbing', 'GBP', 'United Kingdom')
          : service(2, 'International consulting', 'USD', 'United States'),
        ] } } });
      }
      return respond(url, config);
    });

    render(<ProfessionalServicesDirectory />);

    expect(await screen.findByText('London plumbing')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Local provider/ })).toHaveAttribute('href', '/stores/71');
    expect(screen.getByRole('heading', { name: 'Services for United Kingdom' })).toBeInTheDocument();
    expect(screen.getByText('localized 120 GBP')).toBeInTheDocument();
    expect(screen.getByText('Onsite · London, United Kingdom')).toBeInTheDocument();
    expect(apiMock.get).toHaveBeenCalledWith('/search/unified', expect.objectContaining({
      params: expect.objectContaining({ entityType: 'service', country: 'GB' }),
    }));
    expect(apiMock.get).toHaveBeenCalledWith('/search/unified', expect.objectContaining({
      params: expect.objectContaining({ entityType: 'vendor', vendorType: 'SERVICE', country: 'GB' }),
    }));

    fireEvent.change(screen.getByLabelText('Service market'), { target: { value: 'ALL' } });

    expect(await screen.findByText('International consulting')).toBeInTheDocument();
    expect(screen.queryByText('London plumbing')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'International services' })).toBeInTheDocument();
    await waitFor(() => {
      const calls = apiMock.get.mock.calls.filter(([url, config]) => url === '/search/unified' && config?.params?.entityType === 'service');
      expect(calls.at(-1)?.[1]?.params).toMatchObject({ entityType: 'service', department: 'services' });
      expect(calls.at(-1)?.[1]?.params?.country).toBeUndefined();
    });
  });

  it('uses international discovery instead of assuming Nigeria when the visitor country is unknown', async () => {
    detected.country = '';
    render(<ProfessionalServicesDirectory />);

    expect(await screen.findByText('AC repair')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'International services' })).toBeInTheDocument();
    expect(screen.getByLabelText('Service market')).toHaveValue('ALL');
    const serviceCall = apiMock.get.mock.calls.find(([url, config]) => url === '/search/unified' && config?.params?.entityType === 'service');
    expect(serviceCall?.[1]?.params?.country).toBeUndefined();
  });
});
