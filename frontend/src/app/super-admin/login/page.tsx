'use client';
import PortalLoginForm from '@/components/auth/PortalLoginForm';
export default function SuperAdminLoginPage() {
  return (
    <PortalLoginForm
      portalRole="SUPER_ADMIN"
      title="Super Admin Sign In"
      description="Full platform governance and control"
      icon="🔐"
      accentColor="red"
    />
  );
}