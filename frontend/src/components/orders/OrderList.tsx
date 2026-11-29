'use client';

import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchOrders } from '@/store/orderSlice';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Loading from '@/components/ui/Loading';
import Link from 'next/link';
import { formatMoney, formatMoneyDisplay } from '@/components/marketplace/formatMoney';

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

export default function OrderList({ selectedOrderId = null }: { selectedOrderId?: number | null }) {
  const dispatch = useDispatch();
  const { orders, isLoading, error } = useSelector((state: RootState) => state.orders);

  useEffect(() => {
    dispatch(fetchOrders() as any);
  }, [dispatch]);

  if (isLoading) return <Loading text="Loading orders..." />;

  if (error) {
    return (
      <Card title="Orders">
        <div role="alert">
          <p className="text-sm text-red-800">{error}. Your order history is unavailable, not empty.</p>
          <button
            type="button"
            className="mt-3 rounded border border-neutral-300 px-4 py-2 text-sm"
            onClick={() => dispatch(fetchOrders() as any)}
          >
            Retry orders
          </button>
        </div>
      </Card>
    );
  }

  return (
    <Card title="Orders" subtitle="Select any order to view items, print a receipt, confirm delivery, cancel pre-shipment, or buy again.">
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
              <th className="text-right py-2 px-2 font-medium text-gray-500">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr><td colSpan={8} className="py-6 text-center text-gray-400">No orders yet</td></tr>
            ) : (
              (orders as any[]).map((o) => {
                const isSelected = selectedOrderId === o.id;
                return (
                  <tr
                    key={o.id}
                    className={`border-b border-gray-50 hover:bg-gray-50 ${isSelected ? 'bg-orange-50/60' : ''}`}
                  >
                    <td className="py-2 px-2 font-medium">
                      <Link href={`/orders?id=${o.id}`} className="text-primary-600 hover:underline">
                        {o.order_number || o.orderNumber}
                      </Link>
                      {o.is_demo && (
                        <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">DEMO ORDER</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-gray-500">{o.items?.length || 0} item(s)</td>
                    <td className="py-2 px-2 text-right text-gray-500">{formatMoney(o.shipping_fee ?? o.shippingFee ?? 0, o.currency || 'NGN')}</td>
                    <td className="py-2 px-2 text-right font-medium">{formatMoneyDisplay(o.total_amount ?? o.totalAmount, o.currency || 'NGN')}</td>
                    <td className="py-2 px-2">
                      <Badge variant={statusVariant(o.status) as any}>{o.status}</Badge>
                    </td>
                    <td className="py-2 px-2 text-gray-500">{new Date(o.created_at || o.createdAt).toLocaleDateString()}</td>
                    <td className="py-2 px-2">
                      {o.escrow ? (
                        <Badge variant={o.escrow.status === 'RELEASED' ? 'success' : 'warning'}>
                          {o.escrow.status || 'Held'}
                        </Badge>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-right">
                      <Link
                        href={`/orders?id=${o.id}`}
                        className="inline-block rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-semibold text-gray-800 hover:border-gray-500"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
