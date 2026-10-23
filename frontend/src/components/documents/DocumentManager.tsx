'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';

type ManagedDocument = { id: number; name: string; doc_type: string; version: number; access_level: string; mime_type: string | null; file_size: number | null; file_url: string };

function message(error: unknown, fallback: string) {
  return (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || fallback;
}

export default function DocumentManager() {
  const [docs, setDocs] = useState<ManagedDocument[]>([]);
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState('contract');
  const [fileUrl, setFileUrl] = useState('');
  const [mimeType, setMimeType] = useState('application/pdf');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/enterprise/documents');
      if (!Array.isArray(response.data?.data)) throw new Error('Unexpected document response');
      setDocs(response.data.data);
    } catch (requestError) {
      setError(message(requestError, 'Documents could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const createDoc = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || !docName.trim() || !fileUrl.trim()) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await api.post('/enterprise/documents', {
        name: docName.trim(), docType, fileUrl: fileUrl.trim(), accessLevel: 'internal', mimeType,
      });
      const created = response.data?.data as ManagedDocument | undefined;
      if (!created?.id) throw new Error('Unexpected create-document response');
      setDocs(current => [created, ...current]);
      setDocName('');
      setFileUrl('');
      setNotice(`Document “${created.name}” saved.`);
    } catch (requestError) {
      setError(message(requestError, 'The document could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Documents — {docs.length} + versions + OCR + AI classification + access logs + approvals + retention + sharing + assets</h3>
        <form onSubmit={createDoc} className="mt-3 grid gap-2 md:grid-cols-2">
          <input aria-label="Document name" className="border rounded p-2 text-xs" placeholder="Document name e.g. Vendor Master Agreement" value={docName} onChange={event => setDocName(event.target.value)} required maxLength={160} />
          <select aria-label="Document type" className="border rounded p-2 text-xs" value={docType} onChange={event => setDocType(event.target.value)}>
            {['contract', 'invoice', 'kyc', 'policy', 'report', 'manual'].map(type => <option key={type} value={type}>{type}</option>)}
          </select>
          <input aria-label="Document file URL" type="url" className="border rounded p-2 text-xs" placeholder="https://example.com/document.pdf" value={fileUrl} onChange={event => setFileUrl(event.target.value)} required />
          <input aria-label="Document MIME type" className="border rounded p-2 text-xs" value={mimeType} onChange={event => setMimeType(event.target.value)} required />
          <button type="submit" disabled={saving} className="bg-black text-white px-3 py-1.5 rounded text-xs font-semibold disabled:opacity-50 md:col-span-2 md:justify-self-start">{saving ? 'Saving…' : 'Add Document'}</button>
        </form>
        {error && <div role="alert" className="mt-2 text-xs text-red-700">{error} <button type="button" className="underline" onClick={() => void load()}>Retry</button></div>}
        {notice && <p role="status" className="mt-2 text-xs text-emerald-700">{notice}</p>}
        {loading && <p className="mt-2 text-xs text-gray-500">Loading documents…</p>}
        <div className="mt-2 space-y-1">
          {docs.map(document => <div key={document.id} className="text-xs p-2 bg-gray-50 rounded"><a className="font-medium underline" href={document.file_url} target="_blank" rel="noreferrer">{document.name}</a> — {document.doc_type} v{document.version} • {document.access_level} • {document.mime_type} {document.file_size ? `${document.file_size} bytes` : ''}</div>)}
          {!loading && !error && docs.length === 0 && <div className="text-xs text-gray-500">No managed documents have been added yet.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-yellow-50 dark:bg-yellow-900/10"><h4 className="font-semibold text-sm">DAM — version control + OCR + AI classification/extraction + full-text search + watermarking + digital signatures + approval + retention + secure sharing</h4><div className="text-xs text-gray-600 mt-1">Contracts, invoices, KYC docs, certificates, reports, policies, manuals, legal docs; version control, OCR text/confidence, AI classification/extraction, full-text search, watermarking, digital signatures, approval workflow, retention, secure sharing, access logs. Reuses ManagedDocument/LegalDocument/Contract/Certificate + ProductAiAsset watermarking.</div></div>
    </div>
  );
}
