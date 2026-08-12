import type { Metadata } from 'next';
import HomepageRenderer from '@/components/homepage-renderer/HomepageRenderer';

export const metadata: Metadata = {
  title: 'Shop. Sell. Succeed.',
  description: 'Discover trusted vendors, live shopping, digital products, subscriptions and secure marketplace deals across Nigeria.',
};

/**
 * Multi-homepage system entry point.
 *
 * The active homepage (selected by admins in the Homepage Manager) resolves
 * client-side and renders its template — MARKETPLACE, CLASSIC, MINIMAL, BOLD,
 * EDITORIAL or DEALS. See HomepageRenderer.
 */
export default function HomePage() {
  return <HomepageRenderer />;
}
