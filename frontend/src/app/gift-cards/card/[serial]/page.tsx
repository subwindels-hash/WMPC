import type { Metadata } from 'next';
import GiftCardDetail from '@/components/giftCardStore/GiftCardDetail';

export const metadata: Metadata = {
  title: 'My WMPC Gift Card',
  description: 'View your WMPC Gift Card artwork, balance, order reference and redemption instructions. Card codes are revealed only to the signed-in owner.',
  robots: { index: false, follow: false },
};

/** Secure card view. The numeric card id travels in ?id= (never in the URL path). */
export default async function GiftCardDetailPage({ params, searchParams }: { params: Promise<{ serial: string }>; searchParams: Promise<{ id?: string }> }) {
  const [resolved, query] = await Promise.all([params, searchParams]);
  const cardId = Number(query.id ?? '');
  void resolved;
  return <GiftCardDetail cardId={Number.isFinite(cardId) ? cardId : 0} />;
}
