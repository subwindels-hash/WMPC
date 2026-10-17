'use client';
import SubscriptionBoxManager from '@/components/subscriptions/SubscriptionBoxManager';

export default function SubscriptionCommercePage() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Subscription commerce</h1>
      <p className="text-sm text-slate-600">Run subscription boxes and recurring product programmes with predictable revenue.</p>
      <SubscriptionBoxManager />
    </div>
  );
}
