import type { Metadata } from 'next';
import RegisterForm from '@/components/auth/RegisterForm';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/register', {
  title: 'Create your account',
  description: 'Join Windels Marketplace Community to shop verified vendors, track orders and sell across the global marketplace.',
  robots: { index: false, follow: false },
});

export default function RegisterPage() {
  return <RegisterForm />;
}
