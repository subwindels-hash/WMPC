import type { Metadata } from 'next';
import PlatformCapabilityPage from '@/components/layout/PlatformCapabilityPage';
import LowCodeBuilder from '@/components/lowCode/LowCodeBuilder';
import WorkflowBuilder from '@/components/workflow/WorkflowBuilder';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/low-code');

export default function Page() {
  return (
    <PlatformCapabilityPage
      path="/low-code"
      focus="developer"
      workspace={
        <div className="space-y-8">
          <LowCodeBuilder />
          <WorkflowBuilder />
        </div>
      }
    />
  );
}
