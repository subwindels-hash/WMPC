'use client';
import PortalLoginForm from '@/components/auth/PortalLoginForm';
export default function VendorLoginPage() {
  return (
    <PortalLoginForm
      portalRole="VENDOR"
      title="Vendor Sign In"
      description="Manage your store, products, and sales"
      icon="🏪"
      accentColor="blue"
    />
  );
}