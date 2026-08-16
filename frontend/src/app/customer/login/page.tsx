'use client';
import PortalLoginForm from '@/components/auth/PortalLoginForm';
export default function CustomerLoginPage() {
  return (
    <PortalLoginForm
      portalRole="CUSTOMER"
      title="Customer Sign In"
      description="Sign in to shop, browse, and manage your orders"
      icon="🛍️"
      accentColor="green"
    />
  );
}