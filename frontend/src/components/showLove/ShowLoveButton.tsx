'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { useWalletBalance } from '@/hooks/useWalletBalance';
import { formatNaira } from '@/lib/constants';

/** Likes, follows and monetary gifts are private, signed-in account actions. */
export default function ShowLoveButton({ productId, vendorId }: { productId: number; vendorId: number }) {
  const authenticated = useIsAuthenticated();
  if (!authenticated) {
    return (
      <p className="text-xs text-slate-600">
        <Link href={`/login?redirect=${encodeURIComponent(`/products/${productId}`)}`} className="font-bold text-primary-700 hover:underline">
          Sign in to like products or follow this seller
        </Link>
      </p>
    );
  }
  return <ShowLoveControls key={`${productId}:${vendorId}`} productId={productId} vendorId={vendorId} />;
}

function ShowLoveControls({ productId, vendorId }: { productId: number; vendorId: number }) {
  const router = useRouter();
  const walletBalance = useWalletBalance();
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [following, setFollowing] = useState(false);
  const [showGift, setShowGift] = useState(false);
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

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
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Enter an amount');
      return;
    }
    setSending(true);
    try {
      const res = await api.post('/show-love/gift', { toUserId: vendorId, productId, amount: amt, message: message || undefined });
      toast.success(`Gift of ${formatNaira(amt)} sent`);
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
          <p className="text-xs text-slate-600">Send a gift from your wallet {walletBalance !== null ? `(available: ${formatNaira(walletBalance)})` : ''}</p>
          <div className="flex gap-2">
            <Input label="Gift amount (NGN)" type="number" min="0.01" step="0.01" required placeholder="Amount" value={amount} onChange={(e: any) => setAmount(e.target.value)} className="w-32" />
            <Input label="Message (optional)" placeholder="Say thank you" value={message} onChange={(e: any) => setMessage(e.target.value)} />
          </div>
          <Button type="submit" size="sm" isLoading={sending}>Send love</Button>
        </form>
      )}
    </div>
  );
}
