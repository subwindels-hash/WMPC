'use client';
import { useEffect, useState } from 'react';

export default function EnterpriseIamManager() {
  const [abac, setAbac] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/iam/abac-policies`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setAbac(d.data ?? [])).catch(() => {});
    // Device trust via existing DeviceFingerprint
    fetch(`${apiUrl}/api/v1/security/device-fingerprints`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setDevices(d.data ?? [])).catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">ABAC / PBAC Policies + Device Trust + Elevation + Federation + MFA + Sessions + Risk-Adaptive</h3>
        <div className="mt-3 grid md:grid-cols-2 gap-4">
          <div>
            <h4 className="text-sm font-medium">ABAC Policies — {abac.length}</h4>
            <div className="mt-2 space-y-2">
              {abac.map((p: any) => (
                <div key={p.id} className="text-xs p-2 bg-gray-50 rounded">
                  <div className="font-medium">{p.name} — {p.resource}:{p.action} — {p.effect} {p.is_active ? 'Active' : 'Inactive'}</div>
                  <div className="text-gray-500">Conditions: {JSON.stringify(p.conditions).slice(0, 80)}</div>
                </div>
              ))}
              {abac.length === 0 && <div className="text-xs text-gray-500">ABAC: resource/action/conditions attributes user/resource/environment/time/effect ALLOW/DENY. PBAC: permissions + conditions. Pure evaluateAbac (attributes), evaluatePbac.</div>}
            </div>
          </div>
          <div>
            <h4 className="text-sm font-medium">Device Trust + Sessions + Risk</h4>
            <div className="mt-2 space-y-2">
              <div className="text-xs p-2 bg-blue-50 rounded">DeviceTrust: user_id/fingerprint/device_name/trust_level LOW/MED/HIGH/TRUSTED/last_seen/is_trusted unique user+fingerprint. DeviceTrust score pure.</div>
              <div className="text-xs p-2 bg-yellow-50 rounded">TemporaryElevation: requested_role/reason/status PENDING/APPROVED/REJECTED/EXPIRED/expires_at. IdentityFederation provider google/microsoft/okta/auth0/custom/external_id/email unique.</div>
              <div className="text-xs p-2 bg-green-50 rounded">MfaPolicy: required_for_roles/methods SMS/TOTP/EMAIL/PUSH/is_enforced. SessionManagement session_id unique/device_fingerprint/ip/location/risk_score/is_active. RiskAdaptiveAuth risk_factors new_device/new_location/velocity/failed_attempts/risk_score/action ALLOW/REQUIRE_MFA/BLOCK.</div>
            </div>
          </div>
        </div>
      </div>
      <div className="border rounded p-4 bg-purple-50 dark:bg-purple-900/10">
        <h4 className="font-semibold text-sm">SSO / SAML / OIDC / OAuth + RBAC + ABAC + PBAC + MFA + Device Trust + Session + Risk-Adaptive</h4>
        <div className="text-xs text-gray-600 mt-1">Extends RBAC into ABAC + PBAC, MFA, SSO SAML 2.0/OIDC/OAuth 2.0, identity federation, temporary/approval-based elevation, device trust, session mgmt, risk-based/adaptive authentication. Reuses Role/Permission/SsoConfig/DeviceFingerprint/LoginActivity/RefreshToken/ApiKey/OAuthApp. Pure deviceTrust score, elevation request, riskAdaptiveAuth risk factors new_device/new_location/velocity/failed_attempts → risk_score → ALLOW/REQUIRE_MFA/BLOCK.</div>
      </div>
    </div>
  );
}
