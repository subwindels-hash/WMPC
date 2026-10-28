'use client';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import SmsDashboard from '@/components/sms/SmsDashboard';

export default function Page() {
  return <ProtectedRoute><DashboardLayout><SmsDashboard /></DashboardLayout></ProtectedRoute>;
}
