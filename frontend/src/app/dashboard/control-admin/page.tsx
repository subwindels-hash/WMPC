'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import { formatNaira, formatDate } from '@/lib/constants';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';

type Tab = 'overview' | 'vendors' | 'products' | 'orders';

const TABS: Array<{ key: Tab; label: string; icon: string }> = [
  { key: 'overview', label: 'Overview', icon: '📊' },
  { key: 'vendors', label: 'Vendors', icon: '🏪' },
  { key: 'products', label: 'Products', icon: '📦' },
  { key: 'orders', label: 'Orders', icon: '📋' },
];

interface PlatformStats {
  totalUsers: number;
  totalCustomers: number;
  totalVendors: number;
  totalAdmins: number;
  activeUsers: number;
  suspendedUsers: number;
}

interface VendorRow {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  accountStatus: string;
  emailVerified: boolean;
  createdAt: string;
}

interface ProductRow {
  id: number;
  name: string;
  status: string;
  price: string;
  stock: number;
  vendor_id: number;
}

interface OrderRow {
  id: number;
  order_number: string;
  status: string;
  total_amount: string;
  created_at: string;
  customer: { first_name: string; last_name: string } | null;
  vendor: { first_name: string; last_name: string } | null;
}

function sectionError(err: unknown, fallback: string): string {
  const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
  return message || fallback;
}

// CONTROL_ADMIN is the read-only operational role: every panel below is a
// live read against endpoints the role is authorized for (platform stats,
// the user list, the public catalog, the platform order list and the dispute
// queue). There are deliberately no mutation controls — status changes,
// verification and moderation stay with ADMIN/SUPER_ADMIN.
export default function ControlAdminDashboard() {
  const realtimeRevision = useRealtimeRevision('product.', 'inventory.', 'order.', 'payment.', 'user.');
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.replace('#', '') as Tab;
      if (TABS.some((t) => t.key === hash)) return hash;
    }
    return 'overview';
  });

  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [statsError, setStatsError] = useState('');
  const [openDisputes, setOpenDisputes] = useState<number | null>(null);
  const [ordersToday, setOrdersToday] = useState<number | null>(null);

  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [vendorsState, setVendorsState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [vendorsError, setVendorsError] = useState('');

  const [products, setProducts] = useState<ProductRow[]>([]);
  const [productsState, setProductsState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [productsError, setProductsError] = useState('');
  const [productSearch, setProductSearch] = useState('');

  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [ordersState, setOrdersState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [ordersError, setOrdersError] = useState('');

  const loadedTabs = useRef<Set<Tab>>(new Set());

  // Sidebar links target #vendors / #products / #orders on this page; keep
  // the tab in sync when the hash changes without a full navigation.
  useEffect(() => {
    const onHash = () => {
      const hash = window.location.hash.replace('#', '') as Tab;
      if (TABS.some((t) => t.key === hash)) setActiveTab(hash);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const selectTab = (tab: Tab) => {
    setActiveTab(tab);
    window.history.replaceState(null, '', `#${tab}`);
  };

  const loadOverview = useCallback(async () => {
    setStatsError('');
    const [statsRes, disputesRes, ordersRes] = await Promise.allSettled([
      api.get('/admin/stats'),
      api.get('/disputes'),
      api.get('/orders', { params: { limit: 100 } }),
    ]);
    if (statsRes.status === 'fulfilled') {
      setStats(statsRes.value.data?.data ?? null);
    } else {
      setStats(null);
      setStatsError(sectionError(statsRes.reason, 'Platform statistics could not be loaded.'));
    }
    if (disputesRes.status === 'fulfilled' && Array.isArray(disputesRes.value.data?.data)) {
      const disputes = disputesRes.value.data.data as Array<{ status: string }>;
      setOpenDisputes(disputes.filter((d) => !['RESOLVED', 'CLOSED'].includes(d.status)).length);
    }
    if (ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value.data?.data)) {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const rows = ordersRes.value.data.data as Array<{ created_at: string }>;
      setOrdersToday(rows.filter((o) => new Date(o.created_at) >= startOfDay).length);
      // The orders tab reuses this fetch instead of loading twice on mount.
      setOrders(rows as OrderRow[]);
      if (loadedTabs.current) loadedTabs.current.add('orders');
      setOrdersState('idle');
    }
  }, []);

  const loadVendors = useCallback(async () => {
    setVendorsState('loading');
    setVendorsError('');
    try {
      const res = await api.get('/users', { params: { roleName: 'VENDOR', limit: 50 } });
      setVendors(Array.isArray(res.data?.data) ? res.data.data : []);
      setVendorsState('idle');
    } catch (err) {
      setVendorsState('error');
      setVendorsError(sectionError(err, 'The vendor list could not be loaded.'));
    }
  }, []);

  const loadProducts = useCallback(async (search: string) => {
    setProductsState('loading');
    setProductsError('');
    try {
      // Admin overview spans every department (food + services included).
      const res = await api.get('/products', { params: { limit: 50, department: 'all', ...(search.trim() ? { search: search.trim() } : {}) } });
      setProducts(Array.isArray(res.data?.data) ? res.data.data : []);
      setProductsState('idle');
    } catch (err) {
      setProductsState('error');
      setProductsError(sectionError(err, 'The product catalog could not be loaded.'));
    }
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdersState('loading');
    setOrdersError('');
    try {
      const res = await api.get('/orders', { params: { limit: 50 } });
      setOrders(Array.isArray(res.data?.data) ? res.data.data : []);
      setOrdersState('idle');
    } catch (err) {
      setOrdersState('error');
      setOrdersError(sectionError(err, 'The order list could not be loaded.'));
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (realtimeRevision === 0) return;
    void loadOverview();
    if (loadedTabs.current.has('vendors')) void loadVendors();
    if (loadedTabs.current.has('products')) void loadProducts(productSearch);
    if (loadedTabs.current.has('orders')) void loadOrders();
  }, [realtimeRevision, loadOverview, loadVendors, loadProducts, loadOrders, productSearch]);

  // Lazy-load each tab's data the first time it is opened.
  useEffect(() => {
    if (loadedTabs.current.has(activeTab)) return;
    if (activeTab === 'vendors') {
      loadedTabs.current.add('vendors');
      void loadVendors();
    } else if (activeTab === 'products') {
      loadedTabs.current.add('products');
      void loadProducts('');
    } else if (activeTab === 'orders' && orders.length === 0 && ordersState === 'idle') {
      loadedTabs.current.add('orders');
      void loadOrders();
    }
  }, [activeTab, loadVendors, loadProducts, loadOrders, orders.length, ordersState]);

  const statValue = (value: number | null | undefined) => (value === null || value === undefined ? '—' : String(value));

  return (
    <ProtectedRoute allowedRoles={['CONTROL_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Control Admin Dashboard</h1>
            <p className="mt-1 text-gray-500">
              Assigned operational management — <Badge variant="warning">Read-only access</Badge>
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Live operational oversight of vendors, products and orders. Account changes, moderation and financial
              actions remain with Admin and Super Admin.
            </p>
          </div>

          <div className="flex gap-2 border-b border-gray-200 pb-2 overflow-x-auto" role="tablist" aria-label="Control admin sections">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                role="tab"
                aria-selected={activeTab === tab.key}
                onClick={() => selectTab(tab.key)}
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
            <div className="space-y-4">
              {statsError && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {statsError}{' '}
                  <button type="button" onClick={() => void loadOverview()} className="font-semibold underline">Retry</button>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Vendors', value: statValue(stats?.totalVendors), icon: '🏪', color: 'bg-blue-50', tab: 'vendors' as Tab },
                  { label: 'Customers', value: statValue(stats?.totalCustomers), icon: '🛒', color: 'bg-emerald-50', tab: null },
                  { label: 'Orders Today (recent 100)', value: statValue(ordersToday), icon: '📋', color: 'bg-green-50', tab: 'orders' as Tab },
                  { label: 'Open Disputes', value: statValue(openDisputes), icon: '⚖️', color: 'bg-red-50', tab: null },
                  { label: 'Total Users', value: statValue(stats?.totalUsers), icon: '👥', color: 'bg-indigo-50', tab: null },
                  { label: 'Active Users', value: statValue(stats?.activeUsers), icon: '✅', color: 'bg-teal-50', tab: null },
                  { label: 'Suspended Users', value: statValue(stats?.suspendedUsers), icon: '⛔', color: 'bg-amber-50', tab: null },
                  { label: 'Admins', value: statValue(stats?.totalAdmins), icon: '🛡️', color: 'bg-slate-50', tab: null },
                ].map((stat) => (
                  <Card key={stat.label} className={`${stat.color} border-0`}>
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{stat.icon}</span>
                      <div>
                        <p className="text-sm text-gray-500">{stat.label}</p>
                        <p className="text-xl font-bold text-gray-900">{stat.value}</p>
                        {stat.tab && (
                          <button type="button" onClick={() => selectTab(stat.tab as Tab)} className="text-xs font-semibold text-primary-700 hover:underline">
                            View →
                          </button>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
              <div className="flex justify-end">
                <Button variant="secondary" size="sm" onClick={() => void loadOverview()}>Refresh overview</Button>
              </div>
            </div>
          )}

          {activeTab === 'vendors' && (
            <Card title="Vendor oversight" subtitle="Read-only — verification and account status changes are handled by Admin">
              {vendorsState === 'loading' && <div className="h-24 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />}
              {vendorsState === 'error' && (
                <p role="alert" className="text-sm text-red-700">
                  {vendorsError}{' '}
                  <button type="button" onClick={() => void loadVendors()} className="font-semibold underline">Retry</button>
                </p>
              )}
              {vendorsState === 'idle' && vendors.length === 0 && <p className="text-sm text-gray-500">No vendor accounts found.</p>}
              {vendors.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-left text-gray-500">
                        <th className="py-2 pr-3">Vendor</th><th className="py-2 pr-3">Email</th><th className="py-2 pr-3">Status</th><th className="py-2">Joined</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vendors.map((v) => (
                        <tr key={v.id} className="border-b border-gray-100">
                          <td className="py-2 pr-3 font-medium">{v.firstName} {v.lastName}</td>
                          <td className="py-2 pr-3 text-gray-500">{v.email}{v.emailVerified ? '' : ' (unverified)'}</td>
                          <td className="py-2 pr-3">
                            <Badge variant={v.accountStatus === 'ACTIVE' ? 'success' : 'danger'}>{v.accountStatus}</Badge>
                          </td>
                          <td className="py-2 text-gray-500">{formatDate(v.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {activeTab === 'products' && (
            <Card title="Product oversight" subtitle="Live catalog view — moderation actions are handled by Admin">
              <form
                className="mb-3 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadProducts(productSearch);
                }}
              >
                <input
                  type="search"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search products…"
                  className="w-full sm:w-80 rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  aria-label="Search products"
                />
                <Button type="submit" size="sm">Search</Button>
              </form>
              {productsState === 'loading' && <div className="h-24 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />}
              {productsState === 'error' && (
                <p role="alert" className="text-sm text-red-700">
                  {productsError}{' '}
                  <button type="button" onClick={() => void loadProducts(productSearch)} className="font-semibold underline">Retry</button>
                </p>
              )}
              {productsState === 'idle' && products.length === 0 && <p className="text-sm text-gray-500">No products match.</p>}
              {products.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-left text-gray-500">
                        <th className="py-2 pr-3">Product</th><th className="py-2 pr-3">Vendor #</th><th className="py-2 pr-3">Price</th><th className="py-2 pr-3">Stock</th><th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {products.map((p) => (
                        <tr key={p.id} className="border-b border-gray-100">
                          <td className="py-2 pr-3 font-medium">{p.name}</td>
                          <td className="py-2 pr-3 text-gray-500">{p.vendor_id}</td>
                          <td className="py-2 pr-3">{formatNaira(Number(p.price))}</td>
                          <td className="py-2 pr-3">{p.stock}</td>
                          <td className="py-2"><Badge>{p.status}</Badge></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {activeTab === 'orders' && (
            <Card title="Order oversight" subtitle="Read-only platform order list — status changes are handled by vendors and Admin">
              {ordersState === 'loading' && <div className="h-24 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />}
              {ordersState === 'error' && (
                <p role="alert" className="text-sm text-red-700">
                  {ordersError}{' '}
                  <button type="button" onClick={() => void loadOrders()} className="font-semibold underline">Retry</button>
                </p>
              )}
              {ordersState !== 'loading' && orders.length === 0 && !ordersError && <p className="text-sm text-gray-500">No orders yet.</p>}
              {orders.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 text-left text-gray-500">
                        <th className="py-2 pr-3">Order</th><th className="py-2 pr-3">Customer</th><th className="py-2 pr-3">Vendor</th><th className="py-2 pr-3">Total</th><th className="py-2 pr-3">Status</th><th className="py-2">Placed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((o) => (
                        <tr key={o.id} className="border-b border-gray-100">
                          <td className="py-2 pr-3 font-medium font-mono text-xs">{o.order_number}</td>
                          <td className="py-2 pr-3 text-gray-600">{o.customer ? `${o.customer.first_name} ${o.customer.last_name}` : '—'}</td>
                          <td className="py-2 pr-3 text-gray-600">{o.vendor ? `${o.vendor.first_name} ${o.vendor.last_name}` : '—'}</td>
                          <td className="py-2 pr-3">{formatNaira(Number(o.total_amount))}</td>
                          <td className="py-2 pr-3"><Badge>{o.status}</Badge></td>
                          <td className="py-2 text-gray-500">{formatDate(o.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
