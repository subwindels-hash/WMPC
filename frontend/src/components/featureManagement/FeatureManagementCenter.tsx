'use client';
import { useEffect, useState } from 'react';

export default function FeatureManagementCenter() {
  const [flags, setFlags] = useState<any[]>([]);
  const [killSwitches, setKillSwitches] = useState<any[]>([]);
  const [flagKey, setFlagKey] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/feature-flags`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setFlags(d.data ?? [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/feature-management/kill-switches`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setKillSwitches(d.data ?? [])).catch(() => {});
  }, []);

  const createFlag = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    const res = await fetch(`${apiUrl}/api/v1/feature-flags`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ key: flagKey, label: flagKey, enabled: true, rollout_percentage: 100 }),
    }).catch(() => null);
    if (res && res.ok) {
      const d = await res.json();
      setFlags([d.data ?? { key: flagKey, label: flagKey, enabled: true, rollout_percentage: 100 }, ...flags]);
      setFlagKey('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold">Feature Flags + Rollouts + Kill Switches — {flags.length} flags, {killSwitches.length} kill switches</h4>
          <form onSubmit={createFlag} className="mt-2 flex gap-2">
            <input className="border rounded p-1.5 text-xs flex-1" placeholder="flag_key e.g. checkout_v2" value={flagKey} onChange={e => setFlagKey(e.target.value)} required />
            <button type="submit" className="bg-black text-white px-3 py-1 rounded text-xs font-semibold">Add Flag</button>
          </form>
          <div className="mt-2 space-y-1">{flags.map((f: any) => <div key={f.id || f.key} className="text-xs p-2 bg-gray-50 rounded flex justify-between"><span>{f.key || f.name} — {f.enabled ? 'Enabled' : 'Disabled'} {f.rollout_percentage ? `${f.rollout_percentage}%` : ''}</span><span className="text-gray-500">{f.label || ''}</span></div>)}{flags.length === 0 && <div className="text-xs text-gray-500">FeatureFlag key/label/description/enabled/rollout_percentage/ab_variants + FeatureRollout flag_id/strategy canary/blue_green/percentage/tenant_specific/config percentage/tenants/regions/status DRAFT/RUNNING/COMPLETED/ROLLED_BACK + KillSwitch flag_id/reason/triggered_by/is_active + rolloutPercentage deterministic hash bucket: user falls in rollout if hash % 100 less than percentage, canaryTraffic total*canaryPercent, killSwitchActive.</div>}</div>
        </div>
        <div className="border rounded p-4"><h4 className="font-semibold">Accessibility WCAG 2.2 AA + Sustainability Carbon/ESG</h4><div className="text-xs text-gray-500 mt-2 space-y-1"><div>AccessibilityAudit url/wcag_version level A/AA/AAA/status PASS/FAIL/issues rule/impact/description/score 0-100 via evaluateAccessibility critical 25 serious 10 moderate 3 minor 1. WCAG 2.2 AA: screen reader, keyboard nav, high contrast, reduced motion, captions, focus mgmt, accessible forms/charts/tables.</div><div>SustainabilityMetric metric_type carbon_footprint/energy_consumption/packaging/green_shipping/esg/value/unit/period/region, CarbonFootprint scope scope1/2/3/source infra/shipping/packaging/co2e_kg/period via calculateCarbonFootprint distance*weight*transportFactor + packaging, EsgReport period/environmental/social/governance/overall/data via esgScore 40/30/30 LEADER above 80 LAGGARD below 50, SustainablePackaging order_id/material/is_recyclable/carbon_saved_kg. Pure rolloutPercentage, canaryTraffic, evaluateAccessibility, calculateCarbonFootprint, esgScore, killSwitchActive.</div></div></div>
      </div>
    </div>
  );
}
