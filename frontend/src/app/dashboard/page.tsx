'use client';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import WorkspaceHome from '@/components/marketplace/WorkspaceHome';
export default function CustomerDashboard() {
  return <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'DELIVERY']}><DashboardLayout><WorkspaceHome /></DashboardLayout></ProtectedRoute>;
}
