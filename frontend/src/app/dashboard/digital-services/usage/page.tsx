'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';

type Order = { id: number; service_type: string; amount: string; currency: string; status: string; external_ref: string | null; created_at: string; legacy_notice?: string };
export default function Usage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { let active = true; api.get('/ng/orders').then(response => { if (active) { if (Array.isArray(response.data?.data)) setOrders(response.data.data); else setError(true); } }).catch(() => { if (active) setError(true); }); return () => { active = false; }; }, []);
  return <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'DELIVERY']}><DashboardLayout><div className="space-y-5"><Link href="/dashboard/digital-services" className="text-sm font-semibold text-orange-800">← Digital Services</Link><header><h1 className="text-3xl font-bold">Usage & transaction history</h1><p className="mt-2 text-sm text-slate-600">Your most recent 100 digital service orders, including pending and failed transactions. Older orders and other service systems are not included.</p></header>
    {error ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">Unable to load your service orders. Please try again later.</p> : orders === null ? <p>Loading your orders…</p> : orders.length === 0 ? <p className="rounded-xl border bg-white p-5 text-slate-600">No service orders found.</p> : <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><thead className="bg-slate-50"><tr>{['Date', 'Service', 'Amount', 'Status', 'Reference'].map(h => <th key={h} className="p-4">{h}</th>)}</tr></thead><tbody>{orders.map(order => <tr key={order.id} className="border-t"><td className="p-4">{new Date(order.created_at).toLocaleDateString()}</td><td className="p-4">{order.service_type.replace(/_/g, ' ')}{order.legacy_notice && <p className="mt-1 text-xs text-amber-800">{order.legacy_notice}</p>}</td><td className="p-4">{order.currency} {order.amount}</td><td className="p-4">{order.status}</td><td className="p-4">{order.external_ref || 'Not issued'}</td></tr>)}</tbody></table></div>}
    <p className="text-sm text-slate-500">A status or reference is shown as recorded; it does not itself constitute a receipt or proof of fulfilment.</p>
  </div></DashboardLayout></ProtectedRoute>;
}
