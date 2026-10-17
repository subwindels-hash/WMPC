'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import { ROLE_LABELS } from '@/lib/constants';
import LoyaltyWidget from '@/components/loyalty/LoyaltyWidget';

export default function CustomerDashboard() {
  const { user } = useSelector((state: RootState) => state.auth);

  return (
    <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'DELIVERY']}>
      <DashboardLayout>
        <div className="space-y-6">
          {/* Welcome header */}
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Welcome back, {user?.firstName}! 👋
            </h1>
            <p className="mt-1 text-gray-500">
              Here&apos;s what&apos;s happening with your account today.
            </p>
          </div>

          {/* Session 6 — loyalty (customers) */}
          {user?.roleName === 'CUSTOMER' && (
            <div className="max-w-sm">
              <LoyaltyWidget />
            </div>
          )}

          {/* Quick Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Orders', value: '0', icon: '📦', color: 'bg-blue-50', href: '/orders' },
              { label: 'Wishlist', value: '0', icon: '❤️', color: 'bg-primary-50' },
              { label: 'Wallet', value: '₦0.00', icon: '💰', color: 'bg-green-50', href: '/wallet' },
              { label: 'Reviews', value: '0', icon: '⭐', color: 'bg-yellow-50' },
            ].map((stat) => (
              <a key={stat.label} href={stat.href || '#'} className={`${stat.color} rounded-xl p-4 block hover:opacity-90 transition-opacity`}>
                <div className="flex items-center justify-between">
                  <span className="text-2xl">{stat.icon}</span>
                  <Badge variant="info">New</Badge>
                </div>
                <p className="mt-2 text-2xl font-bold text-gray-900">{stat.value}</p>
                <p className="text-sm text-gray-500">{stat.label}</p>
              </a>
            ))}
          </div>

          {/* Account Status */}
          <Card title="Account" subtitle="Your account information">
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-sm text-gray-500">Email</span>
                <span className="text-sm font-medium">{user?.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-500">Role</span>
                <Badge>{ROLE_LABELS[user?.roleName || ''] || user?.roleName}</Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-500">Status</span>
                <Badge variant="success">Active</Badge>
              </div>
            </div>
          </Card>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
