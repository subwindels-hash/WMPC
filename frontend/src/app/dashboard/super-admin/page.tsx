'use client';

import { useEffect, useState, FormEvent } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Loading from '@/components/ui/Loading';
import Alert from '@/components/ui/Alert';
import api from '@/lib/api';
import { ROLE_LABELS } from '@/lib/constants';
import FinancialOverview from '@/components/storefront/FinancialOverview';
import LocationSystemControls from '@/components/storefront/LocationSystemControls';
import HomepageManager from '@/components/storefront/HomepageManager';

interface AdminRow {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  roleName: string;
  accountStatus: string;
}

export default function SuperAdminDashboard() {
  const [admins, setAdmins] = useState<AdminRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(true);
  const [createForm, setCreateForm] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    roleName: 'ADMIN' as 'ADMIN' | 'SUPER_ADMIN' | 'CONTROL_ADMIN',
  });
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetchAdmins();
  }, []);

  async function fetchAdmins() {
    setIsLoading(true);
    try {
      const res = await api.get('/admin/accounts');
      setAdmins(res.data.data);
    } catch (err) {
      console.error('Failed to fetch admins:', err);
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCreateAdmin(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    try {
      await api.post('/admin/accounts', createForm);
      setMessage({ type: 'success', text: 'Admin account created successfully!' });
      setShowCreateForm(false);
      setCreateForm({ email: '', password: '', firstName: '', lastName: '', roleName: 'ADMIN' });
      fetchAdmins();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.error?.message || 'Failed to create admin' });
    }
  }

  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Super Admin Dashboard</h1>
              <p className="mt-1 text-gray-500">Platform governance and admin management.</p>
            </div>
            <Button onClick={() => setShowCreateForm(!showCreateForm)}>
              {showCreateForm ? 'Cancel' : '+ Create Admin'}
            </Button>
          </div>

          {message && (
            <Alert
              variant={message.type === 'success' ? 'success' : 'error'}
              onClose={() => setMessage(null)}
            >
              {message.text}
            </Alert>
          )}

          {/* Create Admin Form */}
          {showCreateForm && (
            <Card title="Create Admin Account">
              <form onSubmit={handleCreateAdmin} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    id="admin-firstName"
                    label="First name"
                    value={createForm.firstName}
                    onChange={(e) => setCreateForm((p) => ({ ...p, firstName: e.target.value }))}
                    required
                  />
                  <Input
                    id="admin-lastName"
                    label="Last name"
                    value={createForm.lastName}
                    onChange={(e) => setCreateForm((p) => ({ ...p, lastName: e.target.value }))}
                    required
                  />
                </div>
                <Input
                  id="admin-email"
                  label="Email"
                  type="email"
                  value={createForm.email}
                  onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))}
                  required
                />
                <Input
                  id="admin-password"
                  label="Password"
                  type="password"
                  value={createForm.password}
                  onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))}
                  required
                  minLength={8}
                />
                <div>
                  <label htmlFor="role" className="block text-sm font-medium text-gray-700 mb-2">Role</label>
                  <select id="role"
                    value={createForm.roleName}
                    onChange={(e) => setCreateForm((p) => ({ ...p, roleName: e.target.value as any }))}
                    className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  >
                    <option value="ADMIN">Admin</option>
                    <option value="SUPER_ADMIN">Super Admin</option>
                    <option value="CONTROL_ADMIN">Control Admin</option>
                  </select>
                </div>
                <Button type="submit" className="w-full">Create Account</Button>
              </form>
            </Card>
          )}

          {/* Admin Accounts Table */}
          <Card title="Admin Accounts" subtitle="Manage platform administrators">
            {isLoading ? (
              <Loading text="Loading..." />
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
                    {admins.map((a) => (
                      <tr key={a.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-2 font-medium">
                          {a.firstName} {a.lastName}
                        </td>
                        <td className="py-3 px-2 text-gray-500">{a.email}</td>
                        <td className="py-3 px-2">
                          <Badge variant={a.roleName === 'SUPER_ADMIN' ? 'info' : 'default'}>
                            {ROLE_LABELS[a.roleName] || a.roleName}
                          </Badge>
                        </td>
                        <td className="py-3 px-2">
                          <Badge variant={a.accountStatus === 'ACTIVE' ? 'success' : 'danger'}>
                            {a.accountStatus}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Session 4 — Financial overview (Steps 34–35) */}
          <FinancialOverview />

          {/* Session 4 — Multi-homepage template switching (Step 27) */}
          <HomepageManager />

          {/* Session 4 — Location system controls (Steps 34–35, Session 10 seam) */}
          <LocationSystemControls />

          {/* Global Settings Placeholder */}
          <Card title="Global Settings" subtitle="Platform-wide configuration">
            <p className="text-sm text-gray-500">
              Commission rates, feature flags, location management, and payment gateway configuration
              will be configured here. These features are built in Sessions 2–10.
            </p>
          </Card>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
