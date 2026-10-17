import type { Metadata } from 'next';
import NotificationCenter from '@/components/notificationCenter/NotificationCenter';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/notification-center');

export default function Page() {
  return (
    <PublicFeaturePage path="/notification-center">
      <NotificationCenter />
    </PublicFeaturePage>
  );
}
