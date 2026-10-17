'use client';

import { useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import { useSelector } from 'react-redux';
import { RootState } from '@/store';

type DeliveryStatus = 'assigned' | 'accepted' | 'at_pickup' | 'picked_up' | 'in_transit' | 'at_destination' | 'delivered';

interface DeliveryJob {
  id: number;
  orderId: number;
  status: DeliveryStatus;
  pickup: string;
  dropoff: string;
  customer: string;
  estimatedEarning: number;
}

const statusSteps: { status: DeliveryStatus; label: string; icon: string }[] = [
  { status: 'assigned', label: 'Assigned', icon: '📋' },
  { status: 'accepted', label: 'Accepted', icon: '✅' },
  { status: 'at_pickup', label: 'At Pickup', icon: '📍' },
  { status: 'picked_up', label: 'Picked Up', icon: '📦' },
  { status: 'in_transit', label: 'In Transit', icon: '🚚' },
  { status: 'at_destination', label: 'At Destination', icon: '🏁' },
  { status: 'delivered', label: 'Delivered', icon: '🎉' },
];

export default function DeliveryDashboard() {
  const { user } = useSelector((state: RootState) => state.auth);
  const [activeTab] = useState<'active' | 'available' | 'history' | 'earnings'>('active');

  const sampleDeliveries: DeliveryJob[] = [];

  return (
    <ProtectedRoute allowedRoles={['DELIVERY']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Delivery Dashboard, {user?.firstName}! 🚚
            </h1>
            <p className="mt-1 text-gray-500">Manage your deliveries and earnings.</p>
          </div>

          {/* Status steps visualization */}
          <Card title="Delivery Status Flow">
            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              {statusSteps.map((step, i) => (
                <div key={step.status} className="flex items-center gap-2 shrink-0">
                  <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium ${
                    i <= 0 ? 'bg-primary-100 text-primary-700' : 'bg-gray-100 text-gray-500'
                  }`}>
                    <span>{step.icon}</span>
                    <span>{step.label}</span>
                  </div>
                  {i < statusSteps.length - 1 && <span className="text-gray-300">→</span>}
                </div>
              ))}
            </div>
          </Card>

          {/* Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Active Deliveries', value: '0', icon: '🚚', color: 'bg-blue-50' },
              { label: 'Completed Today', value: '0', icon: '✅', color: 'bg-green-50' },
              { label: 'Rating', value: '—', icon: '⭐', color: 'bg-yellow-50' },
              { label: 'Earnings Today', value: '₦0', icon: '💰', color: 'bg-primary-50' },
            ].map((stat) => (
              <Card key={stat.label} className={`${stat.color} border-0`}>
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{stat.icon}</span>
                  <div>
                    <p className="text-sm text-gray-500">{stat.label}</p>
                    <p className="text-xl font-bold text-gray-900">{stat.value}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Active deliveries */}
          <Card title="Active Deliveries">
            {sampleDeliveries.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                <p className="text-4xl mb-2">📭</p>
                <p className="text-sm">No active deliveries assigned to you.</p>
                <p className="text-xs mt-1 text-gray-400">
                  Available jobs will appear here once assigned by dispatch.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {sampleDeliveries.map((job) => (
                  <div key={job.id} className="p-4 border border-gray-200 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <Badge>{job.status.replace('_', ' ')}</Badge>
                      <span className="text-sm font-medium text-green-600">+₦{job.estimatedEarning}</span>
                    </div>
                    <p className="text-sm text-gray-600">
                      📍 {job.pickup} → {job.dropoff}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Wallet / Earnings */}
          <Card title="Wallet & Earnings">
            <div className="text-center py-6 text-gray-400">
              <p className="text-4xl mb-2">👛</p>
              <p className="text-sm">Your wallet and settlement information will appear here.</p>
            </div>
          </Card>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}