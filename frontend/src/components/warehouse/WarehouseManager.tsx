'use client';
import { useEffect, useState } from 'react';

export default function WarehouseManager() {
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/fulfillment/warehouses`, { headers: { Authorization:`Bearer ${token}` } }).then(r=>r.json()).then(d=>setWarehouses(d.data??[])).catch(()=>{});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const res = await fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/fulfillment/warehouses`, {
      method: 'POST', headers: { 'Content-Type':'application/json', Authorization:`Bearer ${token}` },
      body: JSON.stringify({ name, code, region: 'Lagos' }),
    });
    if (res.ok) { const d=await res.json(); setWarehouses([d.data, ...warehouses]); setName(''); setCode(''); }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Warehouses — multi-warehouse/regions + bin/shelf + staff/roles + batch/serial + QC</h3>
        <form onSubmit={create} className="flex gap-2 mt-3"><input className="border rounded p-2 flex-1" placeholder="Name e.g. Lagos Main" value={name} onChange={e=>setName(e.target.value)} required /><input className="border rounded p-2 w-32" placeholder="Code e.g. LOS-01" value={code} onChange={e=>setCode(e.target.value)} required /><button className="bg-black text-white px-3 rounded">Create</button></form>
        <div className="mt-3 space-y-2">{warehouses.map((w:any)=><div key={w.id} className="text-sm p-2 bg-gray-50 rounded flex justify-between"><span>{w.name} ({w.code}) — {w.region}</span><span className="text-xs text-gray-500">{w._count?.items ?? 0} items</span></div>)}{warehouses.length===0 && <div className="text-xs text-gray-500">No warehouses — create multi-warehouse with regions, staff roles PICKER/MANAGER/PACKER/QC/DRIVER, bin aisle/shelf/bin unique, capacity/current_qty, batch_code, serial_numbers, transfers PENDING/IN_TRANSIT/COMPLETED, pick lists PENDING/PICKED/PACKED/SHIPPED, shipping labels carrier/tracking.</div>}</div>
      </div>
      <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
        <h4 className="font-semibold text-sm">Forecasting + Inventory</h4>
        <div className="text-xs text-gray-600 mt-1">Pure helper forecastStock(current, avgDailySales, leadTime) → reorderPoint = ceil(avg*leadTime*1.5), needReorder bool, daysUntilOut. availableStock = quantity - reserved. Centralized with ProductInventory + WarehouseItem + ChannelInventorySync. Batch/lot tracking + serial numbers + expiration via ProductBatch + ProductSerialNumber.</div>
      </div>
    </div>
  );
}
