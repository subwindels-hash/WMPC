'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Loading from '@/components/ui/Loading';
import toast from 'react-hot-toast';

export default function FraudReviewQueue() {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [loadError, setLoadError] = useState('');
  const [resolvingId, setResolvingId] = useState<number | null>(null);

  async function load() {
    setIsLoading(true);
    setLoadError('');
    const [alertRes, statRes] = await Promise.allSettled([
      api.get('/fraud?status=PENDING_REVIEW&limit=20'),
      api.get('/fraud/stats'),
    ]);
    if (alertRes.status === 'fulfilled') setAlerts(Array.isArray(alertRes.value.data.data) ? alertRes.value.data.data : []);
    if (statRes.status === 'fulfilled') setStats(statRes.value.data.data);
    if (alertRes.status === 'rejected' || statRes.status === 'rejected') {
      setLoadError('Fraud alerts could not be loaded. An empty queue here does not mean there are no alerts.');
    }
    setIsLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  const handleResolve = async (alertId: number, status: string) => {
    setResolvingId(alertId);
    try {
      await api.post(`/fraud/${alertId}/resolve`, { status, note: `Marked as ${status}` });
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      toast.success(`Alert marked ${status.replace(/_/g, ' ')}`);
    } catch (err: any) {
      // Keep the alert in the queue and say why it could not be resolved.
      toast.error(err?.response?.data?.error?.message || 'Alert could not be resolved');
    } finally {
      setResolvingId(null);
    }
  };

  if (isLoading) return <Loading text="Loading fraud alerts..." />;

  return (
    <div className="space-y-6">
      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}
      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-red-50 rounded-xl p-4">
            <p className="text-2xl font-bold">{stats.pendingCount}</p>
            <p className="text-sm text-gray-500">Pending Review</p>
          </div>
          <div className="bg-yellow-50 rounded-xl p-4">
            <p className="text-2xl font-bold">{stats.investigatingCount}</p>
            <p className="text-sm text-gray-500">Investigating</p>
          </div>
          <div className="bg-green-50 rounded-xl p-4">
            <p className="text-2xl font-bold">{stats.resolvedToday}</p>
            <p className="text-sm text-gray-500">Resolved Today</p>
          </div>
          <div className="bg-blue-50 rounded-xl p-4">
            <p className="text-2xl font-bold">{stats.totalAlerts}</p>
            <p className="text-sm text-gray-500">Total Alerts</p>
          </div>
        </div>
      )}

      {/* Alert Table */}
      <Card title="Fraud Review Queue" subtitle="Pending fraud alerts requiring review">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-2 px-2 font-medium text-gray-500">User</th>
                <th className="text-left py-2 px-2 font-medium text-gray-500">Type</th>
                <th className="text-left py-2 px-2 font-medium text-gray-500">Risk</th>
                <th className="text-left py-2 px-2 font-medium text-gray-500">Title</th>
                <th className="text-left py-2 px-2 font-medium text-gray-500">Date</th>
                <th className="text-left py-2 px-2 font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {alerts.length === 0 ? (
                <tr><td colSpan={6} className="py-6 text-center text-gray-400">No pending alerts 🎉</td></tr>
              ) : (
                alerts.map((a: any) => (
                  <tr key={a.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="py-2 px-2 font-medium">
                      {a.target_user ? `${a.target_user.first_name} ${a.target_user.last_name}` : `User #${a.target_user_id}`}
                    </td>
                    <td className="py-2 px-2"><Badge>{a.alert_type?.replace(/_/g, ' ')}</Badge></td>
                    <td className="py-2 px-2">
                      <Badge variant={a.severity >= 70 ? 'danger' : a.severity >= 40 ? 'warning' : 'info'}>
                        {a.severity}/100
                      </Badge>
                    </td>
                    <td className="py-2 px-2 text-gray-500 max-w-[200px] truncate">{a.title}</td>
                    <td className="py-2 px-2 text-gray-500">{new Date(a.created_at).toLocaleDateString()}</td>
                    <td className="py-2 px-2">
                      <div className="flex gap-1">
                        <Button size="sm" variant="danger" disabled={resolvingId !== null} onClick={() => handleResolve(a.id, 'APPROVED')}>
                          Confirm
                        </Button>
                        <Button size="sm" variant="secondary" disabled={resolvingId !== null} onClick={() => handleResolve(a.id, 'REJECTED')}>
                          Dismiss
                        </Button>
                        <Button size="sm" variant="ghost" disabled={resolvingId !== null} onClick={() => handleResolve(a.id, 'ESCALATED')}>
                          Escalate
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
