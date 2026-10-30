'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Loading from '@/components/ui/Loading';
import api from '@/lib/api';
import { ROLE_LABELS } from '@/lib/constants';
import dynamic from 'next/dynamic';

// Tab panels are loaded on demand. Only the selected tab is ever rendered, so
// bundling all five into the route's initial JS meant every admin paid for the
// fraud dashboard's charts, the escrow ledger and the commission report before
// seeing a single platform statistic. Each panel keeps its own real data
// fetching; the placeholder only covers the chunk download.
const tabLoading = (label: string) => {
  function TabSkeleton() {
    return (
      <div className="space-y-3" role="status" aria-label={`Loading ${label}`}>
        <div className="h-24 animate-pulse rounded-xl bg-gray-100" />
        <div className="h-64 animate-pulse rounded-xl bg-gray-100" />
        <span className="sr-only">Loading {label}</span>
      </div>
    );
  }
  TabSkeleton.displayName = `TabSkeleton(${label})`;
  return TabSkeleton;
};
const EscrowLedger = dynamic(() => import('@/components/escrow/EscrowLedger'), { ssr: false, loading: tabLoading('escrow ledger') });
const FraudReviewQueue = dynamic(() => import('@/components/fraud/FraudReviewQueue'), { ssr: false, loading: tabLoading('fraud review queue') });
const FraudDashboard = dynamic(() => import('@/components/fraud/FraudDashboard'), { ssr: false, loading: tabLoading('fraud monitoring') });
const AdminCommissionReport = dynamic(() => import('@/components/commission/AdminCommissionReport'), { ssr: false, loading: tabLoading('commission report') });
const FinancialOverview = dynamic(() => import('@/components/storefront/FinancialOverview'), { ssr: false, loading: tabLoading('financial overview') });
const LocationSystemControls = dynamic(() => import('@/components/storefront/LocationSystemControls'), { ssr: false, loading: tabLoading('location controls') });

type Tab = 'overview' | 'financials' | 'escrow' | 'fraud' | 'commissions';

interface PlatformStats {
  totalUsers: number;
  totalCustomers: number;
  totalVendors: number;
  totalAdmins: number;
  activeUsers: number;
  suspendedUsers: number;
}

interface UserRow {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  roleName: string;
  accountStatus: string;
}

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.replace('#', '') as Tab;
      if (['overview', 'financials', 'escrow', 'fraud', 'commissions'].includes(hash)) return hash;
    }
    return 'overview';
  });
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statsError, setStatsError] = useState('');
  const [usersError, setUsersError] = useState('');

  // Sidebar entries link to /dashboard/admin#escrow|#fraud|#commissions|#overview.
  // The initial hash is read above; this keeps the tab in sync when a link is
  // clicked while already on the page (previously nothing happened).
  useEffect(() => {
    const onHash = () => {
      const hash = window.location.hash.replace('#', '') as Tab;
      if (['overview', 'financials', 'escrow', 'fraud', 'commissions'].includes(hash)) setActiveTab(hash);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const selectTab = (tab: Tab) => {
    setActiveTab(tab);
    window.history.replaceState(null, '', `#${tab}`);
  };

  async function fetchData() {
    setIsLoading(true);
    setStatsError('');
    setUsersError('');
    // Settled independently: one failing request must not blank the other
    // panel or present fabricated zeroes as real platform totals.
    const [statsRes, usersRes] = await Promise.allSettled([
      api.get('/admin/stats'),
      api.get('/users?limit=10'),
    ]);
    if (statsRes.status === 'fulfilled') {
      setStats(statsRes.value.data.data);
    } else {
      setStats(null);
      setStatsError('Platform statistics could not be loaded.');
    }
    if (usersRes.status === 'fulfilled') {
      setUsers(Array.isArray(usersRes.value.data.data) ? usersRes.value.data.data : []);
    } else {
      setUsers([]);
      setUsersError('The recent user list could not be loaded.');
    }
    setIsLoading(false);
  }

  useEffect(() => {
    void fetchData();
  }, []);

  const tabs: { key: Tab; label: string; icon: string }[] = [
    { key: 'overview', label: 'Overview', icon: '📊' },
    { key: 'financials', label: 'Financials', icon: '💰' },
    { key: 'escrow', label: 'Escrow', icon: '🔒' },
    { key: 'fraud', label: 'Fraud', icon: '🛡️' },
    { key: 'commissions', label: 'Commissions', icon: '🧾' },
  ];

  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
            <p className="mt-1 text-gray-500">Platform overview, escrow management & fraud monitoring.</p>
          </div>

          {/* Tabs */}
          <div className="flex gap-2 border-b border-gray-200 pb-0 overflow-x-auto" role="tablist" aria-label="Admin dashboard sections">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                role="tab"
                aria-selected={activeTab === tab.key}
                onClick={() => selectTab(tab.key)}
                className={`px-4 py-2 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                  activeTab === tab.key
                    ? 'border-primary-600 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          {activeTab === 'overview' && (
            isLoading ? <Loading text="Loading dashboard..." /> : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {statsError && (
                    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:col-span-2 lg:col-span-3">
                      {statsError}{' '}
                      <button type="button" onClick={() => void fetchData()} className="font-semibold underline">Retry</button>
                    </div>
                  )}
                  {[
                    { label: 'Total Users', value: stats ? stats.totalUsers : '—', icon: '👥', color: 'bg-blue-50' },
                    { label: 'Customers', value: stats ? stats.totalCustomers : '—', icon: '🛒', color: 'bg-green-50' },
                    { label: 'Vendors', value: stats ? stats.totalVendors : '—', icon: '🏪', color: 'bg-[#E5E7EB]' },
                    { label: 'Admins', value: stats ? stats.totalAdmins : '—', icon: '👤', color: 'bg-yellow-50' },
                    { label: 'Active', value: stats ? stats.activeUsers : '—', icon: '✅', color: 'bg-emerald-50' },
                    { label: 'Suspended', value: stats ? stats.suspendedUsers : '—', icon: '⚠️', color: 'bg-red-50' },
                  ].map((stat) => (
                    <div key={stat.label} className={`${stat.color} rounded-xl p-4`}>
                      <span className="text-2xl">{stat.icon}</span>
                      <p className="mt-2 text-2xl font-bold text-gray-900">{stat.value}</p>
                      <p className="text-sm text-gray-500">{stat.label}</p>
                    </div>
                  ))}
                </div>

                <Card title="Recent Users" subtitle="Latest user registrations">
                  {usersError ? (
                    <p role="alert" className="text-sm text-red-700">
                      {usersError}{' '}
                      <button type="button" onClick={() => void fetchData()} className="font-semibold underline">Retry</button>
                    </p>
                  ) : users.length === 0 ? (
                    <p className="text-sm text-gray-500">No users registered yet.</p>
                  ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-200">
                          <th className="text-left py-3 px-2 font-medium text-gray-500">Name</th>
                          <th className="text-left py-3 px-2 font-medium text-gray-500">Email</th>
                          <th className="text-left py-3 px-2 font-medium text-gray-500">Role</th>
                          <th className="text-left py-3 px-2 font-medium text-gray-500">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {users.map((u) => (
                          <tr key={u.id} className="border-b border-gray-100 hover:bg-gray-50">
                            <td className="py-3 px-2 font-medium">{u.firstName} {u.lastName}</td>
                            <td className="py-3 px-2 text-gray-500">{u.email}</td>
                            <td className="py-3 px-2"><Badge>{ROLE_LABELS[u.roleName] || u.roleName}</Badge></td>
                            <td className="py-3 px-2">
                              <Badge variant={u.accountStatus === 'ACTIVE' ? 'success' : u.accountStatus === 'SUSPENDED' ? 'danger' : 'warning'}>
                                {u.accountStatus}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  )}
                </Card>
              </>
            )
          )}

          {activeTab === 'escrow' && <EscrowLedger />}
          {activeTab === 'fraud' && (
            <div className="space-y-6">
              <FraudDashboard />
              <FraudReviewQueue />
            </div>
          )}
          {activeTab === 'commissions' && <AdminCommissionReport />}

          {activeTab === 'financials' && (
            <div className="space-y-6">
              <FinancialOverview />
              <LocationSystemControls />
            </div>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
