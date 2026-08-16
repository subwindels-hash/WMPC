'use client';
import PortalLoginForm from '@/components/auth/PortalLoginForm';
export default function ControlAdminLoginPage() {
  return (
    <PortalLoginForm
      portalRole="CONTROL_ADMIN"
      title="Control Admin Sign In"
      description="Permission-limited administrative access"
      icon="🛡️"
      accentColor="orange"
    />
  );
}