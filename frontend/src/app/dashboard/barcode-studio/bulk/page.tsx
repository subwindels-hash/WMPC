'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import StudioShell from '@/components/barcodeStudio/StudioShell';
import PreviewPane from '@/components/barcodeStudio/PreviewPane';
import api from '@/lib/api';

type Preview = {
  headers: string[];
  rowCount: number;
  rowErrors: Array<{ row: number; message: string }>;
  sample: Array<Record<string, string>>;
  maxRows: number;
  inlineLimit: number;
};

type RowResult = { row: number; status: 'OK' | 'INVALID' | 'ERROR'; error?: string };
type Job = {
  id: number;
  kind: string;
  status: string;
  totalRows: number;
  processedRows: number;
  failedRows: number;
  error: string | null;
  createdAt: string;
};

type JobResult = Job & { results?: RowResult[]; outputPdf?: string; job?: Job };

const errorMessage = (error: unknown) => {
  const e = error as { response?: { data?: { error?: { message?: string } } } };
  return e?.response?.data?.error?.message ?? 'Request failed. Please try again.';
};

const SAMPLE_CSV = `data,note
WMPC-SKU-0001,first item
4006381333931,retail EAN
,empty row is reported
NOT A DIGIT!,invalid for GS1 types`;

function BulkGeneration() {
  const [kind, setKind] = useState<'BARCODE' | 'LABEL'>('BARCODE');
  const [csv, setCsv] = useState(SAMPLE_CSV);
  const [symbology, setSymbology] = useState('CODE_128');
  const [templateId, setTemplateId] = useState('generic_label_70x40');
  const [dataColumn, setDataColumn] = useState('data');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [active, setActive] = useState<JobResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pollTimer, setPollTimer] = useState<ReturnType<typeof setInterval> | null>(null);

  const loadJobs = async () => {
    try {
      const res = await api.get('/barcode-studio/bulk/jobs');
      setJobs(res.data?.data?.jobs ?? []);
    } catch { /* list is best-effort */ }
  };

  useEffect(() => { void loadJobs(); }, []);

  const runPreview = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/barcode-studio/bulk/preview', { kind, csv, dataColumn, symbology, templateId });
      setPreview(res.data.data as Preview);
    } catch (e) {
      setPreview(null);
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const stopPolling = () => { if (pollTimer) { clearInterval(pollTimer); setPollTimer(null); } };

  const pollJob = (id: number) => {
    stopPolling();
    const timer = setInterval(async () => {
      try {
        const res = await api.get(`/barcode-studio/bulk/jobs/${id}`);
        const data = res.data.data as JobResult;
        setActive(data);
        if (data.status === 'COMPLETED' || data.status === 'FAILED') {
          clearInterval(timer);
          setPollTimer(null);
          void loadJobs();
        }
      } catch {
        clearInterval(timer);
        setPollTimer(null);
      }
    }, 2500);
    setPollTimer(timer);
  };

  useEffect(() => () => stopPolling(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const createJob = async () => {
    setBusy(true);
    setError('');
    setActive(null);
    try {
      const res = await api.post('/barcode-studio/bulk/jobs', { kind, csv, dataColumn, symbology, templateId });
      const data = res.data.data as JobResult;
      if (data.results && data.job) {
        setActive({ ...data.job, results: data.results, outputPdf: data.outputPdf });
        void loadJobs();
      } else {
        setActive(data.job ?? data);
        pollJob((data.job ?? data).id);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const retryJob = async (id: number) => {
    try {
      const res = await api.post(`/barcode-studio/bulk/jobs/${id}/process`);
      const data = res.data.data as JobResult;
      const job = data.job ?? data;
      setActive({ ...job, results: data.results ?? [], outputPdf: data.outputPdf });
      void loadJobs();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const statusCounts = active?.results
    ? {
        ok: active.results.filter((r) => r.status === 'OK').length,
        invalid: active.results.filter((r) => r.status === 'INVALID').length,
        errored: active.results.filter((r) => r.status === 'ERROR').length,
      }
    : null;

  return (
    <StudioShell
      title="Bulk Generation"
      subtitle="CSV → column mapping → preview → batch job. Every row is reported: invalid rows carry their reason, nothing is silently dropped, and completed barcode jobs return a multi-page proof-sheet PDF."
    >
      <div className="grid gap-5 lg:grid-cols-[420px_1fr]">
        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
          <div className="flex gap-2">
            <button type="button" onClick={() => setKind('BARCODE')}
              className={`flex-1 rounded-md px-3 py-2 text-sm ${kind === 'BARCODE' ? 'bg-[#1a4f8b] text-white' : 'border border-neutral-300 text-neutral-700'}`}>
              Barcode batch
            </button>
            <button type="button" onClick={() => setKind('LABEL')}
              className={`flex-1 rounded-md px-3 py-2 text-sm ${kind === 'LABEL' ? 'bg-[#1a4f8b] text-white' : 'border border-neutral-300 text-neutral-700'}`}>
              Label batch
            </button>
          </div>

          {kind === 'BARCODE' ? (
            <label className="block text-xs font-medium text-neutral-600">Symbology
              <select value={symbology} onChange={(e) => setSymbology(e.target.value)}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm">
                <option value="CODE_128">Code 128</option>
                <option value="CODE_39">Code 39</option>
                <option value="EAN_13">EAN-13</option>
                <option value="UPC_A">UPC-A</option>
                <option value="QR_CODE">QR Code</option>
              </select>
            </label>
          ) : (
            <label className="block text-xs font-medium text-neutral-600">Label template
              <select value={templateId} onChange={(e) => setTemplateId(e.target.value)}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm">
                <option value="generic_label_70x40">Generic label 70 × 40 mm</option>
                <option value="product_label_50x30">Product label 50 × 30 mm</option>
                <option value="box_label_100x75">Box label 100 × 75 mm</option>
              </select>
            </label>
          )}

          <label className="block text-xs font-medium text-neutral-600">Data column header
            <input value={dataColumn} onChange={(e) => setDataColumn(e.target.value)}
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm font-mono" />
          </label>

          <label className="block text-xs font-medium text-neutral-600">CSV content (header row required)
            <textarea value={csv} onChange={(e) => setCsv(e.target.value)} rows={10}
              className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 font-mono text-xs" />
          </label>

          <div className="flex gap-2">
            <button type="button" onClick={() => { void runPreview(); }} disabled={busy}
              className="flex-1 rounded-md border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50">
              Preview
            </button>
            <button type="button" onClick={() => { void createJob(); }} disabled={busy}
              className="flex-1 rounded-md bg-[#1a4f8b] px-3 py-2 text-sm font-semibold text-white hover:bg-[#16406f] disabled:opacity-50">
              {busy ? 'Working…' : 'Run batch'}
            </button>
          </div>

          {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}

          {preview ? (
            <div className="rounded-md border border-neutral-200 bg-neutral-50 p-3 text-xs">
              <p className="font-semibold text-neutral-700">{preview.rowCount} data rows · {preview.headers.length} columns</p>
              <p className="mt-1 text-neutral-500">Columns: {preview.headers.join(', ')}</p>
              {preview.rowErrors.length ? (
                <ul className="mt-2 list-inside list-disc text-red-700">
                  {preview.rowErrors.slice(0, 5).map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}
                </ul>
              ) : <p className="mt-1 text-emerald-700">No structural row errors.</p>}
              <table className="mt-2 w-full text-left">
                <thead><tr>{preview.headers.map((h) => <th key={h} className="border-b border-neutral-300 pb-1 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {preview.sample.map((row) => (
                    <tr key={row.__row ?? JSON.stringify(row)} className="border-b border-neutral-200">
                      {preview.headers.map((h) => <td key={h} className="py-1 pr-2">{row[h]}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>

        <div className="space-y-4">
          {active ? (
            <div className="rounded-lg border border-neutral-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-neutral-900">Job #{active.id} · {active.kind}</p>
                  <p className="text-xs text-neutral-500">
                    Status: <strong>{active.status}</strong> · {active.processedRows}/{active.totalRows} processed
                    {active.failedRows ? ` · ${active.failedRows} failed` : ''}
                  </p>
                </div>
                {(active.status === 'FAILED' || active.status === 'QUEUED') ? (
                  <button type="button" onClick={() => { void retryJob(active.id); }}
                    className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-50">
                    {active.status === 'QUEUED' ? 'Process now' : 'Retry'}
                  </button>
                ) : null}
              </div>
              {statusCounts ? (
                <div className="mt-3 flex gap-4 text-sm">
                  <span className="text-emerald-700">✓ {statusCounts.ok} OK</span>
                  <span className="text-amber-700">✗ {statusCounts.invalid} invalid</span>
                  <span className="text-red-700">! {statusCounts.errored} errors</span>
                </div>
              ) : null}
              {active.results?.length ? (
                <div className="mt-3 max-h-[280px] overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-white">
                      <tr className="border-b border-neutral-300">
                        <th className="py-1 pr-2">Row</th><th className="py-1 pr-2">Status</th><th className="py-1">Detail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {active.results.map((r) => (
                        <tr key={r.row} className="border-b border-neutral-100">
                          <td className="py-1 pr-2">{r.row}</td>
                          <td className={`py-1 pr-2 ${r.status === 'OK' ? 'text-emerald-700' : r.status === 'INVALID' ? 'text-amber-700' : 'text-red-700'}`}>{r.status}</td>
                          <td className="py-1 text-neutral-600">{r.error ?? ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {active.outputPdf ? (
                <div className="mt-4">
                  <PreviewPane format="PDF" content={active.outputPdf} fileName={`bulk-proof-sheet-${active.id}`} caption="Combined proof-sheet PDF of every valid row" />
                </div>
              ) : null}
            </div>
          ) : (
            <div className="flex min-h-[220px] items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center text-sm text-neutral-500">
              Preview your CSV, then run a batch. Results and proof sheets appear here.
            </div>
          )}

          <div className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="font-semibold text-neutral-900">Recent jobs</h2>
            {jobs.length === 0 ? <p className="mt-2 text-sm text-neutral-500">No bulk jobs yet.</p> : (
              <ul className="mt-2 divide-y divide-neutral-100">
                {jobs.slice(0, 8).map((j) => (
                  <li key={j.id} className="flex items-center justify-between py-2 text-sm">
                    <span className="text-neutral-700">#{j.id} · {j.kind} · {j.processedRows}/{j.totalRows}</span>
                    <span className={`text-xs font-semibold ${j.status === 'COMPLETED' ? 'text-emerald-700' : j.status === 'FAILED' ? 'text-red-700' : 'text-amber-700'}`}>{j.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </StudioShell>
  );
}

export default function BulkGenerationPage() {
  return (
    <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <BulkGeneration />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
