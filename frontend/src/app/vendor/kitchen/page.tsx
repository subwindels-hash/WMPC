'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira, formatDate } from '@/lib/constants';

interface Menu {
  id: number;
  name: string;
  categories: Array<{ id: number; name: string }>;
}
interface KitchenOrder {
  id: number;
  status: string;
  order: { id: number; order_number: string; notes?: string | null; items: Array<{ product_name: string; quantity: number }>; created_at: string };
  created_at: string;
}

type KitchenStatus = 'PREPARING' | 'READY' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED';

const NEXT_STATUS: Record<string, KitchenStatus | null> = {
  PREPARING: 'READY',
  READY: 'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
};

function Kitchen() {
  const [menus, setMenus] = useState<Menu[]>([]);
  const [queue, setQueue] = useState<KitchenOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [newMenu, setNewMenu] = useState({ name: '', description: '' });

  async function load() {
    setLoading(true);
    const [m, q] = await Promise.all([
      api.get('/food/menus').catch(() => null),
      api.get('/food/kitchen').catch(() => null),
    ]);
    if (m?.data?.data) setMenus(m.data.data);
    if (q?.data?.data) setQueue(q.data.data);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function createMenu(e: React.FormEvent) {
    e.preventDefault();
    if (!newMenu.name.trim()) return;
    try {
      await api.post('/food/menus', newMenu);
      toast.success('Menu created');
      setNewMenu({ name: '', description: '' });
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  async function advance(orderId: number, to: KitchenStatus) {
    try {
      await api.put(`/food/kitchen/${orderId}/advance`, { status: to });
      toast.success(`Marked ${to.toLowerCase().replace(/_/g, ' ')}`);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Food kitchen</h1>
        <p className="text-sm text-gray-500">Manage menus/dishes and advance the kitchen order queue.</p>
      </div>

      {/* Kitchen order queue */}
      <Card title="Kitchen queue" subtitle="Preparing → Ready → Out for delivery → Delivered">
        {loading ? (
          <div className="h-24 rounded-lg bg-gray-100 animate-pulse" />
        ) : queue.length === 0 ? (
          <p className="text-sm text-gray-500">No active food orders in the kitchen.</p>
        ) : (
          <div className="space-y-3">
            {queue.map((ko) => {
              const next = NEXT_STATUS[ko.status];
              return (
                <div key={ko.id} className="rounded-lg border border-gray-200 p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900">{ko.order.order_number}</p>
                      <p className="text-xs text-gray-500">{formatDate(ko.order.created_at)}</p>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full font-semibold ${
                      ko.status === 'PREPARING' ? 'bg-amber-100 text-amber-700' :
                      ko.status === 'READY' ? 'bg-blue-100 text-blue-700' :
                      ko.status === 'OUT_FOR_DELIVERY' ? 'bg-primary-100 text-primary-700' :
                      'bg-gray-100 text-gray-600'
                    }`}>
                      {ko.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <ul className="mt-2 text-sm text-gray-600">
                    {ko.order.items.map((it, i) => (
                      <li key={i}>{it.quantity}× {it.product_name}</li>
                    ))}
                  </ul>
                  {next && (
                    <div className="mt-2">
                      <Button size="sm" onClick={() => advance(ko.order.id, next)}>
                        Mark {next.toLowerCase().replace(/_/g, ' ')}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Menus management */}
      <Card title="Menus" subtitle="Create menus, then add categories and dishes from the API">
        <form onSubmit={createMenu} className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <Input label="Menu name" value={newMenu.name} onChange={(e: any) => setNewMenu({ ...newMenu, name: e.target.value })} />
          <Input label="Description" value={newMenu.description} onChange={(e: any) => setNewMenu({ ...newMenu, description: e.target.value })} />
          <div className="flex items-end">
            <Button type="submit" className="w-full">+ Create menu</Button>
          </div>
        </form>
        {menus.length === 0 ? (
          <p className="text-sm text-gray-500">No menus yet.</p>
        ) : (
          <div className="space-y-2">
            {menus.map((m) => (
              <div key={m.id} className="rounded-lg border border-gray-100 p-3">
                <p className="font-medium text-gray-900">{m.name}</p>
                <p className="text-xs text-gray-500">{m.categories.length} categor{m.categories.length === 1 ? 'y' : 'ies'}</p>
              </div>
            ))}
          </div>
        )}
        <p className="mt-3 text-xs text-gray-400">
          Tip: dishes attach to an existing food product (1:1). Use{' '}
          <code className="text-gray-600">POST /food/menu-categories</code> and{' '}
          <code className="text-gray-600">POST /food/dishes</code> to build out a menu.
        </p>
      </Card>
    </div>
  );
}

export default function VendorKitchenPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <Kitchen />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
