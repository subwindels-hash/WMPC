'use client';

import { useMemo, useState } from 'react';
import Badge from '@/components/ui/Badge';
import Card from '@/components/ui/Card';
import type { OnlineSessionDto, RealtimePayload } from './types';

// ============================================================
// Who's Online — real-time session list (admin/super-admin only).
//
// Every field here comes from the backend's ONLINE_SELECT projection, which
// the privacy tests pin to exclude ip_hash, session_key, visitor_key,
// password, email and token columns: admins see role/device/browser/current
// page/referrer/last activity — never credentials, never raw IPs.
// ============================================================

interface WhosOnlinePanelProps {
  sessions: OnlineSessionDto[];
  counts?: RealtimePayload['counts'] | null;
  enabled: boolean;
  adminSessionsVisible: boolean;
  lastUpdatedAt: Date | null;
  modeLabel: string;
}

function roleBadgeVariant(role: string): 'info' | 'success' | 'warning' | 'default' {
  if (role === 'ADMIN' || role === 'SUPER_ADMIN') return 'warning';
  if (role === 'VENDOR') return 'success';
  if (role === 'CUSTOMER') return 'info';
  return 'default';
}

function deviceIcon(device: string | null): string {
  const value = (device || '').toUpperCase();
  if (value.includes('MOBILE')) return '📱';
  if (value.includes('TABLET')) return '📱';
  if (value.includes('DESKTOP')) return '💻';
  return '🖥️';
}

function timeAgo(iso: string): string {
  const delta = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (delta < 60) return `${delta}s ago`;
  if (delta < 3600) return `${Math.floor(delta / 60)}m ago`;
  if (delta < 86400) return `${Math.floor(delta / 3600)}h ago`;
  return `${Math.floor(delta / 86400)}d ago`;
}

export default function WhosOnlinePanel({
  sessions,
  counts,
  enabled,
  adminSessionsVisible,
  lastUpdatedAt,
  modeLabel,
}: WhosOnlinePanelProps) {
  const [filter, setFilter] = useState<'all' | 'staff' | 'customers' | 'guests'>('all');

  const filtered = useMemo(() => {
    if (filter === 'all') return sessions;
    if (filter === 'staff') return sessions.filter((s) => s.role === 'ADMIN' || s.role === 'SUPER_ADMIN' || s.role === 'VENDOR');
    if (filter === 'customers') return sessions.filter((s) => s.role === 'CUSTOMER');
    return sessions.filter((s) => s.role === 'GUEST');
  }, [sessions, filter]);

  if (!enabled) {
    return (
      <Card title="Who's Online" subtitle="Real-time sessions">
        <p className="text-sm text-gray-500">
          Real-time monitoring is switched off in Analytics Configuration. An administrator with access must
          enable it before session data is collected or shown.
        </p>
      </Card>
    );
  }

  return (
    <Card
      title="Who's Online"
      subtitle={
        lastUpdatedAt
          ? `Live · ${modeLabel} · updated ${lastUpdatedAt.toLocaleTimeString()}`
          : 'Waiting for the first snapshot…'
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="success">{counts?.total ?? sessions.length} online</Badge>
        <Badge variant="default">{counts?.guests ?? 0} guests</Badge>
        <Badge variant="info">{counts?.customers ?? 0} customers</Badge>
        <Badge variant="warning">{counts?.vendors ?? 0} vendors</Badge>
        <Badge variant="danger">{counts?.admins ?? 0} admins</Badge>
        <span className="ml-auto flex gap-1" role="group" aria-label="Filter sessions">
          {(['all', 'staff', 'customers', 'guests'] as const).map((value) => (
            <button
              key={value}
              onClick={() => setFilter(value)}
              className={`rounded px-2 py-1 text-xs capitalize ${
                filter === value ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {value}
            </button>
          ))}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
              <th className="py-2 pr-3">User</th>
              <th className="py-2 pr-3">Role</th>
              <th className="py-2 pr-3">Device</th>
              <th className="py-2 pr-3">Browser</th>
              <th className="py-2 pr-3">Current page</th>
              <th className="py-2 pr-3">Referrer</th>
              <th className="py-2 pr-3">Last activity</th>
              <th className="py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((session) => (
              <tr key={session.id} className="border-b border-gray-100 hover:bg-gray-50">
                <td className="py-2 pr-3 font-medium text-gray-800">
                  {session.user}
                  {session.accountId !== null && (
                    <span className="ml-2 text-xs font-normal text-gray-400">#{session.accountId}</span>
                  )}
                </td>
                <td className="py-2 pr-3">
                  <Badge variant={roleBadgeVariant(session.role)}>{session.role}</Badge>
                </td>
                <td className="py-2 pr-3">
                  {deviceIcon(session.device)} <span className="text-xs text-gray-500">{session.device || '—'}</span>
                </td>
                <td className="py-2 pr-3 text-gray-600">{session.browser || '—'}</td>
                <td className="py-2 pr-3">
                  <span className="block max-w-[16rem] truncate font-mono text-xs text-gray-700" title={session.currentPage || ''}>
                    {session.currentPage || '—'}
                  </span>
                  <span className="text-[11px] uppercase text-gray-400">{session.pageKind}</span>
                </td>
                <td className="py-2 pr-3 text-xs text-gray-500">{session.referrer || 'Direct'}</td>
                <td className="py-2 pr-3 text-xs text-gray-500" title={new Date(session.lastActivity).toLocaleString()}>
                  {timeAgo(session.lastActivity)}
                </td>
                <td className="py-2">
                  <Badge variant={session.status === 'online' ? 'success' : 'warning'}>
                    {session.status === 'online' ? '● Active' : '○ Inactive'}
                  </Badge>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="py-6 text-center text-sm text-gray-500">
                  No sessions match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-xs text-gray-400">
        {adminSessionsVisible
          ? 'Admin sessions are visible to your role.'
          : 'Admin sessions are hidden from your view (server-side).'}
        {' · '}IP addresses, identifiers and credentials are never shown here.
      </p>
    </Card>
  );
}
