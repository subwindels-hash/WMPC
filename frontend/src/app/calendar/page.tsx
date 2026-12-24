import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import CalendarPlatform from '@/components/schedulingCalendar/CalendarPlatform';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/calendar', pageMetadata('/calendar'));

export default function Page() {
  return <PlatformCapabilityPage path="/calendar" focus="operations" workspace={<CalendarPlatform />} />;
}
