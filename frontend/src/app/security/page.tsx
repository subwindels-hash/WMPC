'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import TwoFactorSetup from '@/components/security/TwoFactorSetup';
import api from '@/lib/api';
import { formatDate } from '@/lib/constants';

export default function SecurityPage() {
  const [activity, setActivity] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);

  useEffect(() => {
    api.get('/security/login-activity').then((res) => setActivity(res.data.data)).catch(() => null);
    api.get('/security/devices').then((res) => setDevices(res.data.data)).catch(() => null);
  }, []);

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-gray-900">Security</h1>
          <TwoFactorSetup />

          <div className="grid lg:grid-cols-2 gap-6">
            {/* Login activity */}
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-900 mb-3">Login activity (IP tracking)</h3>
              {activity.length === 0 ? (
                <p className="text-sm text-gray-500">No login activity recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {activity.slice(0, 10).map((a: any) => (
                    <div key={a.id} className="flex items-center justify-between text-sm border-b border-gray-50 pb-2">
                      <div>
                        <span className={`inline-block w-2 h-2 rounded-full mr-2 ${a.success ? 'bg-green-500' : 'bg-rose-500'}`} />
                        <span className="font-medium">{a.action.replace(/_/g, ' ')}</span>
                      </div>
                      <div className="text-xs text-gray-500">
                        {a.ip_address || 'unknown IP'} · {formatDate(a.created_at)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Devices */}
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-900 mb-3">Device fingerprints</h3>
              {devices.length === 0 ? (
                <p className="text-sm text-gray-500">No devices recorded.</p>
              ) : (
                <div className="space-y-2">
                  {devices.map((d: any) => (
                    <div key={d.id} className="flex items-center justify-between text-sm border-b border-gray-50 pb-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs text-gray-600">{d.user_agent || 'Unknown device'}</div>
                        <div className="text-[10px] text-gray-400">{d.fingerprint.slice(0, 24)}… · {d.ip_address || 'no IP'}</div>
                      </div>
                      <span className="text-xs text-gray-400 shrink-0">{formatDate(d.last_seen)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
