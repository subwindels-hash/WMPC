'use client';

import { useEffect, useState, FormEvent, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';

function LinkTelegramForm() {
  const params = useSearchParams();
  const [telegramUserId, setTelegramUserId] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const tg = params.get('tg') ?? '';
    const challenge = params.get('challenge') ?? '';
    if (tg) setTelegramUserId(tg);
    if (challenge) setChallengeId(challenge);
  }, [params]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!telegramUserId.trim()) {
      toast.error('Telegram user id required');
      return;
    }
    setSaving(true);
    try {
      await api.post('/telegram/account/link', {
        telegramUserId: telegramUserId.trim(),
        challengeId: challengeId || undefined,
      });
      setDone(true);
      toast.success('Telegram linked to your WMPC account');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Link failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-6 max-w-lg space-y-4">
      <div>
        <h1 className="text-xl font-bold">Link Telegram to WMPC</h1>
        <p className="text-sm text-gray-500 mt-1">
          Secure account linking. Passwords, OTPs and card details are never sent through Telegram chat —
          you confirm here while signed in to WMPC.
        </p>
      </div>
      {done ? (
        <div className="rounded-lg bg-green-50 border border-green-200 p-4 text-sm text-green-800">
          ✅ Linked. Return to the WMPC Telegram bot and continue shopping. Checkout and wallet now use this
          WMPC account.
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-3">
          <Input
            label="Telegram user id"
            value={telegramUserId}
            onChange={(e) => setTelegramUserId(e.target.value)}
            placeholder="Numeric id from the bot link"
            required
          />
          <Input
            label="Challenge id (optional)"
            value={challengeId}
            onChange={(e) => setChallengeId(e.target.value)}
            placeholder="tg_link_…"
          />
          <Button type="submit" disabled={saving}>
            {saving ? 'Linking…' : 'Confirm link'}
          </Button>
        </form>
      )}
    </Card>
  );
}

export default function LinkTelegramPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading…</div>}>
          <LinkTelegramForm />
        </Suspense>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
