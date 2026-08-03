'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import SubscriptionPlans from '@/components/subscriptions/SubscriptionPlans';

export default function SubscriptionsPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-gray-900">Subscriptions</h1>
          <SubscriptionPlans />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
