'use client';
import { useEffect, useState } from 'react';

export default function DataGovernanceDashboard() {
  const [catalog, setCatalog] = useState<any[]>([]);
  const [quality, setQuality] = useState<any[]>([]);
  const [compliance, setCompliance] = useState<any[]>([]);
  const [assetName, setAssetName] = useState('');
  const [classification, setClassification] = useState('internal');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/data-governance/catalog`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setCatalog(d.data ?? [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/data-governance/quality-reports`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setQuality(d.data ?? [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/data-governance/compliance-reports`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setCompliance(d.data ?? [])).catch(() => {});
  }, []);

  const registerCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    const res = await fetch(`${apiUrl}/api/v1/data-governance/catalog`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name: assetName, type: 'table', location: 'postgresql://wmpc', classification, pii_fields: [] }),
    }).catch(() => null);
    if (res && res.ok) {
      const d = await res.json();
      setCatalog([d.data ?? { id: Date.now(), name: assetName, type: 'table', location: 'postgresql://wmpc', classification, pii_fields: [] }, ...catalog]);
      setAssetName('');
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={registerCatalog} className="border rounded p-3 flex flex-wrap gap-2">
        <input className="border rounded p-2 text-xs flex-1" placeholder="Catalog table/asset name" value={assetName} onChange={e => setAssetName(e.target.value)} required />
        <select className="border rounded p-2 text-xs" value={classification} onChange={e => setClassification(e.target.value)}>
          {['public', 'internal', 'confidential', 'restricted'].map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <button type="submit" className="bg-black text-white px-3 py-1.5 rounded text-xs font-semibold">Register Catalog Asset</button>
      </form>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4"><h4 className="font-semibold text-sm">Catalog — {catalog.length}</h4><div className="mt-2 space-y-1">{catalog.map((c: any) => <div key={c.id} className="text-xs p-2 bg-gray-50 rounded">{c.name} — {c.type} @ {c.location} • {c.classification} • PII: {(c.pii_fields ?? []).join(',')}</div>)}{catalog.length === 0 && <div className="text-xs text-gray-500">DataCatalog type table/column/file/api/location/owner/classification public/internal/confidential/restricted/pii_fields email/phone/address/financial/health. Pure classifyData fieldName/sampleValue → classification/confidence + PII type via regex email @, phone digits, address, card/bank, ssn/nin/bvn/passport, health.</div>}</div></div>
        <div className="border rounded p-4"><h4 className="font-semibold text-sm">Quality Reports — {quality.length}</h4><div className="mt-2 space-y-1">{quality.map((q: any) => <div key={q.id} className="text-xs p-2 bg-blue-50 rounded">{q.entity_type} — {q.metric} score {q.score}/100</div>)}{quality.length === 0 && <div className="text-xs text-gray-500">DataQualityReport entity_type/metric completeness/accuracy/consistency/timeliness/score 0-100/issues. Pure qualityScore weighted 30/30/20/20.</div>}</div></div>
        <div className="border rounded p-4"><h4 className="font-semibold text-sm">Compliance — {compliance.length}</h4><div className="mt-2 space-y-1">{compliance.map((c: any) => <div key={c.id} className="text-xs p-2 bg-green-50 rounded">{c.regulation} — {c.status} • {new Date(c.generated_at).toLocaleString()}</div>)}{compliance.length === 0 && <div className="text-xs text-gray-500">ComplianceReport regulation GDPR/CCPA/LGPD/HIPAA/PSD2/SOC2/ISO27001/status COMPLIANT/NON_COMPLIANT/PENDING/findings. Pure generateComplianceReport controls compliant/total → COMPLIANT/PARTIAL/NON_COMPLIANT.</div>}</div></div>
      </div>
      <div className="border rounded p-4 bg-yellow-50 dark:bg-yellow-900/10">
        <h4 className="font-semibold text-sm">Lineage + Retention + Residency + Masking + Anonymization + Consent + Privacy</h4>
        <div className="text-xs text-gray-600 mt-1 space-y-1">
          <div>DataLineage source/target/transformation, RetentionPolicy entity_type/retention_days/action archive/delete/anonymize via evaluateRetention daysOld vs retention, DataResidency entity_type/region/country_code/is_allowed via checkResidency, DataMaskingRule field/masking_type full/partial/hash/pattern via maskField, DataAnonymizationLog entity_type/entity_id/original_hash via anonymize hash, DataQualityReport, ComplianceReport, ConsentRecord, DataRequest GDPR right to access/delete/portable, Privacy Dashboard, Data Requests, Consent Management.</div>
          <div>Reuses LegalDocument/DataRequest/Consent. PII types: {['email','phone','address','financial','health','government_id','biometric'].join(', ')}. Classifications: public/internal/confidential/restricted.</div>
        </div>
      </div>
    </div>
  );
}
