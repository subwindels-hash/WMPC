'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { retailApi, type PosTerminalRow } from '@/lib/retailApi';

interface HwRow {
  id?: number;
  device_kind: string;
  connection: string;
  status: string;
  brand: string | null;
  model: string | null;
  last_test_at: string | null;
  guidance: { check: string; troubleshooting: string[] };
}

const KIND_LABELS: Record<string, string> = {
  TERMINAL: 'POS terminal / network',
  SCANNER: 'Barcode scanner',
  THERMAL_PRINTER: 'Thermal receipt printer',
  CASH_DRAWER: 'Cash drawer',
  CUSTOMER_DISPLAY: 'Customer-facing display',
  SCALE: 'Weighing scale',
};

export default function PosHardwarePage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<HwRow[]>([]);
  const [terminals, setTerminals] = useState<PosTerminalRow[]>([]);
  const [terminalId, setTerminalId] = useState<number>(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [scannerTest, setScannerTest] = useState('');

  const load = useCallback(async () => {
    const t = await retailApi.terminals().catch(() => [] as PosTerminalRow[]);
    setTerminals(t);
    const saved = Number(localStorage.getItem('wmpc_pos_terminal') ?? 0);
    const tid = saved && t.some((x) => x.id === saved) ? saved : (t[0]?.id ?? 0);
    setTerminalId(tid);
    if (tid) {
      const h = await retailApi.hardwareList({ terminalId: tid }).catch(() => [] as HwRow[]);
      setRows(h);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const runTest = async (kind: string, ok: boolean, detail: string) => {
    if (!terminalId) { toast.error('Select a terminal first'); return; }
    setBusy(kind);
    try {
      await retailApi.hardwareTest({
        terminalId,
        deviceKind: kind,
        connection: 'BROWSER',
        result: { ok, detail },
      });
      const h = await retailApi.hardwareList({ terminalId }).catch(() => [] as HwRow[]);
      setRows(h);
      toast.success(`${KIND_LABELS[kind] ?? kind}: ${ok ? 'PASS' : 'FAIL'} recorded`);
    } catch (e) {
      toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Test failed to record');
    } finally { setBusy(null); }
  };

  const kinds = ['TERMINAL', 'SCANNER', 'THERMAL_PRINTER', 'CASH_DRAWER', 'CUSTOMER_DISPLAY', 'SCALE'];

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-3">
          <Link href="/pos" className="text-sm font-semibold text-slate-500 hover:text-slate-800">← Back to POS</Link>
          <h1 className="font-black text-gray-900">Hardware test bench</h1>
        </div>
        <select className="rounded-md border border-gray-300 px-3 py-1.5 text-sm" value={terminalId} onChange={(e) => setTerminalId(Number(e.target.value))}>
          <option value={0}>Select terminal…</option>
          {terminals.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.code})</option>)}
        </select>
      </header>

      <div className="mx-auto max-w-4xl space-y-4 p-4">
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
          <b>Compatibility policy:</b> WMPC POS is browser-first — USB/Bluetooth barcode scanners in keyboard-wedge mode, ESC/POS thermal printers over network or vendor driver,
          cash drawers through the printer kick pulse or the documented local bridge. Results are recorded per terminal so you can verify before rollout.
          No brand-specific claim is made without a recorded test on this page.
        </div>

        {/* Scanner live test */}
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="mb-2 font-bold">Live scanner check</h2>
          <p className="mb-2 text-sm text-gray-500">Focus the box, pull the scanner trigger — characters must appear as if typed.</p>
          <input
            value={scannerTest}
            onChange={(e) => setScannerTest(e.target.value)}
            onKeyDown={async (e) => {
              if (e.key === 'Enter') {
                toast.success(`Scanner received: ${scannerTest}`);
                await runTest('SCANNER', true, `Scanned: ${scannerTest}`);
                setScannerTest('');
              }
            }}
            placeholder="Scan any barcode…"
            className="w-full rounded-lg border-2 border-dashed border-gray-300 px-4 py-3 font-mono text-lg focus:border-emerald-400 focus:outline-none"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {kinds.map((kind) => {
            const row = rows.find((r) => r.device_kind === kind);
            return (
              <div key={kind} className="rounded-xl border border-gray-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-gray-900">{KIND_LABELS[kind]}</h3>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${row?.status === 'CONNECTED' ? 'bg-emerald-50 text-emerald-700' : row?.status === 'ERROR' ? 'bg-red-50 text-red-600' : 'bg-gray-100 text-gray-500'}`}>
                    {row?.status ?? 'UNTESTED'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-500">{row?.guidance.check ?? 'Run the guided test below.'}</p>
                <div className="mt-3 flex gap-2">
                  <button
                    disabled={busy !== null || !terminalId}
                    onClick={() => runTest(kind, true, 'Operator confirmed the device worked')}
                    className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                  >
                    ✓ Works
                  </button>
                  <button
                    disabled={busy !== null || !terminalId}
                    onClick={() => runTest(kind, false, 'Operator reported a failure')}
                    className="rounded bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-40"
                  >
                    ✗ Fails
                  </button>
                </div>
                {row?.guidance?.troubleshooting?.length ? (
                  <details className="mt-2 text-xs text-gray-500">
                    <summary className="cursor-pointer font-semibold text-gray-600">Troubleshooting ({row.guidance.troubleshooting.length})</summary>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      {row.guidance.troubleshooting.map((t, i) => <li key={i}>{t}</li>)}
                    </ul>
                  </details>
                ) : null}
                {row?.last_test_at && <div className="mt-1 text-[10px] text-gray-400">Last test: {new Date(row.last_test_at).toLocaleString()}</div>}
              </div>
            );
          })}
        </div>

        {!terminalId && (
          <p className="text-center text-sm text-amber-600">Register and select a POS terminal first (Vendor → Retail → Terminals).</p>
        )}
      </div>
    </div>
  );
}
