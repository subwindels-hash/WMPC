import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProfessionalServicesDirectory from '@/components/services/ProfessionalServicesDirectory';

const apiMock = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: apiMock }));

const listings = [
  { id: 18, product_type: 'SERVICE', name: 'AC repair', description: 'Home air conditioner repair', price: '12000', tags: ['service-category:home-repairs'], vendor: { vendor_profile: { business_name: 'Abuja Repairs' } } },
  { id: 19, product_type: 'BOOKING', name: 'Math tutoring', description: 'One-to-one lesson', price: '8000', tags: ['service-category:education-coaching'], vendor: { vendor_profile: { business_name: 'Learning Hub' } } },
];

// Current contract (department separation): listings are requested with department=services,
// provider vendors come from /search/unified and the category tree from /products/categories.
function respond(path: string) {
  if (path === '/products') return Promise.resolve({ data: { data: listings } });
  if (path === '/search/unified') return Promise.resolve({ data: { data: { vendors: [] } } });
  if (path === '/products/categories') return Promise.resolve({ data: { data: [] } });
  return Promise.reject(new Error(`unexpected request: ${path}`));
}

describe('professional services directory', () => {
  beforeEach(() => {
    apiMock.get.mockReset();
    apiMock.get.mockImplementation((path: string) => respond(path));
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
    apiMock.get.mockImplementation((path: string) => {
      if (path === '/products') {
        listingCalls += 1;
        if (listingCalls === 1) return Promise.reject(new Error('offline'));
      }
      return respond(path);
    });
    render(<ProfessionalServicesDirectory />);

    expect(screen.getByRole('status', { name: 'Loading professional services…' })).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Service listings are temporarily unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('AC repair')).toBeInTheDocument();
    expect(listingCalls).toBe(2);
    expect(screen.queryByRole('status', { name: 'Loading professional services…' })).not.toBeInTheDocument();
  });

  it('filters published listings to the provider-selected category', async () => {
    render(<ProfessionalServicesDirectory />);
    await screen.findByText('AC repair');
    fireEvent.click(screen.getAllByRole('button', { name: /Education & Coaching/ })[0]);
    expect(await screen.findByText('Math tutoring')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('AC repair')).not.toBeInTheDocument());
    expect(within(screen.getByLabelText('Filter professional services by category')).getByRole('button', { name: /Education & Coaching/ })).toHaveAttribute('aria-pressed', 'true');
  });
});
