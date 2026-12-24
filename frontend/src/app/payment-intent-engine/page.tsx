import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import PaymentIntentEngine from '@/components/paymentIntents/PaymentIntentEngine';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/payment-intent-engine', pageMetadata('/payment-intent-engine'));

export default function Page() {
  return <PlatformCapabilityPage path="/payment-intent-engine" focus="finance" workspace={<PaymentIntentEngine />} />;
}
