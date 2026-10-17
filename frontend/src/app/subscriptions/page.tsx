'use client';

import SubscriptionPlans from '@/components/subscriptions/SubscriptionPlans';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';

export default function SubscriptionsPage() {
  return (
    <PublicFeaturePage path="/subscriptions">
      <div className="space-y-6">
        <h2 className="text-2xl font-bold text-gray-900">Plans & memberships</h2>
        <SubscriptionPlans />
      </div>
    </PublicFeaturePage>
  );
}
