import type { Metadata } from 'next';
import NotificationCenter from '@/components/notificationCenter/NotificationCenter';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/notification-center', pageMetadata('/notification-center'));

export default function Page() {
  return (
    <PublicFeaturePage path="/notification-center">
      <NotificationCenter />
    </PublicFeaturePage>
  );
}
