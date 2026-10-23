'use client';
import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';

export default function EnterpriseIamManager() {
  const userId = useSelector((state: RootState) => state.auth.user?.id);
  const [abac, setAbac] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [elevations, setElevations] = useState<any[]>([]);
  const [requestedRole, setRequestedRole] = useState('SUPER_ADMIN');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [abacResponse, deviceResponse, elevationResponse] = await Promise.all([
        api.get('/enterprise/iam/abac-policies'),
        api.get('/security/devices'),
        api.get('/enterprise/elevations'),
      ]);
      if (!Array.isArray(abacResponse.data?.data) || !Array.isArray(deviceResponse.data?.data) || !Array.isArray(elevationResponse.data?.data)) {
        throw new Error('Unexpected IAM response');
      }
      setAbac(abacResponse.data.data);
      setDevices(deviceResponse.data.data);
      setElevations(elevationResponse.data.data);
    } catch (error: any) {
      setLoadError(error?.response?.data?.error?.message || 'IAM data could not be loaded.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const requestElevation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || !userId || saving) return;
    setSaving(true);
    setActionError('');
    setNotice('');
    try {
      const response = await api.post('/enterprise/elevations', {
        userId,
        requestedRole,
        reason: reason.trim(),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      });
      const created = response.data?.data;
      if (!created?.id) throw new Error('Unexpected elevation response');
      setReason('');
      setNotice(`Elevation request #${created.id} submitted for approval.`);
      await load();
    } catch (error: any) {
      setActionError(error?.response?.data?.error?.message || 'The elevation request could not be submitted.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">ABAC / PBAC Policies + Device Trust + Elevation + Federation + MFA + Sessions + Risk-Adaptive</h3>
        <form onSubmit={requestElevation} className="mt-3 grid sm:grid-cols-3 gap-2">
          <select aria-label="Requested elevation role" value={requestedRole} onChange={e => setRequestedRole(e.target.value)} className="border rounded px-2 py-1.5 text-xs">
            <option value="SUPER_ADMIN">SUPER_ADMIN (JIT 60m)</option>
            <option value="FINANCE_ADMIN">FINANCE_ADMIN (JIT 60m)</option>
            <option value="SECURITY_AUDITOR">SECURITY_AUDITOR (JIT 60m)</option>
          </select>
          <input aria-label="Elevation justification" value={reason} onChange={e => setReason(e.target.value)} placeholder="Incident / audit justification" className="border rounded px-2 py-1.5 text-xs" required maxLength={500} />
          <button type="submit" disabled={saving || !userId} className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">{saving ? 'Submitting…' : 'Request JIT Elevation'}</button>
        </form>
        {actionError && <p role="alert" className="mt-2 text-xs text-red-700">{actionError}</p>}
        {loadError && <div role="alert" className="mt-2 text-xs text-red-700">{loadError} <button type="button" className="underline" onClick={() => void load()}>Retry</button></div>}
        {notice && <p role="status" className="mt-2 text-xs text-emerald-700">{notice}</p>}
        <div className="mt-3 grid md:grid-cols-2 gap-4">
          <div>
            <h4 className="text-sm font-medium">ABAC Policies ({abac.length}) &amp; Elevations ({elevations.length})</h4>
            <div className="mt-2 space-y-2">
              {abac.map((p: any) => (
                <div key={p.id} className="text-xs p-2 bg-gray-50 rounded">
                  <div className="font-medium">{p.name} — {p.resource}:{p.action} — {p.effect} {p.is_active ? 'Active' : 'Inactive'}</div>
                  <div className="text-gray-500">Conditions: {JSON.stringify(p.conditions).slice(0, 80)}</div>
                </div>
              ))}
              {elevations.slice(0, 3).map((el: any) => (
                <div key={el.id} className="text-xs p-2 bg-amber-50 rounded">
                  <div className="font-medium">JIT {el.requested_role || el.requestedRole} — {el.status}</div>
                  <div className="text-gray-500">{el.reason}</div>
                </div>
              ))}
              {abac.length === 0 && elevations.length === 0 && <div className="text-xs text-gray-500">ABAC: resource/action/conditions attributes user/resource/environment/time/effect ALLOW/DENY. PBAC: permissions + conditions. Pure evaluateAbac (attributes), evaluatePbac.</div>}
            </div>
          </div>
          <div>
            <h4 className="text-sm font-medium">Device Trust ({devices.length}) + Sessions + Risk</h4>
            <div className="mt-2 space-y-2">
              <div className="text-xs p-2 bg-blue-50 rounded">DeviceTrust: user_id/fingerprint/device_name/trust_level LOW/MED/HIGH/TRUSTED/last_seen/is_trusted unique user+fingerprint. DeviceTrust score pure.</div>
              <div className="text-xs p-2 bg-yellow-50 rounded">TemporaryElevation: requested_role/reason/status PENDING/APPROVED/REJECTED/EXPIRED/expires_at. IdentityFederation provider google/microsoft/okta/auth0/custom/external_id/email unique.</div>
              <div className="text-xs p-2 bg-green-50 rounded">MfaPolicy: required_for_roles/methods SMS/TOTP/EMAIL/PUSH/is_enforced. SessionManagement session_id unique/device_fingerprint/ip/location/risk_score/is_active. RiskAdaptiveAuth risk_factors new_device/new_location/velocity/failed_attempts/risk_score/action ALLOW/REQUIRE_MFA/BLOCK.</div>
            </div>
          </div>
        </div>
      </div>
      <div className="border rounded p-4 bg-[#E5E7EB] dark:bg-slate-800/60">
        <h4 className="font-semibold text-sm">SSO / SAML / OIDC / OAuth + RBAC + ABAC + PBAC + MFA + Device Trust + Session + Risk-Adaptive</h4>
        <div className="text-xs text-gray-600 mt-1">Extends RBAC into ABAC + PBAC, MFA, SSO SAML 2.0/OIDC/OAuth 2.0, identity federation, temporary/approval-based elevation, device trust, session mgmt, risk-based/adaptive authentication. Reuses Role/Permission/SsoConfig/DeviceFingerprint/LoginActivity/RefreshToken/ApiKey/OAuthApp. Pure deviceTrust score, elevation request, riskAdaptiveAuth risk factors new_device/new_location/velocity/failed_attempts → risk_score → ALLOW/REQUIRE_MFA/BLOCK.</div>
      </div>
    </div>
  );
}

