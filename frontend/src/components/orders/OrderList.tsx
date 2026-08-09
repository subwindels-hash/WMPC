'use client';

import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchOrders } from '@/store/orderSlice';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Loading from '@/components/ui/Loading';
import Link from 'next/link';

const statusVariant = (s: string) => {
  switch (s) {
    case 'PENDING': return 'warning';
    case 'PAID': case 'PROCESSING': return 'info';
    case 'SHIPPED': case 'OUT_FOR_DELIVERY': return 'info';
    case 'DELIVERED': case 'COMPLETED': return 'success';
    case 'CANCELLED': return 'danger';
    case 'REFUNDED': return 'default';
    default: return 'default';
  }
};

export default function OrderList() {
  const dispatch = useDispatch();
  const { orders, isLoading } = useSelector((state: RootState) => state.orders);

  useEffect(() => {
    dispatch(fetchOrders() as any);
  }, [dispatch]);

  const fmt = (val: any) => `₦${Number(val || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

  if (isLoading) return <Loading text="Loading orders..." />;

  return (
    <Card title="Orders" subtitle="Your order history">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="text-left py-2 px-2 font-medium text-gray-500">Order #</th>
              <th className="text-left py-2 px-2 font-medium text-gray-500">Items</th>
              <th className="text-right py-2 px-2 font-medium text-gray-500">Shipping</th>
              <th className="text-right py-2 px-2 font-medium text-gray-500">Total</th>
              <th className="text-left py-2 px-2 font-medium text-gray-500">Status</th>
              <th className="text-left py-2 px-2 font-medium text-gray-500">Date</th>
              <th className="text-left py-2 px-2 font-medium text-gray-500">Escrow</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr><td colSpan={7} className="py-6 text-center text-gray-400">No orders yet</td></tr>
            ) : (
              (orders as any[]).map((o) => (
                <tr key={o.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="py-2 px-2 font-medium">
                    <Link href={`/orders?id=${o.id}`} className="text-primary-600 hover:underline">
                      {o.order_number || o.orderNumber}
                    </Link>
                  </td>
                  <td className="py-2 px-2 text-gray-500">{o.items?.length || 0} item(s)</td>
                  {/* Session 11 — shipping fee is now real (Session 10 zone rates); show the breakdown */}
                  <td className="py-2 px-2 text-right text-gray-500">{fmt(o.shipping_fee ?? 0)}</td>
                  <td className="py-2 px-2 text-right font-medium">{fmt(o.total_amount || o.totalAmount)}</td>
                  <td className="py-2 px-2">
                    <Badge variant={statusVariant(o.status) as any}>{o.status}</Badge>
                  </td>
                  <td className="py-2 px-2 text-gray-500">{new Date(o.created_at || o.createdAt).toLocaleDateString()}</td>
                  <td className="py-2 px-2">
                    {o.escrow ? <Badge variant="warning">Held</Badge> : <span className="text-gray-400">—</span>}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
