import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  transcribeWithBrowser: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/lib/voiceSearch', () => ({ transcribeWithBrowser: mocks.transcribeWithBrowser }));
vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('@/components/marketplace-home/MarketplaceIcon', () => ({ default: () => null }));
vi.mock('@/components/brand/BrandLogo', () => ({ BrandLockup: () => null }));
vi.mock('@/components/ui/SmartImage', () => ({ default: () => null }));
vi.mock('@/components/notifications/NotificationBell', () => ({ default: () => null }));
vi.mock('@/hooks/useSignOut', () => ({ useSignOut: () => vi.fn() }));
vi.mock('@/lib/homepageCategoryLabel', () => ({ homepageCategoryLabel: (name: string) => name }));
vi.mock('@/lib/categoryIcon', () => ({ DEFAULT_CATEGORY_ICON: '•' }));
vi.mock('@/lib/constants', () => ({ formatNaira: () => '₦0', formatPrice: () => '₦500,000' }));
vi.mock('@/lib/cartStorage', () => ({ loadCustomerLocation: () => null, saveCustomerLocation: vi.fn() }));
vi.mock('@/store/cartSlice', () => ({ selectCartCount: () => 0, setCartOpen: vi.fn() }));
vi.mock('next/link', () => ({ default: ({ children }: { children: React.ReactNode }) => children }));

import { GlobalSearch } from '@/components/enterprise-home/EnterpriseHeader';

beforeEach(() => {
  mocks.push.mockReset();
  mocks.transcribeWithBrowser.mockReset().mockResolvedValue({
    text: 'chair under 150000',
    language: 'en-NG',
    source: 'web-speech',
  });
});

describe('enterprise voice-search entry', () => {
  it('routes into auto-searching Voice mode and retains parsed price constraints', async () => {
    render(<GlobalSearch categories={[]} streams={[]} vendors={[]} services={[]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Search by voice' }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledExactlyOnceWith(
      '/search?q=chair+under+150000&maxPrice=150000&mode=voice&voice=1',
    ));
    expect(mocks.transcribeWithBrowser).toHaveBeenCalledWith(expect.objectContaining({
      language: navigator.language || 'en-US',
      signal: expect.any(AbortSignal),
    }));
  });

  it('allows an in-progress browser microphone session to be cancelled', async () => {
    let signal!: AbortSignal;
    mocks.transcribeWithBrowser.mockImplementationOnce((options: { signal: AbortSignal }) => {
      signal = options.signal;
      return new Promise(() => undefined);
    });
    render(<GlobalSearch categories={[]} streams={[]} vendors={[]} services={[]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Search by voice' }));
    await userEvent.click(screen.getByRole('button', { name: 'Stop voice search' }));

    expect(signal.aborted).toBe(true);
    expect(mocks.push).not.toHaveBeenCalled();
  });
});
