import type { Metadata } from 'next';
import PortalLoginForm from '@/components/auth/PortalLoginForm';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/login', {
  title: 'Sign in',
  description: 'Sign in to your Windels Marketplace Community account to manage orders, saved items and account settings.',
  robots: { index: false, follow: false },
});

export default function LoginPage() {
  return (
    <PortalLoginForm
      portalRole="CUSTOMER"
      title="Sign in to WMPC"
      description="Access your orders, saved items and account settings."
    />
  );
}
