'use client';
import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import toast from 'react-hot-toast';

interface Warehouse {
  id: number;
  name: string;
  code: string;
  region?: string | null;
  _count?: { items?: number };
}

export default function WarehouseManager() {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [region, setRegion] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get('/fulfillment/warehouses');
      setWarehouses(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err: any) {
      setLoadError(err?.response?.data?.error?.message || 'Warehouses could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) {
      toast.error('Warehouse name and code are required');
      return;
    }
    setCreating(true);
    try {
      const res = await api.post('/fulfillment/warehouses', {
        name: name.trim(),
        code: code.trim(),
        ...(region.trim() ? { region: region.trim() } : {}),
      });
      if (res.data?.data) setWarehouses((prev) => [res.data.data as Warehouse, ...prev]);
      setName('');
      setCode('');
      setRegion('');
      toast.success('Warehouse created');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Warehouse could not be created');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4 bg-white">
        <h3 className="font-semibold">Warehouses</h3>
        <p className="text-xs text-gray-500 mt-1">Your storage locations. Stock, bins and pick lists are tracked per warehouse.</p>
        <form onSubmit={create} className="flex flex-wrap gap-2 mt-3">
          <input className="border rounded p-2 flex-1 min-w-40" placeholder="Name, e.g. Main warehouse" value={name} onChange={e => setName(e.target.value)} required aria-label="Warehouse name" />
          <input className="border rounded p-2 w-32" placeholder="Code e.g. LOS-01" value={code} onChange={e => setCode(e.target.value)} required aria-label="Warehouse code" />
          <input className="border rounded p-2 w-40" placeholder="Region (optional)" value={region} onChange={e => setRegion(e.target.value)} aria-label="Region" />
          <button type="submit" disabled={creating} className="bg-black text-white px-3 py-2 rounded text-sm disabled:opacity-50">{creating ? 'Creating…' : 'Create'}</button>
        </form>
        {loadError && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {loadError}{' '}
            <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
          </p>
        )}
        <div className="mt-3 space-y-2">
          {warehouses.map((w) => (
            <div key={w.id} className="text-sm p-2 bg-gray-50 rounded flex justify-between">
              <span>{w.name} ({w.code}){w.region ? ` — ${w.region}` : ''}</span>
              <span className="text-xs text-gray-500">{w._count?.items ?? 0} items</span>
            </div>
          ))}
          {!loading && !loadError && warehouses.length === 0 && (
            <div className="text-xs text-gray-500">No warehouses yet — create your first one above to start tracking stock by location.</div>
          )}
          {loading && <div className="text-xs text-gray-400">Loading warehouses…</div>}
        </div>
      </div>
    </div>
  );
}
