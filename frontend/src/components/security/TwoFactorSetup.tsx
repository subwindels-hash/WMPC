'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import Button from '@/components/ui/Button';
import toast from 'react-hot-toast';

export default function TwoFactorSetup() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [setup, setSetup] = useState<{ otpauthUrl: string; secret: string } | null>(null);
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/security/2fa/status').then((res) => setEnabled(res.data.data.enabled)).catch(() => setEnabled(false));
  }, []);

  async function startSetup() {
    setBusy(true);
    try {
      const res = await api.post('/security/2fa/setup', {});
      setSetup(res.data.data);
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Setup failed');
    } finally {
      setBusy(false);
    }
  }

  async function confirmSetup() {
    setBusy(true);
    try {
      await api.post('/security/2fa/confirm', { token });
      toast.success('Two-factor authentication enabled 🔐');
      setEnabled(true);
      setSetup(null);
      setToken('');
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Invalid code');
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (!password) {
      toast.error('Enter your password to disable 2FA');
      return;
    }
    setBusy(true);
    try {
      await api.post('/security/2fa/disable', { password });
      toast.success('Two-factor authentication disabled');
      setEnabled(false);
      setPassword('');
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to disable 2FA');
    } finally {
      setBusy(false);
    }
  }

  if (enabled === null) return <div className="text-gray-500 text-sm">Checking status…</div>;

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-gray-900">Two-factor authentication</h3>
          <p className="text-sm text-gray-500">
            {enabled ? 'Protected with TOTP (Google Authenticator compatible).' : 'Add an extra layer of security to your account.'}
          </p>
        </div>
        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${enabled ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
          {enabled ? 'Enabled' : 'Disabled'}
        </span>
      </div>

      {!enabled && !setup && (
        <Button className="mt-4" onClick={startSetup} disabled={busy}>Enable 2FA</Button>
      )}

      {setup && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-gray-600">Scan the QR code with your authenticator app, then enter the 6-digit code:</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.otpauthUrl} alt="2FA QR code" className="w-40 h-40 border rounded-lg" />
          <div className="text-xs text-gray-400">Manual code: <code className="bg-gray-100 px-1.5 py-0.5 rounded">{setup.secret}</code></div>
          <div className="flex gap-2">
            <input
              value={token}
              onChange={(e) => setToken(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="6-digit code"
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm w-40"
            />
            <Button onClick={confirmSetup} disabled={busy || token.length !== 6}>Verify & enable</Button>
          </div>
        </div>
      )}

      {enabled && (
        <div className="mt-4 flex gap-2">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Confirm your password"
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <Button variant="secondary" onClick={disable} disabled={busy}>Disable 2FA</Button>
        </div>
      )}
    </div>
  );
}
