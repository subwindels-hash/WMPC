'use client';

import { useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import { useSelector } from 'react-redux';
import { RootState } from '@/store';

type Tab = 'overview' | 'vendors' | 'products' | 'orders';

export default function ControlAdminDashboard() {
  const { user } = useSelector((state: RootState) => state.auth);
  const [activeTab, setActiveTab] = useState<Tab>('overview');

  const tabs: { key: Tab; label: string; icon: string }[] = [
    { key: 'overview', label: 'Overview', icon: '📊' },
    { key: 'vendors', label: 'Vendors', icon: '🏪' },
    { key: 'products', label: 'Products', icon: '📦' },
    { key: 'orders', label: 'Orders', icon: '📋' },
  ];

  return (
    <ProtectedRoute allowedRoles={['CONTROL_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Control Admin Dashboard
            </h1>
            <p className="mt-1 text-gray-500">
              Assigned operational management — <Badge variant="warning">Limited Access</Badge>
            </p>
          </div>

          <div className="flex gap-2 border-b border-gray-200 pb-2 overflow-x-auto">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors whitespace-nowrap ${
                  activeTab === tab.key
                    ? 'bg-white text-primary-600 border-b-2 border-primary-600'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Vendors', value: '—', icon: '🏪', color: 'bg-blue-50' },
                { label: 'Products Pending', value: '—', icon: '📦', color: 'bg-amber-50' },
                { label: 'Orders Today', value: '—', icon: '📋', color: 'bg-green-50' },
                { label: 'Open Disputes', value: '—', icon: '⚖️', color: 'bg-red-50' },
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
          )}

          {activeTab === 'vendors' && (
            <Card title="Vendor Management">
              <div className="text-center py-8 text-gray-400">
                <p className="text-4xl mb-2">🏪</p>
                <p className="text-sm">Vendor management module — awaiting permissions.</p>
              </div>
            </Card>
          )}

          {activeTab === 'products' && (
            <Card title="Product Moderation">
              <div className="text-center py-8 text-gray-400">
                <p className="text-4xl mb-2">📦</p>
                <p className="text-sm">Product moderation module — awaiting permissions.</p>
              </div>
            </Card>
          )}

          {activeTab === 'orders' && (
            <Card title="Order Management">
              <div className="text-center py-8 text-gray-400">
                <p className="text-4xl mb-2">📋</p>
                <p className="text-sm">Order management module — awaiting permissions.</p>
              </div>
            </Card>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}