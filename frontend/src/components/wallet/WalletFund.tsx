'use client';

import { useState, FormEvent } from 'react';
import { useDispatch } from 'react-redux';
import { fetchWallet } from '@/store/walletSlice';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';

// Session 5 Deep Batch 2 — wallet top-ups go through the payment gateway
// (Session 3 settle chain credits the wallet on verify + webhook).
// POST /wallet/fund now requires a SUCCESS top-up reference and refuses
// unproven amounts — the UI therefore starts a real payment instead of
// minting balance client-side.
export default function WalletFund() {
  const [amount, setAmount] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const dispatch = useDispatch();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      toast.error('Enter a valid amount');
      return;
    }
    setIsLoading(true);
    try {
      const res = await api.post('/payments/initialize', {
        gateway: 'PAYSTACK',
        amount: value,
        currency: 'NGN',
      });
      const authorizationUrl = res.data?.data?.authorizationUrl;
      if (authorizationUrl) {
        // Complete the payment on the gateway page; on return the wallet is
        // credited automatically (verify + webhook settle chain).
        window.location.href = authorizationUrl;
        return;
      }
      toast.success('Top-up initialized — check your payment channels to complete it.');
      await dispatch(fetchWallet() as any);
      setAmount('');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not start the top-up');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <div className="flex gap-3 items-end">
        <Input
          id="fund-amount"
          label="Fund Wallet"
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="₦0.00"
          min="100"
          step="100"
          required
          className="w-40"
        />
        <Button type="submit" isLoading={isLoading}>Pay</Button>
      </div>
      <p className="text-xs text-gray-400">
        You will be redirected to the payment gateway. Your wallet is credited automatically after payment is confirmed.
      </p>
    </form>
  );
}
