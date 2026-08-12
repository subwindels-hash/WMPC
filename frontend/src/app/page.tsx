import type { Metadata } from 'next';
import MarketplaceHome from '@/components/marketplace-home/MarketplaceHome';

export const metadata: Metadata = {
  title: 'Shop. Sell. Succeed.',
  description: 'Discover trusted vendors, live shopping, digital products, subscriptions and secure marketplace deals across Nigeria.',
};

export default function HomePage() {
  return <MarketplaceHome/>;
}
