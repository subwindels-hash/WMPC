'use client';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import WorkspaceHome from '@/components/marketplace/WorkspaceHome';
export default function VendorDashboard() {
  return <ProtectedRoute allowedRoles={['VENDOR']}><DashboardLayout><WorkspaceHome supplier /></DashboardLayout></ProtectedRoute>;
}
