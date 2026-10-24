import type { Metadata } from 'next';
import GiftCardClaim from '@/components/giftCardStore/GiftCardClaim';

export const metadata: Metadata = {
  title: 'Claim your WMPC Gift Card',
  description: 'Claim a WMPC Gift Card sent to you into your own account.',
  robots: { index: false, follow: false },
};

export default function GiftCardClaimPage() {
  return <GiftCardClaim />;
}
