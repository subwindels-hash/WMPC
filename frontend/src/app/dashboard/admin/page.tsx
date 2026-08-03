'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Loading from '@/components/ui/Loading';
import api from '@/lib/api';
import { ROLE_LABELS } from '@/lib/constants';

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
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const [statsRes, usersRes] = await Promise.all([
          api.get('/admin/stats'),
          api.get('/users?limit=10'),
        ]);
        setStats(statsRes.data.data);
        setUsers(usersRes.data.data);
      } catch (err) {
        console.error('Failed to fetch admin data:', err);
      } finally {
        setIsLoading(false);
      }
    }
    fetchData();
  }, []);

  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
            <p className="mt-1 text-gray-500">Platform overview and user management.</p>
          </div>

          {isLoading ? (
            <Loading text="Loading dashboard..." />
          ) : (
            <>
              {/* Stats Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { label: 'Total Users', value: stats?.totalUsers || 0, icon: '👥', color: 'bg-blue-50' },
                  { label: 'Customers', value: stats?.totalCustomers || 0, icon: '🛒', color: 'bg-green-50' },
                  { label: 'Vendors', value: stats?.totalVendors || 0, icon: '🏪', color: 'bg-purple-50' },
                  { label: 'Admins', value: stats?.totalAdmins || 0, icon: '👤', color: 'bg-yellow-50' },
                  { label: 'Active', value: stats?.activeUsers || 0, icon: '✅', color: 'bg-emerald-50' },
                  { label: 'Suspended', value: stats?.suspendedUsers || 0, icon: '⚠️', color: 'bg-red-50' },
                ].map((stat) => (
                  <div key={stat.label} className={`${stat.color} rounded-xl p-4`}>
                    <span className="text-2xl">{stat.icon}</span>
                    <p className="mt-2 text-2xl font-bold text-gray-900">{stat.value}</p>
                    <p className="text-sm text-gray-500">{stat.label}</p>
                  </div>
                ))}
              </div>

              {/* Recent Users Table */}
              <Card title="Recent Users" subtitle="Latest user registrations">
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
                          <td className="py-3 px-2 font-medium">
                            {u.firstName} {u.lastName}
                          </td>
                          <td className="py-3 px-2 text-gray-500">{u.email}</td>
                          <td className="py-3 px-2">
                            <Badge>{ROLE_LABELS[u.roleName] || u.roleName}</Badge>
                          </td>
                          <td className="py-3 px-2">
                            <Badge
                              variant={
                                u.accountStatus === 'ACTIVE' ? 'success' :
                                u.accountStatus === 'SUSPENDED' ? 'danger' :
                                'warning'
                              }
                            >
                              {u.accountStatus}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
