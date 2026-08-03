'use client';

import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { RootState } from '@/store';

/**
 * Session 8 — Show Love (Step 92). Like a product + (optionally) send a
 * monetary gift to the vendor via wallet. The double-entry SHOW_LOVE transfer
 * happens server-side.
 */
export default function ShowLoveButton({ productId, vendorId }: { productId: number; vendorId: number }) {
  const router = useRouter();
  const { wallet } = useSelector((state: RootState) => state.wallet);
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [following, setFollowing] = useState(false);
  const [showGift, setShowGift] = useState(false);
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    api.get(`/show-love/products/${productId}`).catch(() => undefined); // count endpoint optional
    // Best-effort: derive count + liked state would need a status endpoint; keep simple.
  }, [productId]);

  async function toggleLike() {
    try {
      if (liked) {
        await api.delete(`/show-love/products/${productId}/like`);
        setLiked(false);
        setLikeCount((c) => Math.max(0, c - 1));
      } else {
        await api.post(`/show-love/products/${productId}/like`);
        setLiked(true);
        setLikeCount((c) => c + 1);
        toast.success('Liked 💗');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  async function toggleFollow() {
    try {
      if (following) {
        await api.delete(`/show-love/vendors/${vendorId}/follow`);
        setFollowing(false);
      } else {
        await api.post(`/show-love/vendors/${vendorId}/follow`);
        setFollowing(true);
        toast.success('Following store 🏪');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  async function sendGift(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      toast.error('Enter an amount');
      return;
    }
    setSending(true);
    try {
      const res = await api.post('/show-love/gift', { toUserId: vendorId, productId, amount: amt, message: message || undefined });
      toast.success(`Sent ₦${amt} of love 💌`);
      setShowGift(false);
      setAmount('');
      setMessage('');
      void res;
    } catch (err: any) {
      const msg = err?.response?.data?.error?.message;
      if (msg?.includes('INSUFFICIENT')) {
        toast.error('Insufficient wallet balance');
        router.push('/wallet');
      } else {
        toast.error(msg || 'Failed');
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant={liked ? 'danger' : 'secondary'} size="sm" onClick={toggleLike}>
        {liked ? '💗 Liked' : '🤍 Like'}{likeCount > 0 ? ` (${likeCount})` : ''}
      </Button>
      <Button variant={following ? 'primary' : 'secondary'} size="sm" onClick={toggleFollow}>
        {following ? '✓ Following' : '+ Follow store'}
      </Button>
      <Button variant="secondary" size="sm" onClick={() => setShowGift(!showGift)}>💝 Show Love</Button>
      {showGift && (
        <form onSubmit={sendGift} className="w-full mt-2 rounded-lg border border-gray-200 p-3 space-y-2">
          <p className="text-xs text-gray-500">Send a monetary tip from your wallet {wallet ? `(balance: ₦${wallet.balance})` : ''}</p>
          <div className="flex gap-2">
            <Input type="number" placeholder="Amount ₦" value={amount} onChange={(e: any) => setAmount(e.target.value)} className="w-32" />
            <Input placeholder="Optional message" value={message} onChange={(e: any) => setMessage(e.target.value)} />
          </div>
          <Button type="submit" size="sm" isLoading={sending}>Send love</Button>
        </form>
      )}
    </div>
  );
}
