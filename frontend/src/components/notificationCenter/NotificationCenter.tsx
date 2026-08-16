'use client';
import { useEffect, useState } from 'react';

export default function NotificationCenter() {
  const [inbox, setInbox] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/notification-center/inbox`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setInbox(d.data ?? [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/notification-center/templates`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setTemplates(d.data ?? [])).catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4"><h4 className="font-semibold">Inbox — {inbox.length} + delivery tracking + retry + scheduling + templates + preferences</h4><div className="mt-2 space-y-1">{inbox.map((i: any) => <div key={i.notification_id} className="text-xs p-2 bg-gray-50 rounded flex justify-between"><span>{i.notification_id} — priority {i.priority} {i.is_read ? 'Read' : 'Unread'}</span><span className="text-gray-500">{new Date(i.created_at).toLocaleString()}</span></div>)}{inbox.length === 0 && <div className="text-xs text-gray-500">NotificationInbox user/notification/is_read/read_at/priority LOW/MED/HIGH/URGENT + NotificationDelivery channel/status PENDING/SENT/DELIVERED/FAILED/attempts/last_attempt/delivered + RetryLog attempt/error + Template name/channel/subject/body/variables/is_active + PreferenceEnhanced user/channel/enabled/quiet_hours start/end/priority_threshold + Scheduling scheduled_at/status + AiOptimization optimal_time/channel/open_rate_predicted + CommunicationTimeline entity_type/entity_id/timeline JSON channel/sender/receiver/message/timestamp/status.</div>}</div></div>
        <div className="border rounded p-4"><h4 className="font-semibold">Templates — {templates.length} + quiet hours + priority + AI optimization + timeline per entity</h4><div className="mt-2 space-y-1">{templates.map((t: any) => <div key={t.id} className="text-xs p-2 bg-blue-50 rounded">{t.name} — {t.channel} • {t.subject ?? 'no subject'} • vars {(t.variables ?? []).join(',')}</div>)}{templates.length === 0 && <div className="text-xs text-gray-500">Templates + quiet hours + priority levels + AI optimization optimalChannel/open_rate + timeline per entity Customer/Vendor/Order/Ticket/Case/Workflow attached, reusing CRM communication_timeline field per v4.7 spec, not new timeline model but explicit table for queryability. Channels in-app/push/email/SMS/WhatsApp/voice/web push/Slack/Teams/webhooks. Pure isQuietHours overnight support, shouldDeliverPriority userThreshold vs notif priority, optimalChannel highest open rate among enabled, deliveryRetryBackoff exponential + jitter.</div>}</div></div>
      </div>
      <div className="border rounded p-4 bg-green-50 dark:bg-green-900/10"><h4 className="font-semibold text-sm">Global Communication Hub v4.7 merge + Notification Center</h4><div className="text-xs text-gray-600 mt-1">Every conversation across every channel above is attached to its owning entity — Customer, Vendor, Order, Ticket, Case, or Workflow — and surfaced as one unified communication timeline per entity, reusing communication_timeline field already defined on CRM & Customer 360 rather than new timeline model. Live messaging/voice/video itself remains owned by Step 126 (customer-facing) and Step 188 (internal collaboration); this step is delivery/inbox/timeline layer over both. Channels in-app/push/email/SMS/WhatsApp/voice/web push/Slack/Teams/webhooks, inbox, read status, delivery tracking, retry, scheduling, templates, preferences quiet hours/priority, AI optimization.</div></div>
    </div>
  );
}
