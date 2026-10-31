// ============================================================
// Marketplace "Live Now" — live vendor cards.
//
// The live vendor's image comes from the API's derived `thumbnail_url`
// (vendor cover → featured product → logo), the vendor row shows the logo or
// the shared initials avatar and links to the vendor storefront, and every
// missing/failing image ends on a local placeholder — never a broken icon.
// ============================================================
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/image', () => ({
  default: ({ src, alt, unoptimized, onError, className }: { src: string; alt: string; unoptimized?: boolean; onError?: () => void; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} data-unoptimized={unoptimized ? 'true' : 'false'} onError={onError} />
  ),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock('@/components/marketplace-home/HeroAdBanners', () => ({ default: () => null }));

import { LiveNow, VendorSubscriptions } from '@/components/marketplace-home/MarketplaceHero';
import type { HomeLiveStream } from '@/components/marketplace-home/types';

const LIVE_FALLBACK = '/images/marketplace-fallback.png';
const stream: HomeLiveStream = {
  id: 7,
  title: 'Ankara drop — live try-on',
  status: 'LIVE',
  viewer_count: 1520,
  thumbnail_url: '/images/demo-products/ankara-print-dress.jpg',
  vendor: { id: 2, vendor_profile: { business_name: 'Ada Fashion Hub', logo_url: null } },
};

function card() {
  return screen.getByRole('link', { name: 'Ankara drop — live try-on' }).closest('article') as HTMLElement;
}

describe('Live Now — live vendor cards', () => {
  it('shows the derived vendor thumbnail and links to the stream and the vendor storefront', () => {
    render(<LiveNow streams={[stream]} />);
    expect(screen.getByRole('link', { name: 'Ankara drop — live try-on' })).toHaveAttribute('href', '/stream/7');
    const vendorLink = screen.getByRole('link', { name: /By Ada Fashion Hub/ });
    expect(vendorLink).toHaveAttribute('href', '/stores/2');
    // The only image in a logo-less card is the thumbnail (the avatar is initials).
    expect(card().querySelectorAll('img')).toHaveLength(1);
    expect(card().querySelector('img')).toHaveAttribute('src', '/images/demo-products/ankara-print-dress.jpg');
    expect(within(card()).getByText('1.5K', { exact: false })).toBeInTheDocument();
  });

  it('uses the consistent initials avatar for a vendor without a logo', () => {
    render(<LiveNow streams={[stream]} />);
    const vendorLink = screen.getByRole('link', { name: /By Ada Fashion Hub/ });
    expect(vendorLink.querySelector('[data-vendor-avatar]')).toHaveTextContent('AF');
    expect(vendorLink.querySelector('img')).toBeNull();
  });

  it("shows the vendor's logo, and the initials avatar if that logo fails", () => {
    const withLogo = { ...stream, vendor: { id: 2, vendor_profile: { business_name: 'Ada Fashion Hub', logo_url: '/uploads/ada-logo.png' } } };
    render(<LiveNow streams={[withLogo]} />);
    const avatar = screen.getByRole('link', { name: /By Ada Fashion Hub/ }).querySelector('[data-vendor-avatar]') as HTMLElement;
    expect(avatar.querySelector('img')).toHaveAttribute('src', '/uploads/ada-logo.png');
    fireEvent.error(avatar.querySelector('img')!);
    expect(avatar.querySelector('img')).toBeNull();
    expect(avatar).toHaveTextContent('AF');
  });

  it('falls back to the local live placeholder when the thumbnail fails or is missing', () => {
    const { unmount } = render(<LiveNow streams={[{ ...stream, thumbnail_url: 'https://cdn.example.com/gone.jpg' }]} />);
    let image = card().querySelector('img') as HTMLImageElement;
    fireEvent.error(image); // optimizer failed → direct browser load
    image = card().querySelector('img') as HTMLImageElement;
    expect(image).toHaveAttribute('data-unoptimized', 'true');
    fireEvent.error(image); // direct load failed → local placeholder
    expect(card().querySelector('img')).toHaveAttribute('src', LIVE_FALLBACK);
    unmount();

    render(<LiveNow streams={[{ ...stream, thumbnail_url: null }]} />);
    expect(card().querySelector('img')).toHaveAttribute('src', LIVE_FALLBACK);
  });

  it('only lists streams that are live', () => {
    render(<LiveNow streams={[stream, { ...stream, id: 8, title: 'Scheduled later', status: 'SCHEDULED' }]} />);
    expect(screen.queryByText('Scheduled later')).not.toBeInTheDocument();
  });

  it('says the catalogue is unavailable instead of inventing sample vendors', () => {
    const { unmount } = render(<LiveNow streams={[]} unavailable />);
    expect(screen.getByRole('status')).toHaveTextContent('Live sessions are temporarily unavailable');
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    unmount();
    render(<LiveNow streams={[]} />);
    expect(screen.getByText('No one is live right now')).toBeInTheDocument();
  });
});

describe('Top vendor subscriptions — vendor avatars', () => {
  it('uses the vendor logo, falling back to initials when it is missing or fails', () => {
    render(<VendorSubscriptions vendors={[
      { id: 1, name: 'Ada Fashion Hub', rating: 4.5, reviews: 36, logo: '/uploads/ada.png', initials: 'AF', productCount: 1, verified: false, isDemo: false },
      { id: 2, name: 'Naija Bites', rating: 4.5, reviews: 24, logo: null, initials: 'NB', productCount: 1, verified: false, isDemo: false },
    ]} />);
    const ada = screen.getByRole('img', { name: 'Ada Fashion Hub logo' });
    expect(ada).toHaveAttribute('src', '/uploads/ada.png');
    fireEvent.error(ada);
    expect(screen.getByRole('link', { name: /Ada Fashion Hub/ })).toHaveTextContent('AF');
    expect(screen.getByRole('link', { name: /Naija Bites/ })).toHaveTextContent('NB');
  });
});
