'use client';
import PortalLoginForm from '@/components/auth/PortalLoginForm';
export default function DeliveryLoginPage() {
  return (
    <PortalLoginForm
      portalRole="DELIVERY"
      title="Delivery Sign In"
      description="Manage your deliveries and earnings"
      icon="🚚"
      accentColor="cyan"
    />
  );
}