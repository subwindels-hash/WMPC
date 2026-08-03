'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import { useState } from 'react';

export default function CheckoutPage() {
  const [paymentMethod, setPaymentMethod] = useState('WALLET');

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-gray-900">Checkout</h1>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card title="Order Summary" subtitle="Review your items">
              <p className="text-sm text-gray-500">
                Cart items will appear here. Add products first, then proceed to checkout.
              </p>
              <div className="mt-4 p-4 bg-gray-50 rounded-lg">
                <p className="text-sm text-gray-500">Total: <span className="font-bold text-gray-900">₦0.00</span></p>
              </div>
            </Card>
            <Card title="Payment" subtitle="Choose your payment method">
              <div className="space-y-3">
                {[
                  { value: 'WALLET', label: 'Wallet', icon: '💰', desc: 'Pay from your WMPC wallet' },
                  { value: 'PAYSTACK', label: 'Paystack', icon: '💳', desc: 'Card payment via Paystack' },
                  { value: 'FLUTTERWAVE', label: 'Flutterwave', icon: '🏦', desc: 'Card/bank via Flutterwave' },
                ].map((pm) => (
                  <button
                    key={pm.value}
                    onClick={() => setPaymentMethod(pm.value)}
                    className={`w-full p-3 rounded-lg border text-left flex items-center gap-3 transition-colors ${
                      paymentMethod === pm.value
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <span className="text-2xl">{pm.icon}</span>
                    <div>
                      <p className="font-medium">{pm.label}</p>
                      <p className="text-xs text-gray-500">{pm.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
              <div className="mt-6">
                <Button className="w-full" size="lg">
                  Pay Now
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
