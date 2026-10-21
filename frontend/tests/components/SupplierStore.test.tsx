import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import VendorStorePage from '@/components/stores/VendorStorePage.client';
const mocks = vi.hoisted(() => ({ get: vi.fn(), vendorId: '7', profile: { id: 7, name: 'Published supplier', logo: null, isVerified: true, phone: '+234 800 123 4567', chatEnabled: true, isFoodVendor: false } }));
vi.mock('@/lib/api', () => ({ default: { get: mocks.get } }));
vi.mock('next/navigation', () => ({ useParams: () => ({ vendorId: mocks.vendorId }) }));
vi.mock('@/components/marketplace/ProductCatalog', () => ({ default: ({ vendorId }: { vendorId: number }) => <div>Catalog scoped to supplier {vendorId}</div> }));
vi.mock('@/components/food/FoodRequestPanel', () => ({ default: () => <p>Custom food request</p> }));
vi.mock('@/components/storefront/LocationIndicator', () => ({ default: () => null }));
vi.mock('@/components/i18n/CurrencySwitcher', () => ({ default: () => null }));
beforeEach(() => {
  mocks.vendorId = '7'; mocks.profile = { id: 7, name: 'Published supplier', logo: null, isVerified: true, phone: '+234 800 123 4567', chatEnabled: true, isFoodVendor: false };
  mocks.get.mockReset();
  mocks.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url.endsWith('/profile') ? mocks.profile : [] } }));
});
describe('published supplier profile contracts', () => {
  it('uses real public profile fields and keeps an empty supplier catalog valid', async () => {
    render(<VendorStorePage />); await screen.findByRole('heading', { name: 'Published supplier' });
    expect(screen.getByText('✓ Verified supplier')).toBeInTheDocument();
    expect(screen.getByText('Catalog scoped to supplier 7')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Call supplier' })).toHaveAttribute('href', 'tel:+2348001234567');
    expect(screen.getByRole('link', { name: 'Contact supplier' })).toHaveAttribute('href', '/messages?recipientId=7');
  });
  it('does not invent verification or offer chat when the published profile disables it', async () => {
    mocks.profile.isVerified = false; mocks.profile.chatEnabled = false; mocks.profile.isFoodVendor = true;
    render(<VendorStorePage />); await screen.findByRole('heading', { name: 'Published supplier' });
    expect(screen.queryByText('✓ Verified supplier')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Contact supplier' })).not.toBeInTheDocument();
    expect(screen.queryByText('Custom food request')).not.toBeInTheDocument();
    expect(screen.getByText('Supplier chat is unavailable.')).toBeInTheDocument();
  });
  it('distinguishes a menu request failure from no published menus', async () => {
    mocks.profile.isFoodVendor = true;
    mocks.get.mockImplementation((url: string) => url.endsWith('/menu') ? Promise.reject(new Error('offline')) : Promise.resolve({ data: { data: url.endsWith('/profile') ? mocks.profile : [] } }));
    render(<VendorStorePage />); await screen.findByRole('heading', { name: 'Published supplier' });
    expect(screen.getByRole('alert')).toHaveTextContent('menu could not be loaded');
    expect(screen.getByRole('button', { name: 'Retry menu' })).toBeInTheDocument();
    expect(screen.queryByText('No published menus are available.')).not.toBeInTheDocument();
  });
  it('rejects an invalid supplier reference without contacting APIs', async () => {
    mocks.vendorId = '-7'; render(<VendorStorePage />);
    await screen.findByRole('heading', { name: 'Supplier unavailable' });
    expect(mocks.get).not.toHaveBeenCalled();
  });
});
