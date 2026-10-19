'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira, formatDate } from '@/lib/constants';

// Real shipment statuses and the transitions the backend accepts
// (shipment.service VALID_TRANSITIONS). The server re-validates every move.
type ShipmentStatus = 'PENDING' | 'ASSIGNED' | 'PICKED_UP' | 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'FAILED' | 'CANCELLED';

const NEXT_STATUSES: Record<ShipmentStatus, ShipmentStatus[]> = {
  PENDING: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT'],
  IN_TRANSIT: ['OUT_FOR_DELIVERY', 'FAILED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED'],
  DELIVERED: [],
  FAILED: ['ASSIGNED', 'CANCELLED'],
  CANCELLED: [],
};

const STATUS_FLOW: Array<{ status: ShipmentStatus; label: string; icon: string }> = [
  { status: 'ASSIGNED', label: 'Assigned', icon: '📋' },
  { status: 'PICKED_UP', label: 'Picked Up', icon: '📦' },
  { status: 'IN_TRANSIT', label: 'In Transit', icon: '🚚' },
  { status: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', icon: '🏁' },
  { status: 'DELIVERED', label: 'Delivered', icon: '🎉' },
];

const ACTION_LABELS: Record<ShipmentStatus, string> = {
  PENDING: 'Mark pending',
  ASSIGNED: 'Accept job',
  PICKED_UP: 'Confirm pickup',
  IN_TRANSIT: 'Start transit',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Confirm delivered',
  FAILED: 'Report failed delivery',
  CANCELLED: 'Cancel shipment',
};

interface DeliveryJob {
  id: number;
  order_id: number;
  status: ShipmentStatus;
  tracking_number: string;
  pickup_address: string | null;
  delivery_address: unknown;
  delivered_at: string | null;
  created_at: string;
  order: {
    id: number;
    order_number: string;
    items: Array<{ product_name: string; quantity: number }>;
    customer: { id: number; first_name: string; last_name: string; phone: string | null } | null;
  } | null;
}

interface WalletSummary {
  balance: string;
  pendingBalance: string;
  availableBalance: number;
  currency: string;
  isFrozen: boolean;
}

function formatAddress(value: unknown): string {
  if (!value) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    const parts = Object.values(value as Record<string, unknown>).filter((v) => typeof v === 'string' && v.trim());
    return parts.length ? parts.join(', ') : '—';
  }
  return String(value);
}

function isToday(iso: string | null): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

export default function DeliveryDashboard() {
  const { user } = useSelector((state: RootState) => state.auth);
  const [activeTab, setActiveTab] = useState<'active' | 'history'>('active');
  const [jobs, setJobs] = useState<DeliveryJob[]>([]);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [proofUrls, setProofUrls] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const [jobsRes, walletRes] = await Promise.allSettled([
      api.get('/shipments/driver/jobs', { params: { limit: 100 } }),
      api.get('/wallet'),
    ]);
    if (jobsRes.status === 'fulfilled') {
      setJobs(Array.isArray(jobsRes.value.data?.data) ? jobsRes.value.data.data : []);
    } else {
      setError('Your delivery jobs could not be loaded. Check your connection and retry.');
    }
    if (walletRes.status === 'fulfilled') {
      setWallet(walletRes.value.data?.data ?? null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function advance(job: DeliveryJob, status: ShipmentStatus) {
    if (busyId !== null) return;
    // Attach proof of delivery first when the courier provided a photo URL.
    const proofUrl = (proofUrls[job.id] ?? '').trim();
    setBusyId(job.id);
    try {
      if (status === 'DELIVERED' && proofUrl) {
        await api.post(`/shipments/${job.id}/proof`, { imageUrl: proofUrl });
      }
      await api.put(`/shipments/${job.id}/status`, { status });
      toast.success(`Shipment ${job.tracking_number} → ${status.replace(/_/g, ' ')}`);
      setProofUrls((prev) => ({ ...prev, [job.id]: '' }));
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Status update was not saved');
    } finally {
      setBusyId(null);
    }
  }

  const activeJobs = useMemo(
    () => jobs.filter((j) => !['DELIVERED', 'CANCELLED'].includes(j.status)),
    [jobs],
  );
  const historyJobs = useMemo(
    () => jobs.filter((j) => ['DELIVERED', 'CANCELLED'].includes(j.status)),
    [jobs],
  );
  const visibleJobs = activeTab === 'active' ? activeJobs : historyJobs;
  const completedToday = useMemo(
    () => jobs.filter((j) => j.status === 'DELIVERED' && isToday(j.delivered_at ?? j.created_at)).length,
    [jobs],
  );
  const needsAttention = useMemo(() => jobs.filter((j) => j.status === 'FAILED').length, [jobs]);

  return (
    <ProtectedRoute allowedRoles={['DELIVERY']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Delivery Dashboard{user?.firstName ? `, ${user.firstName}` : ''}! 🚚
              </h1>
              <p className="mt-1 text-gray-500">Your assigned shipments, delivery progress and wallet.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void load()} disabled={loading}>
              {loading ? 'Refreshing…' : 'Refresh jobs'}
            </Button>
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}{' '}
              <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
            </div>
          )}

          {/* Status steps visualization — the real shipment lifecycle */}
          <Card title="Delivery Status Flow">
            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              {STATUS_FLOW.map((step, i) => (
                <div key={step.status} className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                    <span>{step.icon}</span>
                    <span>{step.label}</span>
                  </div>
                  {i < STATUS_FLOW.length - 1 && <span className="text-gray-300">→</span>}
                </div>
              ))}
            </div>
          </Card>

          {/* Stats — all derived from the loaded jobs and wallet */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Active Deliveries', value: loading ? '…' : String(activeJobs.length), icon: '🚚', color: 'bg-blue-50' },
              { label: 'Completed Today', value: loading ? '…' : String(completedToday), icon: '✅', color: 'bg-green-50' },
              { label: 'Needs Attention (Failed)', value: loading ? '…' : String(needsAttention), icon: '⚠️', color: 'bg-yellow-50' },
              { label: 'Wallet Balance', value: wallet ? formatNaira(Number(wallet.availableBalance)) : '—', icon: '💰', color: 'bg-primary-50' },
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

          {/* Jobs */}
          <div id="jobs" className="space-y-4">
            <div className="flex gap-2 border-b border-gray-200 overflow-x-auto" role="tablist" aria-label="Delivery jobs">
              {([
                { key: 'active' as const, label: `Active (${activeJobs.length})` },
                { key: 'history' as const, label: `History (${historyJobs.length})` },
              ]).map((tab) => (
                <button
                  key={tab.key}
                  role="tab"
                  aria-selected={activeTab === tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-4 py-2 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                    activeTab === tab.key
                      ? 'border-primary-600 text-primary-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <Card title={activeTab === 'active' ? 'Active Deliveries' : 'Delivery History'}>
              {loading ? (
                <div className="h-24 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />
              ) : visibleJobs.length === 0 ? (
                <div className="text-center py-8 text-gray-400">
                  <p className="text-4xl mb-2">📭</p>
                  <p className="text-sm">
                    {activeTab === 'active'
                      ? 'No active deliveries assigned to you.'
                      : 'No completed or cancelled deliveries yet.'}
                  </p>
                  {activeTab === 'active' && (
                    <p className="text-xs mt-1 text-gray-400">
                      New jobs assigned by dispatch will appear here automatically after a refresh.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleJobs.map((job) => (
                    <div key={job.id} className="p-4 border border-gray-200 rounded-lg">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2">
                          <Badge variant={job.status === 'DELIVERED' ? 'success' : job.status === 'FAILED' || job.status === 'CANCELLED' ? 'danger' : 'info'}>
                            {job.status.replace(/_/g, ' ')}
                          </Badge>
                          <span className="text-xs font-mono text-gray-500">{job.tracking_number}</span>
                        </div>
                        <span className="text-xs text-gray-400">{formatDate(job.created_at)}</span>
                      </div>
                      <p className="text-sm text-gray-600">
                        📍 {job.pickup_address || 'Pickup as arranged'} → {formatAddress(job.delivery_address)}
                      </p>
                      {job.order && (
                        <p className="mt-1 text-xs text-gray-500">
                          Order {job.order.order_number}
                          {job.order.customer
                            ? ` · ${job.order.customer.first_name} ${job.order.customer.last_name}${job.order.customer.phone ? ` · ${job.order.customer.phone}` : ''}`
                            : ''}
                          {job.order.items?.length
                            ? ` · ${job.order.items.map((i) => `${i.quantity}× ${i.product_name}`).join(', ')}`
                            : ''}
                        </p>
                      )}
                      {NEXT_STATUSES[job.status].length > 0 && (
                        <div className="mt-3 space-y-2">
                          {NEXT_STATUSES[job.status].includes('DELIVERED') && (
                            <input
                              type="url"
                              value={proofUrls[job.id] ?? ''}
                              onChange={(e) => setProofUrls((prev) => ({ ...prev, [job.id]: e.target.value }))}
                              placeholder="Proof of delivery photo URL (optional, saved before delivery is confirmed)"
                              className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-xs"
                              aria-label={`Proof of delivery photo URL for ${job.tracking_number}`}
                            />
                          )}
                          <div className="flex flex-wrap gap-2">
                            {NEXT_STATUSES[job.status].map((next) => (
                              <Button
                                key={next}
                                size="sm"
                                variant={next === 'CANCELLED' || next === 'FAILED' ? 'danger' : 'primary'}
                                disabled={busyId !== null}
                                isLoading={busyId === job.id}
                                onClick={() => void advance(job, next)}
                              >
                                {ACTION_LABELS[next]}
                              </Button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Wallet */}
          <Card title="Wallet & Earnings">
            {wallet ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm text-gray-600">
                  <p>
                    Available: <strong className="text-gray-900">{formatNaira(Number(wallet.availableBalance))}</strong>
                    {' · '}Pending: <strong className="text-gray-900">{formatNaira(Number(wallet.pendingBalance))}</strong>
                    {wallet.isFrozen && <span className="ml-2 text-red-600 font-medium">Wallet frozen</span>}
                  </p>
                  <p className="mt-1 text-xs text-gray-400">Delivery earnings are credited to your wallet when a shipment is confirmed delivered.</p>
                </div>
                <Link href="/wallet" className="text-sm font-medium text-primary-700 hover:underline">
                  Open wallet →
                </Link>
              </div>
            ) : (
              <p className="text-sm text-gray-500">
                {loading ? 'Loading wallet…' : 'Wallet information could not be loaded.'}{' '}
                <Link href="/wallet" className="font-medium text-primary-700 hover:underline">Open wallet →</Link>
              </p>
            )}
          </Card>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
