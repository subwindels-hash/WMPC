import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import PaymentIntentEngine from '@/components/paymentIntents/PaymentIntentEngine';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/payment-intent-engine');

export default function Page() {
  return <PlatformCapabilityPage path="/payment-intent-engine" focus="finance" workspace={<PaymentIntentEngine />} />;
}
