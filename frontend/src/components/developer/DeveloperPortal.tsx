'use client';
import { useEffect, useState } from 'react';

export default function DeveloperPortal() {
  const [keys, setKeys] = useState<any[]>([]);
  const [sdks, setSdks] = useState<any[]>([]);

  useEffect(()=>{ const token=localStorage.getItem('wmpc_access_token'); fetch(`${process.env.NEXT_PUBLIC_API_URL||'http://localhost:5000'}/api/v1/developer/api-keys`, { headers:{Authorization:`Bearer ${token}`}}).then(r=>r.json()).then(d=>setKeys(d.data??[])); fetch(`${process.env.NEXT_PUBLIC_API_URL||'http://localhost:5000'}/api/v1/developer/sdks`).then(r=>r.json()).then(d=>setSdks(d.data??[])).catch(()=>{}); },[]);

  return (
    <div className="space-y-4">
      <div className="border rounded p-4"><h3 className="font-semibold">API Keys + Webhooks + OAuth + SDKs (JS/TS/PHP/Python/Java/.NET + CLI v4.7 merge) + Plugins/Extensions</h3><div className="mt-2 text-xs text-gray-500">REST/GraphQL APIs, webhooks HMAC-signed via signWebhook, OAuthApps client_id/secret_hash/redirect_uris/scopes, API keys hashed scoped, SDKs language js/ts/php/python/java/.net/cli version/download_url/docs_url + language valid via sdkLanguageValid, plugins type payment/shipping/erp/crm/marketing/ai/analytics/security/tax/theme, extension marketplace app/extension/theme/workflow/dashboard/report/ai_agent/prompt/automation/connector price/version/rating/install_count/is_verified.</div>
        <div className="mt-3 grid md:grid-cols-2 gap-3"><div className="border rounded p-3"><h4 className="text-sm font-medium">API Keys — {keys.length}</h4><div className="mt-1 space-y-1">{keys.map((k:any)=><div key={k.id} className="text-xs p-1 bg-gray-50 rounded">{k.name} — {k.key_prefix}*** — scopes {(k.scopes??[]).join(',')} {k.is_active?'Active':'Revoked'}</div>)}{keys.length===0&&<div className="text-xs text-gray-500">No keys — generate via generateApiKey wmck_ + random 24 hex + hashApiKey SHA256 + prefix 12 chars, verify increments last_used_at.</div>}</div></div><div className="border rounded p-3"><h4 className="text-sm font-medium">SDKs — {sdks.length} + CLI</h4><div className="mt-1 space-y-1">{sdks.map((s:any)=><div key={s.language+'-'+s.version} className="text-xs p-1 bg-blue-50 rounded">{s.language} v{s.version} — {s.download_url||'no download'} {s.language==='cli'?'← v4.7 merge':''}</div>)}{sdks.length===0&&<div className="text-xs text-gray-500">SDKs: js/ts/php/python/java/.net/cli version/download/docs/is_active. Plugins + Extension Marketplace items verified/rating/install_count.</div>}</div></div></div>
      </div>
    </div>
  );
}
