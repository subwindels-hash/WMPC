'use client';
import { useCallback, useEffect, useState } from 'react';

export default function EnterpriseIamManager() {
  const [abac, setAbac] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [elevations, setElevations] = useState<any[]>([]);
  const [requestedRole, setRequestedRole] = useState('SUPER_ADMIN');
  const [reason, setReason] = useState('');

  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');

  const load = useCallback(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${apiUrl}/api/v1/iam/abac-policies`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setAbac(d.data ?? [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/security/devices`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setDevices(d.data ?? [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/enterprise/elevations`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setElevations(d.data ?? [])).catch(() => {});
  }, [apiUrl]);

  useEffect(() => {
    load();
  }, [load]);

  const requestElevation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    const token = localStorage.getItem('wmpc_access_token');
    await fetch(`${apiUrl}/api/v1/enterprise/elevations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ requestedRole, reason: reason.trim(), durationMinutes: 60 }),
    }).catch(() => {});
    setReason('');
    load();
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">ABAC / PBAC Policies + Device Trust + Elevation + Federation + MFA + Sessions + Risk-Adaptive</h3>
        <form onSubmit={requestElevation} className="mt-3 grid sm:grid-cols-3 gap-2">
          <select value={requestedRole} onChange={e => setRequestedRole(e.target.value)} className="border rounded px-2 py-1.5 text-xs">
            <option value="SUPER_ADMIN">SUPER_ADMIN (JIT 60m)</option>
            <option value="FINANCE_ADMIN">FINANCE_ADMIN (JIT 60m)</option>
            <option value="SECURITY_AUDITOR">SECURITY_AUDITOR (JIT 60m)</option>
          </select>
          <input value={reason} onChange={e => setReason(e.target.value)} placeholder="Incident / audit justification" className="border rounded px-2 py-1.5 text-xs" />
          <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white">Request JIT Elevation</button>
        </form>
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
      <div className="border rounded p-4 bg-primary-50 dark:bg-primary-900/10">
        <h4 className="font-semibold text-sm">SSO / SAML / OIDC / OAuth + RBAC + ABAC + PBAC + MFA + Device Trust + Session + Risk-Adaptive</h4>
        <div className="text-xs text-gray-600 mt-1">Extends RBAC into ABAC + PBAC, MFA, SSO SAML 2.0/OIDC/OAuth 2.0, identity federation, temporary/approval-based elevation, device trust, session mgmt, risk-based/adaptive authentication. Reuses Role/Permission/SsoConfig/DeviceFingerprint/LoginActivity/RefreshToken/ApiKey/OAuthApp. Pure deviceTrust score, elevation request, riskAdaptiveAuth risk factors new_device/new_location/velocity/failed_attempts → risk_score → ALLOW/REQUIRE_MFA/BLOCK.</div>
      </div>
    </div>
  );
}

