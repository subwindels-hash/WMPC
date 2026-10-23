'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';

type FeatureFlag = { id?: number; key: string; label?: string; enabled: boolean; rollout_percentage?: number; rolloutPercentage?: number };
type KillSwitch = { id: number; reason?: string; is_active?: boolean };

function errorMessage(error: unknown, fallback: string): string {
  const responseMessage = (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
  return responseMessage || (error instanceof Error ? error.message : '') || fallback;
}

export default function FeatureManagementCenter() {
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [killSwitches, setKillSwitches] = useState<KillSwitch[]>([]);
  const [flagKey, setFlagKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [flagResponse, killSwitchResponse] = await Promise.all([
        api.get('/feature-flags/admin'),
        api.get('/feature-management/kill-switches'),
      ]);
      const flagData = flagResponse.data?.data;
      const killSwitchData = killSwitchResponse.data?.data;
      if (!Array.isArray(flagData) || !Array.isArray(killSwitchData)) throw new Error('The server returned an unexpected feature-management response.');
      setFlags(flagData);
      setKillSwitches(killSwitchData);
    } catch (error) {
      setLoadError(errorMessage(error, 'Feature management could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const createFlag = async (event: React.FormEvent) => {
    event.preventDefault();
    const key = flagKey.trim();
    if (!key || saving) return;
    setSaving(true);
    setActionError('');
    setNotice('');
    try {
      const response = await api.post('/feature-flags/admin', {
        key,
        label: key,
        enabled: true,
        rolloutPercentage: 100,
      });
      const created = response.data?.data as FeatureFlag | undefined;
      if (!created?.key) throw new Error('The server returned an unexpected feature flag.');
      setFlags((current) => [created, ...current.filter((flag) => flag.key !== created.key)]);
      setFlagKey('');
      setNotice(`Feature flag “${created.key}” saved.`);
    } catch (error) {
      setActionError(errorMessage(error, 'The feature flag could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold">Feature Flags + Rollouts + Kill Switches — {flags.length} flags, {killSwitches.length} kill switches</h4>
          <form onSubmit={createFlag} className="mt-2 flex gap-2">
            <input aria-label="Feature flag key" className="border rounded p-1.5 text-xs flex-1" placeholder="flag_key e.g. checkout_v2" value={flagKey} onChange={event => setFlagKey(event.target.value)} required maxLength={80} />
            <button type="submit" disabled={saving} className="bg-black text-white px-3 py-1 rounded text-xs font-semibold disabled:opacity-50">{saving ? 'Saving…' : 'Add Flag'}</button>
          </form>
          {actionError && <p role="alert" className="mt-2 text-xs text-red-700">{actionError}</p>}
          {notice && <p role="status" className="mt-2 text-xs text-emerald-700">{notice}</p>}
          {loadError && <div role="alert" className="mt-2 text-xs text-red-700">{loadError} <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button></div>}
          {loading && <p className="mt-2 text-xs text-gray-500">Loading feature flags…</p>}
          <div className="mt-2 space-y-1">
            {flags.map((flag) => <div key={flag.id || flag.key} className="text-xs p-2 bg-gray-50 rounded flex justify-between"><span>{flag.key} — {flag.enabled ? 'Enabled' : 'Disabled'} {(flag.rollout_percentage ?? flag.rolloutPercentage) !== undefined ? `${flag.rollout_percentage ?? flag.rolloutPercentage}%` : ''}</span><span className="text-gray-500">{flag.label || ''}</span></div>)}
            {!loading && !loadError && flags.length === 0 && <div className="text-xs text-gray-500">No feature flags have been configured yet.</div>}
          </div>
        </div>
        <div className="border rounded p-4"><h4 className="font-semibold">Accessibility WCAG 2.2 AA + Sustainability Carbon/ESG</h4><div className="text-xs text-gray-500 mt-2 space-y-1"><div>AccessibilityAudit url/wcag_version level A/AA/AAA/status PASS/FAIL/issues rule/impact/description/score 0-100 via evaluateAccessibility critical 25 serious 10 moderate 3 minor 1. WCAG 2.2 AA: screen reader, keyboard nav, high contrast, reduced motion, captions, focus mgmt, accessible forms/charts/tables.</div><div>SustainabilityMetric metric_type carbon_footprint/energy_consumption/packaging/green_shipping/esg/value/unit/period/region, CarbonFootprint scope scope1/2/3/source infra/shipping/packaging/co2e_kg/period via calculateCarbonFootprint distance*weight*transportFactor + packaging, EsgReport period/environmental/social/governance/overall/data via esgScore 40/30/30 LEADER above 80 LAGGARD below 50, SustainablePackaging order_id/material/is_recyclable/carbon_saved_kg. Pure rolloutPercentage, canaryTraffic, evaluateAccessibility, calculateCarbonFootprint, esgScore, killSwitchActive.</div></div></div>
      </div>
    </div>
  );
}
