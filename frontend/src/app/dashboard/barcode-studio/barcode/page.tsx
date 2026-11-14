'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import StudioShell from '@/components/barcodeStudio/StudioShell';
import PreviewPane from '@/components/barcodeStudio/PreviewPane';
import api from '@/lib/api';

type Symbology = {
  id: string;
  label: string;
  group: string;
  description: string;
  autoCheckDigit: boolean;
  maxLength: number;
};

type Validation = { valid: boolean; normalized: string; errors: string[]; warnings: string[] };
type Generated = { symbology: string; format: 'PNG' | 'SVG'; content: string; widthPx: number; heightPx: number; encoded: string; warnings: string[] };

const errorMessage = (error: unknown) => {
  const e = error as { response?: { data?: { error?: { message?: string } } } };
  return e?.response?.data?.error?.message ?? 'Request failed. Please try again.';
};

const GROUP_LABELS: Record<string, string> = {
  LINEAR: 'Linear (1D)',
  GS1: 'GS1 retail & logistics',
  '2D': '2D (matrix / stacked)',
  PAYLOAD: 'Payload builders',
};

function BarcodeGenerator() {
  const [symbologies, setSymbologies] = useState<Symbology[]>([]);
  const [symbology, setSymbology] = useState('CODE_128');
  const [data, setData] = useState('WMPC-DEMO-123456');
  const [format, setFormat] = useState<'PNG' | 'SVG'>('PNG');
  const [scale, setScale] = useState(3);
  const [height, setHeight] = useState(12);
  const [margin, setMargin] = useState(10);
  const [rotation, setRotation] = useState<'N' | 'L' | 'R' | 'B'>('N');
  const [humanReadable, setHumanReadable] = useState(true);
  const [foreground, setForeground] = useState('000000');
  const [background, setBackground] = useState('FFFFFF');
  const [validation, setValidation] = useState<Validation | null>(null);
  const [generated, setGenerated] = useState<Generated | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const selected = useMemo(() => symbologies.find((s) => s.id === symbology) ?? null, [symbologies, symbology]);

  useEffect(() => {
    let cancelled = false;
    api.get('/barcode-studio/symbologies')
      .then((res) => {
        if (!cancelled) setSymbologies(res.data?.data?.symbologies ?? []);
      })
      .catch((e) => { if (!cancelled) setError(errorMessage(e)); });
    return () => { cancelled = true; };
  }, []);

  const validate = useCallback(async (value: string) => {
    if (!value) { setValidation(null); return; }
    try {
      const res = await api.post('/barcode-studio/barcodes/validate', { symbology, data: value });
      setValidation(res.data.data as Validation);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [symbology]);

  useEffect(() => {
    const t = setTimeout(() => { void validate(data); }, 250);
    return () => clearTimeout(t);
  }, [data, validate]);

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/barcode-studio/barcodes/generate', {
        symbology, data, format,
        options: { scale, height, margin, rotation, humanReadable, foreground, background },
      });
      setGenerated(res.data.data as Generated);
    } catch (e) {
      setGenerated(null);
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const copyEncoded = async () => {
    if (generated) await navigator.clipboard.writeText(generated.encoded);
  };

  const grouped = useMemo(() => {
    const map = new Map<string, Symbology[]>();
    for (const s of symbologies) {
      const list = map.get(s.group) ?? [];
      list.push(s);
      map.set(s.group, list);
    }
    return [...map.entries()];
  }, [symbologies]);

  const canGenerate = Boolean(data.trim()) && (validation?.valid ?? false);

  return (
    <StudioShell
      title="Barcode Generator"
      subtitle="Pick a symbology, enter the data, and the server validates it before anything is encoded — invalid data is refused with a specific reason, never rendered as a wrong barcode."
    >
      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
          <div>
            <label htmlFor="bc-symbology" className="mb-1 block text-sm font-medium text-neutral-700">Barcode type</label>
            <select
              id="bc-symbology"
              value={symbology}
              onChange={(e) => setSymbology(e.target.value)}
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
            >
              {grouped.map(([group, list]) => (
                <optgroup key={group} label={GROUP_LABELS[group] ?? group}>
                  {list.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </optgroup>
              ))}
            </select>
            {selected ? <p className="mt-1 text-xs text-neutral-500">{selected.description}</p> : null}
          </div>

          <div>
            <label htmlFor="bc-data" className="mb-1 block text-sm font-medium text-neutral-700">Data to encode</label>
            <textarea
              id="bc-data"
              value={data}
              onChange={(e) => setData(e.target.value)}
              rows={3}
              maxLength={selected?.maxLength ?? 4000}
              className="w-full rounded-md border border-neutral-300 px-3 py-2 font-mono text-sm"
              placeholder="e.g. 4006381333931"
            />
            <div className="mt-1 flex items-center justify-between text-xs">
              <span>{data.length}/{selected?.maxLength ?? 4000} characters</span>
              {selected?.autoCheckDigit ? <span className="text-neutral-500">Check digit auto-completed if omitted</span> : null}
            </div>
          </div>

          {validation ? (
            <div
              className={`rounded-md px-3 py-2 text-sm ${validation.valid ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}
              role="status"
            >
              {validation.valid ? (
                <p>✓ Valid {selected?.label}{validation.normalized !== data ? ` — encoding “${validation.normalized}”` : ''}</p>
              ) : (
                <ul className="list-inside list-disc space-y-0.5">
                  {validation.errors.map((err) => <li key={err}>{err}</li>)}
                </ul>
              )}
              {validation.warnings.map((w) => <p key={w} className="mt-1 text-amber-700">⚠ {w}</p>)}
            </div>
          ) : null}

          <fieldset className="grid grid-cols-2 gap-3">
            <legend className="mb-2 text-sm font-medium text-neutral-700">Appearance</legend>
            <label className="text-xs text-neutral-600">Scale (px/module)
              <input type="number" min={1} max={10} value={scale} onChange={(e) => setScale(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm" />
            </label>
            <label className="text-xs text-neutral-600">Bar height (mm)
              <input type="number" min={1} max={200} value={height} onChange={(e) => setHeight(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm" />
            </label>
            <label className="text-xs text-neutral-600">Margin (modules)
              <input type="number" min={0} max={20} value={margin} onChange={(e) => setMargin(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm" />
            </label>
            <label className="text-xs text-neutral-600">Rotation
              <select value={rotation} onChange={(e) => setRotation(e.target.value as typeof rotation)}
                className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm">
                <option value="N">0°</option>
                <option value="L">90°</option>
                <option value="R">270°</option>
                <option value="B">180°</option>
              </select>
            </label>
            <label className="text-xs text-neutral-600">Foreground
              <input type="color" value={`#${foreground}`} onChange={(e) => setForeground(e.target.value.slice(1))}
                className="mt-1 h-8 w-full cursor-pointer rounded border border-neutral-300" />
            </label>
            <label className="text-xs text-neutral-600">Background
              <input type="color" value={`#${background}`} onChange={(e) => setBackground(e.target.value.slice(1))}
                className="mt-1 h-8 w-full cursor-pointer rounded border border-neutral-300" />
            </label>
            <label className="col-span-2 flex items-center gap-2 text-sm text-neutral-700">
              <input type="checkbox" checked={humanReadable} onChange={(e) => setHumanReadable(e.target.checked)} />
              Human-readable text under the bars
            </label>
          </fieldset>

          <fieldset className="grid grid-cols-2 gap-3">
            <legend className="mb-2 text-sm font-medium text-neutral-700">Output</legend>
            <label className="text-xs text-neutral-600">Format
              <select value={format} onChange={(e) => setFormat(e.target.value as 'PNG' | 'SVG')}
                className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1.5 text-sm">
                <option value="PNG">PNG</option>
                <option value="SVG">SVG (vector)</option>
              </select>
            </label>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => { void generate(); }}
                disabled={!canGenerate || busy}
                className="w-full rounded-md bg-[#1a4f8b] px-4 py-2 text-sm font-semibold text-white hover:bg-[#16406f] disabled:opacity-50"
              >
                {busy ? 'Generating…' : 'Generate'}
              </button>
            </div>
          </fieldset>

          {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
        </div>

        <div className="space-y-4">
          {generated ? (
            <>
              <PreviewPane
                format={generated.format}
                content={generated.content}
                fileName={`barcode-${generated.symbology.toLowerCase()}`}
                caption={`Encoded: ${generated.encoded}${generated.widthPx ? ` · ${generated.widthPx} × ${generated.heightPx} px` : ''}`}
                widthPx={generated.widthPx}
                heightPx={generated.heightPx}
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={copyEncoded}
                  className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm text-neutral-700 hover:bg-neutral-50">
                  Copy encoded value
                </button>
                {generated.warnings.map((w) => (
                  <span key={w} className="rounded-md bg-amber-50 px-3 py-1.5 text-xs text-amber-800">⚠ {w}</span>
                ))}
              </div>
            </>
          ) : (
            <div className="flex min-h-[240px] items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center text-sm text-neutral-500">
              Enter valid data and press Generate — the preview appears here.
            </div>
          )}
        </div>
      </div>
    </StudioShell>
  );
}

export default function BarcodeGeneratorPage() {
  return (
    <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'DELIVERY']}>
      <DashboardLayout>
        <BarcodeGenerator />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
