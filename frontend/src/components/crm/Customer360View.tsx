'use client';
import { useState } from 'react';

export default function Customer360View() {
  const [userId, setUserId] = useState('1');
  const [profile, setProfile] = useState<any>(null);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [churnResult, setChurnResult] = useState<any>(null);
  const [segmentName, setSegmentName] = useState('');

  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');

  const load = async () => {
    const token = localStorage.getItem('wmpc_access_token');
    const p = await fetch(`${apiUrl}/api/v1/crm/profiles/${userId}`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => d.data).catch(() => null);
    setProfile(p);
    const t = await fetch(`${apiUrl}/api/v1/crm/profiles/${userId}/timeline?limit=20`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => d.data).catch(() => []);
    setTimeline(t ?? []);
  };

  const runChurnPrediction = async () => {
    const token = localStorage.getItem('wmpc_access_token');
    const res = await fetch(`${apiUrl}/api/v1/crm/churn/${userId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ daysSinceLastOrder: 14, avgDaysBetweenOrders: 30 }),
    }).then(r => r.json()).catch(() => null);
    if (res?.data) setChurnResult(res.data);
    await load();
  };

  const createSegment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!segmentName.trim()) return;
    const token = localStorage.getItem('wmpc_access_token');
    await fetch(`${apiUrl}/api/v1/enterprise/crm/segments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: segmentName.trim(), criteria: { rfm: 'Champions' } }),
    }).catch(() => {});
    setSegmentName('');
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4 flex flex-wrap gap-2">
        <input className="border rounded p-2 flex-1 text-sm" placeholder="User ID e.g. 1" value={userId} onChange={e => setUserId(e.target.value)} />
        <button type="button" onClick={load} className="bg-black text-white px-4 py-2 rounded text-xs font-medium">Load 360 Profile</button>
        <button type="button" onClick={() => void runChurnPrediction()} className="border px-3 py-2 rounded text-xs font-medium hover:bg-gray-50">Run Churn Prediction</button>
      </div>
      <form onSubmit={createSegment} className="border rounded p-3 flex gap-2">
        <input value={segmentName} onChange={e => setSegmentName(e.target.value)} placeholder="New RFM segment name (e.g. High-LTV Champions)" className="border rounded px-2.5 py-1.5 text-xs flex-1" />
        <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white">Create Segment</button>
      </form>
      {churnResult && (
        <div className="border rounded p-3 bg-amber-50 text-xs">
          Churn prediction updated: <strong>{churnResult.churn_level ?? churnResult.level ?? 'LOW'}</strong> (risk score: {churnResult.churn_risk ?? churnResult.risk ?? 0})
        </div>
      )}
      {profile ? (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="border rounded p-4">
            <h4 className="font-semibold">Customer 360 — LTV, churn risk, AI score, segments, preferred channels</h4>
            <div className="mt-2 text-xs space-y-1">
              <div>LTV: ₦{profile.ltv} • Churn risk: {profile.churn_risk} ({profile.churn_level}) • AI score: {profile.ai_customer_score}/100</div>
              <div>Segments: {(profile.segments ?? []).join(', ') || 'None'} • Preferred: {(profile.preferred_channels ?? []).join(', ')}</div>
              <div>Purchase history: {(profile.purchase_history ?? []).length} orders • Browsing: {(profile.browsing_history ?? []).length} views • Wishlist: {(profile.wishlist ?? []).length} • Cart: {JSON.stringify(profile.cart).slice(0, 60)}</div>
              <div>Support tickets: {profile.support_tickets_count} • Refunds/Returns: {profile.refunds_returns_count} • Loyalty: {profile.loyalty_points}</div>
              <div className="mt-2 text-gray-500">Pure helpers: calculateLTV (total/months*12), calculateChurnRisk (daysSinceLast/avgDays + satisfaction), autoSegmentRFM (recency/frequency/monetary → Champions/Loyal/Potential/Needs Attention/At Risk), aiCustomerScore (ltv 30 + churnPenalty 25 + satisfaction 20 + loyalty 15 + supportPenalty 10), suggestCampaign (winback/re-engagement/vip/referral/nurture), identifyUpsell (top category potential 30%).</div>
            </div>
          </div>
          <div className="border rounded p-4">
            <h4 className="font-semibold">Communication Timeline + Interactions + Churn Prediction</h4>
            <div className="mt-2 space-y-2 max-h-64 overflow-y-auto">
              {timeline.map((ev: any) => (
                <div key={ev.id} className="text-xs p-2 bg-gray-50 rounded flex justify-between">
                  <span>{ev.interaction_type} {ev.entity_type ? `(${ev.entity_type} ${ev.entity_id})` : ''}</span>
                  <span className="text-gray-500">{new Date(ev.created_at).toLocaleString()}</span>
                </div>
              ))}
              {timeline.length === 0 && <div className="text-xs text-gray-500">No interactions — CustomerInteraction user_id/interaction_type purchase/view/cart/wishlist/support/refund/loyalty/entity_type/id/metadata. Churn prediction factors daysSinceLastOrder/avgDaysBetween/ltv/satisfaction → churn_level + predicted_churn_date.</div>}
            </div>
          </div>
        </div>
      ) : (
        <div className="border rounded p-6 text-center text-xs text-gray-500">Enter User ID and load 360 profile — purchase/browsing/wishlist/cart history, communication timeline, support tickets, refunds/returns, loyalty/rewards, LTV, churn risk, segments, campaign history, preferred channels, AI customer score. AI CRM: auto-segments RFM, predicts churn, suggests campaigns/offers, identifies upsell, generates insights. Reuses CustomerSegment/AnalyticsEvent/Campaign/Loyalty/Dispute/Refund/Review/Wishlist/Cart/NotificationPreference.</div>
      )}
    </div>
  );
}

