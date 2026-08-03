'use client';

import { useState, FormEvent } from 'react';
import { useDispatch } from 'react-redux';
import { fundWallet, fetchWallet } from '@/store/walletSlice';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';

export default function WalletFund() {
  const [amount, setAmount] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const dispatch = useDispatch();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await dispatch(fundWallet(parseFloat(amount)) as any);
      await dispatch(fetchWallet() as any);
      setAmount('');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex gap-3 items-end">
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
      <Button type="submit" isLoading={isLoading}>Fund</Button>
    </form>
  );
}
