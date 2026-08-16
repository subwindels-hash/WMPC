'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 170 pure helpers (mirror of backend/src/services/integrationGateway.service.ts)
function apiGatewayRouting(endpoint: string, targetService: string, config: { rate_limit?: number; auth?: string; cors?: string }) {
  return { route: `/api/v1/${endpoint}`, target: targetService, protected: !!config.auth };
}
function lifecycleStage(version: string, stage: string) {
  return { isProduction: stage === 'production', isDeprecated: stage === 'deprecated' };
}
function cryptoAgility(algorithm: string, type: string, status: string) {
  return { shouldMigrate: status === 'DEPRECATED' || (type === 'classic' && algorithm.includes('RSA')), isPostQuantum: type === 'post_quantum' };
}
function adrStatus(status: string) {
  return { isAccepted: status === 'ACCEPTED', isDeprecated: status === 'DEPRECATED' };
}

export default function IntegrationGatewayManager() {
  const [gateways, setGateways] = useState<any[]>([]);
  const [adrs, setAdrs] = useState<any[]>([]);
  const [gwName, setGwName] = useState('orders-api');
  const [endpoint, setEndpoint] = useState('orders');
  const [targetService, setTargetService] = useState('order-service');
  const [adrTitle, setAdrTitle] = useState('Adopt post-quantum signature migration path');
  const [adrDecision, setAdrDecision] = useState('Dilithium + Falcon hybrid for new signing keys by 2026-Q4');
  const [algorithm, setAlgorithm] = useState('RSA-2048');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => { /* POST-created only */ }, []);

  const createGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/integration-gateway/gateways`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name: gwName, endpoint, targetService, config: { rate_limit: 100, auth: 'jwt', cors: 'restricted', circuit_breaker: { threshold: 5, timeoutMs: 30000 } } }),
    });
    if (res.ok) { const d = await res.json(); setGateways([d.data, ...gateways]); setMsg(`API gateway ${gwName} → ${targetService}`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const createAdr = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/integration-gateway/adrs`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ title: adrTitle, context: 'Post-quantum readiness required for signing keys', decision: adrDecision, status: 'PROPOSED', tags: ['cryptography', 'security'] }),
    });
    if (res.ok) { const d = await res.json(); setAdrs([d.data, ...adrs]); setMsg(`ADR "${adrTitle}" recorded (${d.data.status})`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const rt = apiGatewayRouting(endpoint, targetService, { rate_limit: 100, auth: 'jwt' });
  const ls = lifecycleStage('v2.1.0', 'production');
  const cqType = algorithm.startsWith('ML-') || algorithm.startsWith('SLH-') ? 'post_quantum' : 'classic';
  const cq = cryptoAgility(algorithm, cqType, 'ACTIVE');

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">API Gateway — {gateways.length} (routing / lifecycle / marketplace / analytics / monetization)</h3>
          <form onSubmit={createGateway} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={gwName} onChange={e => setGwName(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={endpoint} onChange={e => setEndpoint(e.target.value)} title="endpoint" required />
            <input className="border rounded p-2 flex-1" value={targetService} onChange={e => setTargetService(e.target.value)} title="target service" required />
            <button className="bg-black text-white px-3 rounded">Create Gateway</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {gateways.map((g: any) => (
              <div key={g.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{g.name} — /{g.endpoint}</span><span className="text-gray-500">→ {g.target_service} • {g.is_active ? 'active' : 'inactive'}</span></div>
            ))}
            {gateways.length === 0 && <div className="text-gray-500">ApiGateway name unique/endpoint/target_service/config rate_limit+auth jwt|key|none+cors+circuit_breaker/is_active. apiGatewayRouting builds the protected route; ApiLifecycle version/stage dev|staging|production|deprecated; ApiMarketplace name/pricing/is_public; ApiAnalytics calls_count/avg_latency/error_rate per period; ApiMonetization pricing_model free|paid|usage-based/price.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
          <h3 className="font-semibold">Architecture Decision Records — {adrs.length}</h3>
          <form onSubmit={createAdr} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={adrTitle} onChange={e => setAdrTitle(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Record ADR</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {adrs.map((a: any) => (
              <div key={a.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{a.title}</span><span className="text-gray-500">{a.status} • {a.tags?.join(', ') ?? ''}</span></div>
            ))}
            {adrs.length === 0 && <div className="text-gray-500">Adr title unique/context/decision/consequences/status PROPOSED→ACCEPTED→DEPRECATED/tags/created_by — adrStatus/isAccepted. Fed into Metadata & Architecture Repository (Step 180) and this repo&apos;s ARCH_DECISION_LOG discipline.</div>}
          </div>
          <div className="text-xs mt-2"><b>{adrTitle}</b> — decision: {adrDecision}</div>
        </div>
      </div>
      <div className="grid md:grid-cols-4 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Routing & Lifecycle</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>GET <b>{rt.route}</b> → <b>{rt.target}</b> ({rt.protected ? 'JWT protected' : 'public'})</div>
            <div className="text-gray-500">v2.1.0 PRODUCTION → deprecated? <b>{String(ls.isDeprecated)}</b> — lifecycleStage. WebhookGateway name/url/events/secret HMAC; EventStreaming topic/type/partitions/retention_days; ServiceMesh service_name/mesh_config (mTLS, canary weight); MessageBroker name/type redis|rabbitmq|kafka/config — reuses existing Redis+Bull/RabbitMQ, no second broker.</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Future Cryptography (post-quantum readiness)</h4>
          <select className="border rounded p-2 mt-2 text-xs w-full" value={algorithm} onChange={e => setAlgorithm(e.target.value)}>{['RSA-2048','RSA-3072','ECDSA-P256','ML-DSA-65','ML-KEM-768','SLH-DSA-128s'].map(a => <option key={a} value={a}>{a}</option>)}</select>
          <div className={`text-xs mt-2 font-medium ${cq.shouldMigrate ? 'text-red-600' : 'text-green-600'}`}>
            {algorithm} signing → {cq.shouldMigrate ? '⚠ migrate to post-quantum (key rotation + algorithm migration)' : '✓ post-quantum ready'} (cryptoAgility)
          </div>
          <div className="text-xs text-gray-500 mt-1">FutureCryptography algorithm unique/type signing|encryption|kex/status/migration_plan — auto key rotation reuses Secrets Step 175 + key mgmt Session 3, no second KMS.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">SDLC • Threat Model • Change • Release</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>sdlChecklist(phase) returns phase-specific security checklist; SecureDevelopmentLifecycle phase unique/practices/checklist JSON; ThreatModel system/diagram_url/threats STRIDE.</div>
            <div className="text-gray-500">ChangeManagement type standard|emergency|major/status DRAFT→APPROVED→IMPLEMENTED; ReleaseManagement version/notes/status DRAFT→RELEASED→DEPLOYED/deployed_at; IncidentResponsePlaybook incident_type/steps JSON; Runbook title/category/steps — runbooks auto-attach to observability Step 148 incidents.</div>
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">BC/DR • Capacity • SLO • PRR</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>BusinessContinuityPlan rto_minutes/rpo_minutes/steps/last_tested_at — DR reuses Backup/DR Step 148; CapacityPlanning current/predicted/growth_rate per service.</div>
            <div className="text-gray-500">SloSliSla service/slo_type availability|latency|error_rate/target/current/status MEETING→BREACHED; ProductionReadinessReview checklist/approvals/blockers — gates releases. IntegrationDesigner name/flow JSON drag-drop; PartnerPortal partner_id/name/apis/status.</div>
          </div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
