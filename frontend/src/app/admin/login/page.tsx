'use client';
import PortalLoginForm from '@/components/auth/PortalLoginForm';
export default function AdminLoginPage() {
  return (
    <PortalLoginForm
      portalRole="ADMIN"
      title="Admin Sign In"
      description="Operational management and moderation"
      icon="⚙️"
      accentColor="purple"
    />
  );
}