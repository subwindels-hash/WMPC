import type { Metadata } from 'next';
import GiftCardVerify from '@/components/giftCardStore/GiftCardVerify';

export const metadata: Metadata = {
  title: 'Verify a WMPC Gift Card',
  description: 'Confirm that a WMPC Gift Card is genuine, check its status, value, currency and region restrictions.',
};

export default async function GiftCardVerifyPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  return <GiftCardVerify reference={reference} />;
}
