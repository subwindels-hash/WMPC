'use client';
import { useEffect, useState } from 'react';

export default function DocumentManager() {
  const [docs, setDocs] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/documents`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setDocs(d.data ?? [])).catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <div className="border rounded p-4"><h3 className="font-semibold">Documents — {docs.length} + versions + OCR + AI classification + access logs + approvals + retention + sharing + assets</h3><div className="mt-2 space-y-1">{docs.map((d: any) => <div key={d.id} className="text-xs p-2 bg-gray-50 rounded">{d.name} — {d.doc_type} v{d.version} • {d.access_level} • {d.mime_type} {d.file_size ? `${d.file_size} bytes` : ''}</div>)}{docs.length === 0 && <div className="text-xs text-gray-500">ManagedDocument name/doc_type file_url/file_size/mime_type/version/tags/metadata/access_level public/internal/confidential/restricted + DocumentVersion version/file_url/changes + DocumentOcr ocr_text/confidence + DocumentAiClassification classification contract/invoice/kyc/policy/report/manual/confidence/extracted_fields + DocumentAccessLog action view/download/share/edit + DocumentApproval approver/status PENDING/APPROVED/REJECTED/comments + DocumentRetention retain_until/action archive/delete + DocumentSharing shared_with/permission view/edit/expires + DigitalAsset name/type image/video/audio/doc/url/tags/metadata/access_level + full-text search + watermarking + digital signatures. Pure ocrConfidence, classificationScore, retentionAction, sharing permission, approval workflow.</div>}</div></div>
      <div className="border rounded p-4 bg-yellow-50 dark:bg-yellow-900/10"><h4 className="font-semibold text-sm">DAM — version control + OCR + AI classification/extraction + full-text search + watermarking + digital signatures + approval + retention + secure sharing</h4><div className="text-xs text-gray-600 mt-1">Contracts, invoices, KYC docs, certificates, reports, policies, manuals, legal docs; version control, OCR text/confidence, AI classification/extraction, full-text search, watermarking, digital signatures, approval workflow, retention, secure sharing, access logs. Reuses ManagedDocument/LegalDocument/Contract/Certificate + ProductAiAsset watermarking.</div></div>
    </div>
  );
}
