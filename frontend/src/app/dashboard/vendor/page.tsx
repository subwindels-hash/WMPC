'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import { useSelector } from 'react-redux';
import { RootState } from '@/store';

export default function VendorDashboard() {
  const { user } = useSelector((state: RootState) => state.auth);

  return (
    <ProtectedRoute allowedRoles={['VENDOR']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Vendor Dashboard, {user?.firstName}! 👋
            </h1>
            <p className="mt-1 text-gray-500">Manage your store, products, and sales.</p>
          </div>

          <a href="/vendor/onboarding" className="block rounded-xl border border-primary-200 bg-primary-50 p-4 text-sm text-primary-900 hover:border-primary-400">
            <strong>Seller launch checklist</strong><span className="ml-2">Verify your store, settlement account, and first product →</span>
          </a>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Products', value: '—', icon: '📦', color: 'bg-blue-50' },
              { label: 'Orders', value: '—', icon: '🛒', color: 'bg-green-50' },
              { label: 'Revenue', value: '—', icon: '💰', color: 'bg-yellow-50' },
              { label: 'Wallet', value: '—', icon: '👛', color: 'bg-primary-50' },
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card title="Quick Actions">
              <div className="space-y-3">
                {[
                  { label: 'Add New Product', href: '/vendor/products/new', icon: '➕' },
                  { label: 'View Orders', href: '/orders', icon: '📋' },
                  { label: 'Manage Inventory', href: '/inventory', icon: '📊' },
                  { label: 'Create Livestream', href: '/livestreams/new', icon: '📺' },
                ].map((action) => (
                  <a
                    key={action.label}
                    href={action.href}
                    className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <span className="text-lg">{action.icon}</span>
                    <span className="text-sm font-medium text-gray-700">{action.label}</span>
                  </a>
                ))}
              </div>
            </Card>

            <Card title="Recent Activity">
              <div className="text-center py-8 text-gray-400">
                <p className="text-4xl mb-2">📈</p>
                <p className="text-sm">No recent activity yet. Start selling!</p>
              </div>
            </Card>
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}