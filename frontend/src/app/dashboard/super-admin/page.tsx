'use client';

import { useEffect, useState, FormEvent } from 'react';
import Link from 'next/link';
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
import ContentManager from '@/components/storefront/ContentManager';

interface AdminRow {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  roleName: string;
  accountStatus: string;
}


interface ConfigurationSummaryData {
  summary: {
    total: number;
    ready: number;
    incomplete: number;
    disabled: number;
    storedUnusable: number;
    environmentOnly: number;
    unavailable: string[];
  };
  vault: { keyConfigured: boolean; keySource: string | null };
  integrations: Array<{ id: string; label: string; state: string }>;
}

/**
 * The dashboard's configuration card: enough to answer "is anything broken?"
 * without leaving the page, and a link into the screen that fixes it. A failure
 * here must never take down the admin table above, so it degrades to a plain
 * message rather than throwing.
 */
function ConfigurationSummary() {
  const [data, setData] = useState<ConfigurationSummaryData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get('/super-admin/configuration')
      .then((res) => {
        if (!active) return;
        const payload = res.data?.data as ConfigurationSummaryData | null;
        // Require the documented summary shape; a degraded payload shows the
        // honest "could not be loaded" state instead of crashing the card.
        if (payload && typeof payload === 'object' && !Array.isArray(payload)
          && Array.isArray(payload.integrations) && payload.vault && payload.summary) {
          setData(payload);
        } else {
          setFailed(true);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const needsAttention = data
    ? data.integrations.filter((i) => i.state === 'stored_unusable' || i.state === 'incomplete')
    : [];

  return (
    <Card title="Configuration" subtitle="API integrations and platform-wide settings">
      {failed && (
        <p className="text-sm text-gray-500">
          Configuration status could not be loaded.{' '}
          <Link href="/dashboard/super-admin/configuration" className="font-medium text-primary-700 hover:underline">
            Open Configuration
          </Link>
        </p>
      )}

      {!failed && !data && <p className="text-sm text-gray-400">Checking integrations…</p>}

      {data && (
        <div className="space-y-3">
          {!data.vault.keyConfigured && (
            <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              No vault master key is configured — API credentials cannot be stored or read.
            </p>
          )}
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge variant="success">{data.summary.ready} ready</Badge>
            <Badge variant="warning">{data.summary.incomplete} not configured</Badge>
            <Badge variant="default">{data.summary.disabled} switched off</Badge>
            <Badge variant={data.summary.storedUnusable ? 'danger' : 'default'}>{data.summary.storedUnusable} unreadable</Badge>
            <Badge variant="info">{data.summary.environmentOnly} set by deployment</Badge>
          </div>
          {needsAttention.length > 0 ? (
            <div className="text-sm text-gray-600">
              <p className="font-medium text-gray-900">Needs attention</p>
              <ul className="mt-1 list-disc pl-5">
                {needsAttention.slice(0, 6).map((integration) => (
                  <li key={integration.id}>
                    {integration.label}
                    {integration.state === 'stored_unusable' ? ' — a credential cannot be decrypted' : ' — not configured'}
                  </li>
                ))}
              </ul>
              {needsAttention.length > 6 && <p className="mt-1 text-xs text-gray-400">and {needsAttention.length - 6} more…</p>}
            </div>
          ) : (
            <p className="text-sm text-gray-600">Every registered API has what it needs.</p>
          )}
          <Link
            href="/dashboard/super-admin/configuration"
            className="inline-block text-sm font-medium text-primary-700 hover:underline"
          >
            Open Configuration →
          </Link>
        </div>
      )}
    </Card>
  );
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
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    fetchAdmins();
  }, []);

  async function fetchAdmins() {
    setIsLoading(true);
    try {
      const res = await api.get('/admin/accounts');
      setAdmins(Array.isArray(res.data.data) ? res.data.data : []);
    } catch (err: any) {
      // Console-only logging left an empty table that looked like "no admins".
      setMessage({ type: 'error', text: err?.response?.data?.error?.message || 'Admin accounts could not be loaded.' });
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCreateAdmin(e: FormEvent) {
    e.preventDefault();
    if (creating) return;
    setMessage(null);
    setCreating(true);
    try {
      await api.post('/admin/accounts', createForm);
      setMessage({ type: 'success', text: 'Admin account created successfully!' });
      setShowCreateForm(false);
      setCreateForm({ email: '', password: '', firstName: '', lastName: '', roleName: 'ADMIN' });
      fetchAdmins();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.response?.data?.error?.message || 'Failed to create admin' });
    } finally {
      setCreating(false);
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

          <Card title="Marketplace categories" subtitle="Manage departments, subcategories, icons and visibility">
            <p className="text-sm text-gray-600">Organize the product catalog while keeping existing products and category links intact.</p>
            <Link href="/dashboard/super-admin/categories" className="mt-3 inline-block text-sm font-semibold text-primary-700 hover:underline">Open category management →</Link>
          </Card>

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
                <Button type="submit" className="w-full" disabled={creating} isLoading={creating}>Create Account</Button>
              </form>
            </Card>
          )}

          {/* Admin Accounts Table */}
          <div id="admins" className="scroll-mt-24">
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
                {admins.length === 0 && <p className="py-6 text-center text-sm text-gray-500">No admin accounts found.</p>}
              </div>
            )}
          </Card>
          </div>

          {/* Session 4 — Financial overview (Steps 34–35) */}
          <FinancialOverview />

          {/* Session 4 — Multi-homepage template switching (Step 27) */}
          <HomepageManager />

          {/* Content — create/edit/save/publish pages & posts without leaving the dashboard */}
          <ContentManager />

          {/* Session 4 — Location system controls (Steps 34–35, Session 10 seam) */}
          <LocationSystemControls />

          {/* Configuration — live API + settings summary (full screen at /dashboard/super-admin/configuration) */}
          <ConfigurationSummary />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
