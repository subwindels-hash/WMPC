'use client';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import SmsAdmin from '@/components/sms/SmsAdmin';

export default function Page() {
  return <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}><DashboardLayout><SmsAdmin /></DashboardLayout></ProtectedRoute>;
}
