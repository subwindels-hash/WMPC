'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import Button from '@/components/ui/Button';
import toast from 'react-hot-toast';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

interface PushDevice {
  id: number;
  platform: string;
  endpoint: string;
  device_label: string | null;
  created_at: string;
  last_delivered_at: string | null;
}

export default function PushNotificationSettings() {
  const [supported, setSupported] = useState(false);
  const [devices, setDevices] = useState<PushDevice[]>([]);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setSupported(
      typeof window !== 'undefined' &&
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window,
    );
  }, []);

  const loadDevices = useCallback(async () => {
    try {
      const res = await api.get('/notifications/push/subscriptions');
      setDevices(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      setDevices([]);
    }
  }, []);

  useEffect(() => {
    void loadDevices();
  }, [loadDevices]);

  async function enableBrowserPush() {
    if (!supported) {
      toast.error('Browser Push is not supported in this browser environment.');
      return;
    }
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        toast.error('Notification permission was not granted by the browser.');
        return;
      }

      const keyRes = await api.get('/notifications/push/public-key');
      const publicKey = keyRes.data?.data?.publicKey;
      if (!publicKey) throw new Error('Missing VAPID public key');

      const registration = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const appServerKey = urlBase64ToUint8Array(publicKey);
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey.buffer as ArrayBuffer,
        });
      }

      const json = subscription.toJSON();
      await api.post('/notifications/push/subscribe', {
        platform: 'WEB_PUSH',
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys?.p256dh,
          auth: json.keys?.auth,
        },
        deviceLabel: `${navigator.platform || 'Browser'} Web Push`,
      });

      toast.success('Browser push notifications enabled on this device!');
      await loadDevices();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not enable browser push notifications');
    } finally {
      setBusy(false);
    }
  }

  async function removeDevice(id: number) {
    try {
      await api.delete(`/notifications/push/subscriptions/${id}`);
      toast.success('Device removed from push notifications');
      await loadDevices();
    } catch {
      toast.error('Could not remove device');
    }
  }

  async function handleTestPush() {
    setTesting(true);
    try {
      await api.post('/notifications/push/test');
      toast.success('Test notification dispatched!');
    } catch {
      toast.error('Could not send test notification');
    } finally {
      setTesting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Real-Time Push Notifications</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Get instant OS notifications for order status changes, delivery arrivals, price drops and restock alerts.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={enableBrowserPush} disabled={busy || !supported}>
          {busy ? 'Enabling…' : devices.length > 0 ? 'Refresh This Browser' : '🔔 Enable Browser Push'}
        </Button>
        {devices.length > 0 && (
          <Button variant="secondary" onClick={handleTestPush} disabled={testing}>
            {testing ? 'Sending…' : 'Send Test Alert'}
          </Button>
        )}
      </div>

      {!supported && (
        <p className="text-[11px] text-amber-700">
          Your current browser tab does not expose the Web Push API (e.g. restricted iframe or private mode). Mobile app push via Expo remains supported.
        </p>
      )}

      {devices.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/70 text-xs">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-800">
                  {d.device_label || d.platform}
                </p>
                <p className="text-[10px] text-slate-500">
                  {d.platform} · Added {new Date(d.created_at).toLocaleDateString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void removeDevice(d.id)}
                className="shrink-0 font-semibold text-rose-600 hover:underline"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
