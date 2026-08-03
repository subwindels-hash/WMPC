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

interface CatalogEntry {
  id: number;
  service_type: string;
  label: string;
  category: string;
  price_markup: string;
  config: Record<string, unknown>;
}
interface NgOrder {
  id: number;
  service_type: string;
  destination: string;
  amount: string;
  status: string;
  external_ref: string | null;
  created_at: string;
}

const ICON: Record<string, string> = {
  AIRTIME: '📱', DATA: '📶', ELECTRICITY: '⚡', CABLE_TV: '📺', EDUCATION: '🎓', INTERNET: '🌐',
};

function Services() {
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [orders, setOrders] = useState<NgOrder[]>([]);
  const [active, setActive] = useState<CatalogEntry | null>(null);
  const [destination, setDestination] = useState('');
  const [productCode, setProductCode] = useState('');
  const [amount, setAmount] = useState('');
  const [purchasing, setPurchasing] = useState(false);

  async function load() {
    const [c, o] = await Promise.all([
      api.get('/ng/services').catch(() => null),
      api.get('/ng/orders').catch(() => null),
    ]);
    if (c?.data?.data) setCatalog(c.data.data);
    if (o?.data?.data) setOrders(o.data.data);
  }
  useEffect(() => { load(); }, []);

  async function buy(e: React.FormEvent) {
    e.preventDefault();
    if (!active) return;
    if (!destination.trim() || !amount) { toast.error('Destination and amount required'); return; }
    setPurchasing(true);
    try {
      const res = await api.post('/ng/services/purchase', {
        serviceType: active.service_type, destination, productCode: productCode || undefined, amount: Number(amount),
      });
      toast.success(`${active.label} purchased`);
      setActive(null); setDestination(''); setProductCode(''); setAmount('');
      load();
      void res;
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Purchase failed');
    } finally { setPurchasing(false); }
  }

  async function poll(id: number) {
    try { await api.post(`/ng/orders/${id}/poll`); toast.success('Status refreshed'); load(); }
    catch { toast.error('Still processing'); }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Nigerian services</h1>
        <p className="text-sm text-gray-500">Airtime, data, electricity, cable TV, education PINs & more — paid from your wallet.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {catalog.map((c) => (
          <Card key={c.id}>
            <div className="flex items-center gap-3">
              <span className="text-3xl">{ICON[c.service_type] || '🧾'}</span>
              <div>
                <p className="font-semibold text-gray-900">{c.label}</p>
                <p className="text-xs text-gray-400 capitalize">{c.category}{Number(c.price_markup) > 0 ? ` · +${c.price_markup}%` : ''}</p>
              </div>
            </div>
            <div className="mt-3">
              <Button size="sm" onClick={() => { setActive(c); setProductCode(''); setDestination(''); setAmount(''); }}>Buy now</Button>
            </div>
          </Card>
        ))}
      </div>

      {active && (
        <Card title={`Buy ${active.label}`}>
          <form onSubmit={buy} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="Destination (phone / meter / smartcard)" value={destination} onChange={(e: any) => setDestination(e.target.value)} />
            <Input label="Product code (optional)" value={productCode} onChange={(e: any) => setProductCode(e.target.value)} placeholder="e.g. MTN, IKEDC" />
            <Input label="Amount ₦" type="number" value={amount} onChange={(e: any) => setAmount(e.target.value)} />
            <div className="sm:col-span-3 flex gap-2">
              <Button type="submit" isLoading={purchasing}>Pay from wallet</Button>
              <Button type="button" variant="secondary" onClick={() => setActive(null)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      <Card title="My service orders">
        {orders.length === 0 ? (
          <p className="text-sm text-gray-500">No purchases yet.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {orders.map((o) => (
              <div key={o.id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-medium text-gray-900">{o.service_type.replace(/_/g, ' ')} · {o.destination} · {formatNaira(Number(o.amount))}</p>
                  <p className="text-xs text-gray-500">{formatDate(o.created_at)} · {o.status}{o.external_ref ? ` · ${o.external_ref}` : ''}</p>
                </div>
                {(o.status === 'PROCESSING' || o.status === 'INITIATED') && <Button size="sm" variant="secondary" onClick={() => poll(o.id)}>Refresh</Button>}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function ServicesPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <Services />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
