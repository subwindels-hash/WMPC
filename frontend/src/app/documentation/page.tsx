import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import DocumentationArchitecture from '@/components/documentationArchitecture/DocumentationArchitecture';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/documentation');

export default function Page() {
  return <PlatformCapabilityPage path="/documentation" focus="developer" workspace={<DocumentationArchitecture />} />;
}
