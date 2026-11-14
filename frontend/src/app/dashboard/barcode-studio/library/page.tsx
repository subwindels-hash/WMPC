'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import StudioShell from '@/components/barcodeStudio/StudioShell';
import api from '@/lib/api';

type Template = {
  id: string | number;
  name: string;
  kind: string;
  status?: 'IMPLEMENTED' | 'PLANNED';
  provenance?: string;
  requires?: string;
  scope?: string;
  definition?: { width_mm: number; height_mm: number } | null;
  updated_at?: string;
};

type HistoryRow = {
  id: number;
  kind: string;
  symbology: string | null;
  summary: Record<string, unknown>;
  outputFormat: string;
  status: string;
  errorCode: string | null;
  createdAt: string;
};

const errorMessage = (error: unknown) => {
  const e = error as { response?: { data?: { error?: { message?: string } } } };
  return e?.response?.data?.error?.message ?? 'Request failed. Please try again.';
};

function TemplatesAndHistory() {
  const [builtins, setBuiltins] = useState<Template[]>([]);
  const [planned, setPlanned] = useState<Template[]>([]);
  const [saved, setSaved] = useState<Template[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [tab, setTab] = useState<'builtins' | 'saved' | 'history'>('builtins');
  const [error, setError] = useState('');

  const loadAll = async () => {
    try {
      const [tpl, hist] = await Promise.all([
        api.get('/barcode-studio/templates'),
        api.get('/barcode-studio/history?limit=50').catch(() => null),
      ]);
      setBuiltins(tpl.data?.data?.builtins ?? []);
      setPlanned(tpl.data?.data?.planned ?? []);
      setSaved(tpl.data?.data?.saved ?? []);
      if (hist) setHistory(hist.data?.data?.history ?? []);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  useEffect(() => { void loadAll(); }, []);

  const removeSaved = async (id: number) => {
    try {
      await api.delete(`/barcode-studio/templates/${id}`);
      await loadAll();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <StudioShell
      title="Templates & History"
      subtitle="The built-in library, your saved layouts, the industry-standard roadmap and a per-action record of everything you generated (metadata only — encoded payloads are never stored)."
    >
      <div className="mb-4 flex gap-2">
        {([
          ['builtins', `Built-in (${builtins.length})`],
          ['saved', `Saved (${saved.length})`],
          ['history', `History (${history.length})`],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)}
            className={`rounded-md px-3 py-1.5 text-sm ${tab === id ? 'bg-[#1a4f8b] text-white' : 'border border-neutral-300 text-neutral-700'}`}>
            {label}
          </button>
        ))}
      </div>

      {error ? <p className="mb-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}

      {tab === 'builtins' && (
        <div className="space-y-6">
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {builtins.map((t) => (
              <li key={String(t.id)} className="rounded-lg border border-neutral-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold text-neutral-900">{t.name}</h2>
                  <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">READY</span>
                </div>
                <p className="mt-1 text-xs text-neutral-500">{t.kind} · {t.definition ? `${t.definition.width_mm} × ${t.definition.height_mm} mm` : ''}</p>
                <p className="mt-2 text-sm text-neutral-600">{t.provenance}</p>
              </li>
            ))}
          </ul>

          <div>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">Industry &amp; compliance standards — under development</h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {planned.map((t) => (
                <li key={String(t.id)} className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-amber-950">{t.name}</h3>
                    <span className="rounded bg-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-900">PLANNED</span>
                  </div>
                  <p className="mt-2 text-xs text-amber-900/90">{t.requires}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'saved' && (
        saved.length === 0 ? (
          <div className="flex min-h-[200px] items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center text-sm text-neutral-500">
            No saved templates yet. Design a layout in the Label Designer and save it here (save endpoint: POST /barcode-studio/templates).
          </div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {saved.map((t) => (
              <li key={String(t.id)} className="rounded-lg border border-neutral-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold text-neutral-900">{t.name}</h2>
                  <span className="rounded bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-600">{t.scope}</span>
                </div>
                <p className="mt-1 text-xs text-neutral-500">{t.kind} · updated {t.updated_at ? new Date(t.updated_at).toLocaleDateString() : '—'}</p>
                <div className="mt-3 flex gap-2">
                  <a href={`/dashboard/barcode-studio/labels?template=${String(t.id)}`}
                    className="rounded-md border border-neutral-300 px-3 py-1 text-xs hover:bg-neutral-50">Open in designer</a>
                  <button type="button" onClick={() => { void removeSaved(Number(t.id)); }}
                    className="rounded-md border border-neutral-300 px-3 py-1 text-xs text-red-600 hover:bg-red-50">Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )
      )}

      {tab === 'history' && (
        history.length === 0 ? (
          <div className="flex min-h-[200px] items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center text-sm text-neutral-500">
            Nothing generated yet — your activity will appear here.
          </div>
        ) : (
          <div className="overflow-auto rounded-lg border border-neutral-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-xs uppercase tracking-wide text-neutral-500">
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Kind</th>
                  <th className="px-4 py-3">Symbology</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-b border-neutral-100">
                    <td className="px-4 py-2 text-xs text-neutral-500">{new Date(h.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-2">{h.kind}</td>
                    <td className="px-4 py-2 text-xs">{h.symbology ?? '—'}</td>
                    <td className="px-4 py-2 text-xs">{h.outputFormat}</td>
                    <td className={`px-4 py-2 text-xs font-semibold ${h.status === 'SUCCESS' ? 'text-emerald-700' : 'text-red-700'}`}>
                      {h.status}{h.errorCode ? ` (${h.errorCode})` : ''}
                    </td>
                    <td className="px-4 py-2 text-xs text-neutral-500">
                      {Object.entries(h.summary ?? {}).map(([k, v]) => `${k}=${String(v)}`).join(' · ').slice(0, 120) || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </StudioShell>
  );
}

export default function TemplatesAndHistoryPage() {
  return (
    <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'DELIVERY']}>
      <DashboardLayout>
        <TemplatesAndHistory />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
