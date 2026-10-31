'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { vendorProductsApi } from '@/lib/vendorProducts';
import ProductManagerNav from '@/components/products/manager/ProductManagerNav';

type Job = {
  id: number; kind: string; format: string; status: string; file_name: string | null; source_url: string | null;
  total_rows: number; processed_rows: number; succeeded_rows: number; failed_rows: number; mode: string;
  result_url: string | null; error: string | null; created_at: string;
  report?: { message?: string; duplicates?: Array<{ sku: string; existingName: string }> } | null;
  errors?: Array<{ row_number: number; message: string }>;
};

export default function BulkPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [mode, setMode] = useState('create');
  const [csv, setCsv] = useState('');
  const [busy, setBusy] = useState(false);
  const [openJob, setOpenJob] = useState<Job | null>(null);
  const [exportFormat, setExportFormat] = useState<'csv' | 'xlsx'>('csv');
  const [feedUrl, setFeedUrl] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try { setJobs(await vendorProductsApi.importJobs() as Job[]); } catch { /* keep last */ }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const active = jobs.some((j) => j.status === 'PROCESSING' || j.status === 'PENDING');
    if (active && !poll.current) poll.current = setInterval(load, 2500);
    if (!active && poll.current) { clearInterval(poll.current); poll.current = null; }
    return () => { if (poll.current) { clearInterval(poll.current); poll.current = null; } };
  }, [jobs, load]);

  async function startFile() {
    const file = fileRef.current?.files?.[0];
    if (!file) { toast.error('Choose a CSV or XLSX file first'); return; }
    setBusy(true);
    try { await vendorProductsApi.startImportFile(file, mode); toast.success(mode === 'create' ? 'Import started — progress below' : 'Parsed — review & confirm below'); load(); }
    catch (e) { toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Import failed to start'); }
    setBusy(false);
  }
  async function startCsv() {
    if (!csv.trim()) { toast.error('Paste CSV content first'); return; }
    setBusy(true);
    try { await vendorProductsApi.startImportCsv(csv, mode); toast.success('Import started'); load(); }
    catch { toast.error('Import failed to start'); }
    setBusy(false);
  }
  async function startSync() {
    if (!feedUrl.trim()) return;
    setBusy(true);
    try { await vendorProductsApi.startSync({ sourceUrl: feedUrl, mode: 'upsert' }); toast.success('Feed parsed — review duplicates & confirm below'); load(); }
    catch (e) { toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Feed could not be read'); }
    setBusy(false);
  }
  async function confirm(id: number) {
    try { await vendorProductsApi.confirmImport(id); toast.success('Confirmed — importing now'); setOpenJob(null); load(); }
    catch { toast.error('Could not confirm'); }
  }
  async function openReport(id: number) {
    try { setOpenJob(await vendorProductsApi.importJob(id) as Job); } catch { toast.error('Report unavailable'); }
  }
  async function doExport() {
    setBusy(true);
    try {
      const out = await vendorProductsApi.exportProducts(exportFormat);
      toast.success(`${out.count} product(s) exported`);
      window.open(out.url, '_blank');
      load();
    } catch { toast.error('Export failed'); }
    setBusy(false);
  }

  const field = 'mt-1 block w-full min-w-0 rounded-md border border-slate-300 px-2 py-2 text-sm';
  const btn = 'inline-flex min-h-9 items-center rounded-md px-3 py-1.5 text-xs font-bold border border-slate-300 bg-white hover:border-[#c54300] hover:text-[#c54300] disabled:opacity-50';
  const primary = 'inline-flex min-h-9 items-center rounded-md px-3 py-1.5 text-xs font-bold bg-[#c54300] text-white hover:bg-[#a53600] disabled:opacity-50';

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-black text-slate-900">Bulk Import & Export</h1>
        <p className="mt-1 text-xs text-slate-500">CSV/XLSX imports run in the background with row-by-row validation reports. Update/upsert modes never overwrite a product until you confirm the preview.</p>
      </header>
      <ProductManagerNav />

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <section aria-label="Import products" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-black">Import products</h2>
          <p className="mt-1 text-xs text-slate-500">
            Columns: name, price, sale_price, stock, sku, barcode, category, tags (a|b), image_url, description, currency, product_type.{' '}
            <a href={vendorProductsApi.templateUrl} className="font-bold text-[#c54300] underline">Download template</a>
          </p>
          <div className="mt-3 grid gap-2">
            <label className="text-xs font-semibold">Mode
              <select className={field} value={mode} onChange={(e) => setMode(e.target.value)}>
                <option value="create">Create new products</option>
                <option value="update">Update existing (match by SKU) — asks first</option>
                <option value="upsert">Create or update (by SKU) — asks first</option>
              </select>
            </label>
            <label className="text-xs font-semibold">CSV or XLSX file
              <input ref={fileRef} type="file" accept=".csv,.xlsx" className={`${field} text-xs`} />
            </label>
            <button className={primary} disabled={busy} onClick={startFile}>{busy ? 'Starting…' : 'Upload & import'}</button>
            <label className="text-xs font-semibold">…or paste CSV
              <textarea className={`${field} font-mono text-[11px]`} rows={6} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={'name,price,stock,sku,category\nAnkara Gown,15000,5,ANK-001,Fashion'} />
            </label>
            <button className={btn} disabled={busy} onClick={startCsv}>Import pasted CSV</button>
          </div>
        </section>

        <div className="space-y-4">
          <section aria-label="Export products" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-black">Export products</h2>
            <p className="mt-1 text-xs text-slate-500">Exports your live catalogue (re-importable format) for spreadsheets or backup.</p>
            <div className="mt-3 flex gap-2">
              <select className="rounded-md border border-slate-300 px-2 py-2 text-sm" value={exportFormat} onChange={(e) => setExportFormat(e.target.value as 'csv' | 'xlsx')} aria-label="Export format">
                <option value="csv">CSV</option><option value="xlsx">Excel (XLSX)</option>
              </select>
              <button className={primary} disabled={busy} onClick={doExport}>Export & download</button>
            </div>
          </section>
          <section aria-label="Supplier catalogue sync" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-black">Supplier catalogue sync</h2>
            <p className="mt-1 text-xs text-slate-500">Pull a public CSV/JSON product feed. Duplicates (same SKU) and conflicts are shown before anything is written — manually managed products are never overwritten without your confirmation.</p>
            <div className="mt-3 flex gap-2">
              <input className="min-w-0 flex-1 rounded-md border border-slate-300 px-2 py-2 text-sm" placeholder="https://supplier.example/catalogue.csv" value={feedUrl} onChange={(e) => setFeedUrl(e.target.value)} aria-label="Feed URL" />
              <button className={primary} disabled={busy || !feedUrl} onClick={startSync}>Fetch & preview</button>
            </div>
          </section>
        </div>
      </div>

      <section aria-label="Import history" className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <h2 className="border-b border-slate-100 px-4 py-3 text-sm font-black">History</h2>
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wide text-slate-500">
            <tr>{['Job', 'Type', 'Status', 'Progress', 'OK', 'Failed', 'When', ''].map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.id} className="border-t border-slate-100">
                <td className="px-3 py-2 font-bold">#{j.id} <span className="font-normal text-slate-500">{j.file_name ?? j.source_url ?? ''}</span></td>
                <td className="px-3 py-2">{j.kind}/{j.format} · {j.mode}</td>
                <td className="px-3 py-2"><strong>{j.status}</strong>{j.error && <span className="block text-red-700">{j.error}</span>}</td>
                <td className="px-3 py-2">
                  {j.total_rows > 0 && (
                    <span className="block h-2 w-28 overflow-hidden rounded-full bg-slate-100">
                      <span className="block h-full bg-[#c54300]" style={{ width: `${Math.min(100, (j.processed_rows / Math.max(1, j.total_rows)) * 100)}%` }} />
                    </span>
                  )}
                  {j.processed_rows}/{j.total_rows}
                </td>
                <td className="px-3 py-2 text-emerald-700 font-bold">{j.succeeded_rows}</td>
                <td className="px-3 py-2 text-red-700 font-bold">{j.failed_rows}</td>
                <td className="px-3 py-2 whitespace-nowrap">{new Date(j.created_at).toLocaleString()}</td>
                <td className="px-3 py-2">
                  <span className="flex gap-1">
                    <button className={btn} onClick={() => openReport(j.id)}>Report</button>
                    {j.status === 'AWAITING_CONFIRMATION' && <button className={primary} onClick={() => confirm(j.id)}>Confirm import</button>}
                    {j.result_url && <a href={j.result_url} target="_blank" rel="noreferrer" className={btn}>Download</a>}
                  </span>
                </td>
              </tr>
            ))}
            {!jobs.length && <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-500">No import/export jobs yet.</td></tr>}
          </tbody>
        </table>
      </section>

      {openJob && (
        <section aria-label="Job report" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black">Job #{openJob.id} report</h2>
            <button className={btn} onClick={() => setOpenJob(null)}>Close</button>
          </div>
          {openJob.report?.message && <p className="mt-1 text-xs text-slate-600">{openJob.report.message}</p>}
          {!!openJob.report?.duplicates?.length && (
            <p className="mt-1 text-xs text-amber-800">Duplicate SKUs already in your catalogue: {openJob.report.duplicates.map((d) => `${d.sku} (${d.existingName})`).join(', ')}</p>
          )}
          {!!openJob.errors?.length && (
            <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto text-xs">
              {openJob.errors.map((e, i) => <li key={i} className="rounded bg-red-50 px-2 py-1 text-red-800">Row {e.row_number}: {e.message}</li>)}
            </ul>
          )}
          {openJob.status === 'AWAITING_CONFIRMATION' && (
            <button className={`${primary} mt-3`} onClick={() => confirm(openJob.id)}>Confirm — apply these rows</button>
          )}
        </section>
      )}
    </div>
  );
}
