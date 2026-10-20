'use client';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import SubscriptionBoxManager from '@/components/subscriptions/SubscriptionBoxManager';

export default function SubscriptionCommercePage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-slate-900">Subscription commerce</h1>
          <p className="text-sm text-slate-600">Run subscription boxes and recurring product programmes with predictable revenue.</p>
          <SubscriptionBoxManager />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
