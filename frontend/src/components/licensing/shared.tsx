'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import api from '@/lib/api';
import { isAxiosError } from 'axios';
import toast from 'react-hot-toast';

export type Product = { productId: number; name: string; price: string; branding?: boolean; webhooks?: boolean; packages?: boolean; upgrades?: boolean; currency: string; managed: boolean };
export type Scope = { product: Product; can: (permission: string) => boolean; refresh: () => void };
export type Term = { mode: 'PERPETUAL' | 'NONE' } | { mode: 'FINITE'; unit: 'MONTH' | 'DAY'; count: number };
export type Right = { allowed: boolean; endsAt: string | null; mode: string; daysRemaining: number | null };
export const primary =
  'inline-flex items-center justify-center gap-2 min-h-10 px-4 rounded-lg text-sm font-semibold text-white bg-[#be4205] hover:bg-[#9b3404] disabled:opacity-50';
export const secondary =
  'inline-flex items-center justify-center gap-2 min-h-9 px-3 py-1.5 rounded-lg text-sm font-semibold border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-50';
export const field =
  'block mt-1.5 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 font-normal focus:border-orange-600 focus:ring-orange-600';
export const card = 'rounded-2xl border border-slate-200 bg-white shadow-sm';
export const label = 'block text-[13px] font-semibold text-slate-700 min-w-0';
export const muted = 'text-sm leading-relaxed text-slate-500';
export const date = (s: string | null) =>
  s ? new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export const human = (s: string) =>
  s
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^./, (c) => c.toUpperCase());
export const period = (t: Term) =>
  t.mode === 'FINITE'
    ? `${t.count} ${t.unit.toLowerCase()}${t.count === 1 ? '' : 's'}`
    : t.mode === 'NONE'
      ? 'Not included'
      : 'Lifetime';
export const deadline = (r: Right) =>
  r.endsAt ? date(r.endsAt) : r.mode === 'PERPETUAL' ? 'Lifetime' : 'Not included';
// Seller paths are relative to the vendor namespace; shared owner and catalog callers use explicit API paths.
const endpoint = (path: string) =>
  path.startsWith('/licensing/') || path.startsWith('/crm/') || path.startsWith('/policies/') ? path : '/licensing/vendor' + path;
export type CaseHeaders = { 'X-Tenant-ID': string; 'X-Case-Reason': string };
export const get = async <T,>(path: string, signal?: AbortSignal, headers?: CaseHeaders) =>
  (await api.get<{ data: T }>(endpoint(path), { signal, headers })).data.data;
export async function write<T = unknown>(
  path: string,
  body: unknown,
  revision?: number,
  method = 'post',
  contentType?: string,
  headers?: CaseHeaders | {'X-Step-Up-Token':string},
) {
  const request = {
    url: endpoint(path),
    method,
    data: body,
    headers: {
      ...headers,
      'Idempotency-Key': crypto.randomUUID(),
      ...(revision ? { 'If-Match': `"${revision}"` } : {}),
      ...(contentType ? { 'Content-Type': contentType } : {}),
    },
  };
  // A lost response can follow a committed mutation. Replay once using the
  // original receipt, never replay validation, permission or stale-write errors.
  const send = async () => (await api.request<{ data: T }>(request)).data.data;
  try {
    return await send();
  } catch (e) {
    if (!isAxiosError(e) || e.response || !['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(e.code || '')) throw e;
    return send();
  }
}
export function message(e: unknown) {
  const error = (
    e as { response?: { data?: { error?: { message?: string; details?: Array<{ field: string; message: string }> } } } }
  ).response?.data?.error;
  if (Array.isArray(error?.details) && error.details.length)
    return `${error.details[0].field}: ${error.details[0].message}`;
  return error?.message || (e instanceof Error ? e.message : 'Unable to complete the request.');
}
export function useAction() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const lock = useRef(false);
  async function run(task: () => Promise<void>, success: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await task();
      toast.success(success);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return { run, busy, error };
}
export function useData<T>(path: string, headers?: CaseHeaders) {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>();
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    get<T>(path, controller.signal, headers)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ path, data });
      })
      .catch((e) => {
        if (!controller.signal.aborted) setResult({ path, error: message(e) });
      });
    return () => controller.abort();
  }, [path, nonce, headers]);
  return { ...(result?.path === path ? result : {}), reload };
}
export function usePages<T, Extra = unknown>(path: string, headers?: CaseHeaders) {
  const [back, setBack] = useState<string[]>([]);
  const cursor = back.at(-1);
  const page = useData<Extra & { items: T[]; nextBefore?: number; nextCursor?: string }>(
    path + (cursor ? (path.includes('?') ? '&' : '?') + cursor : ''),
    headers,
  );
  const next = page.data?.nextCursor
    ? `cursor=${page.data.nextCursor}`
    : page.data?.nextBefore
      ? `before=${page.data.nextBefore}`
      : null;
  const pager = (back.length > 0 || next) && (
    <div className="flex items-center justify-between gap-2 py-3">
      <button className={secondary} disabled={!back.length} onClick={() => setBack(back.slice(0, -1))}>
        Previous
      </button>
      <span className={muted}>Page {back.length + 1}</span>
      <button className={secondary} disabled={!next} onClick={() => next && setBack([...back, next])}>
        Next
      </button>
    </div>
  );
  return {
    ...page,
    items: page.data?.items,
    pager,
    first: () => {
      setBack([]);
      page.reload();
    },
  };
}
export function Notice({ error, retry }: { error?: string; retry?: () => void }) {
  return error ? (
    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900" role="alert">
      {error}{' '}
      {retry && (
        <button type="button" onClick={retry} className="font-semibold underline">
          Retry
        </button>
      )}
    </div>
  ) : null;
}
export function Loading({ error, reload }: { error?: string; reload: () => void }) {
  return error ? (
    <Notice error={error} retry={reload} />
  ) : (
    <div className="h-28 animate-pulse rounded-xl bg-slate-100 p-6 text-sm" role="status">
      Loading…
    </div>
  );
}
export function Badge({ value }: { value: string }) {
  const style = ['PUBLISHED', 'ASSIGNED', 'ACTIVE', 'OPEN', 'CLEAN'].includes(value)
    ? 'bg-emerald-50 text-emerald-800'
    : ['SUSPENDED', 'REVOKED', 'WITHDRAWN', 'EXPIRED'].includes(value)
      ? 'bg-red-50 text-red-800'
      : ['DRAFT', 'PENDING', 'IN_PROGRESS', 'SCHEDULED'].includes(value)
        ? 'bg-amber-50 text-amber-900'
        : 'bg-slate-100 text-slate-700';
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {human(value)}
    </span>
  );
}
export function Modal({
  title,
  children,
  close,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  busy?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
      className="m-auto max-h-[90dvh] w-[min(42rem,94vw)] rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/45 [overflow-wrap:anywhere]"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-3">
        <h2 className="text-lg font-bold">{title}</h2>
        <button
          className="size-9 rounded-lg text-2xl text-slate-500 hover:bg-slate-100"
          type="button"
          disabled={busy}
          aria-label="Close"
          onClick={close}
        >
          ×
        </button>
      </div>
      <div className="space-y-4 p-5">{children}</div>
    </dialog>
  );
}
export function Duration({
  title,
  value,
  set,
  optional = false,
}: {
  title: string;
  value: Term;
  set: (v: Term) => void;
  optional?: boolean;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className={label}>{title}</legend>
      <div className="flex gap-2">
        {value.mode === 'FINITE' && (
          <input
            aria-label={`${title} length`}
            type="number"
            className={`${field} max-w-24`}
            value={value.count || ''}
            min={1}
            max={36500}
            required
            onChange={(e) => set({ ...value, count: Number(e.target.value) })}
          />
        )}
        <select
          aria-label={`${title} duration`}
          className={field}
          value={value.mode === 'FINITE' ? value.unit : value.mode}
          onChange={(e) => {
            const v = e.target.value;
            set(
              v === 'NONE' || v === 'PERPETUAL'
                ? { mode: v }
                : { mode: 'FINITE', unit: v === 'DAY' ? 'DAY' : 'MONTH', count: v === 'DAY' ? 30 : 12 },
            );
          }}
        >
          <option value="PERPETUAL">Lifetime</option>
          <option value="MONTH">Months</option>
          <option value="DAY">Days</option>
          {optional && <option value="NONE">Not included</option>}
        </select>
      </div>
    </fieldset>
  );
}
export function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center sm:py-14">
      <svg viewBox="0 0 166 104" width="152" aria-hidden="true" fill="none">
        <ellipse cx="83" cy="95" rx="55" ry="5" fill="#edf0f5" />
        <g transform="rotate(-10 80 52)">
          <rect x="38" y="17" width="76" height="71" rx="9" fill="#ffedd5" stroke="#fdba74" />
          <rect x="49" y="10" width="77" height="72" rx="9" fill="white" stroke="#334155" strokeWidth="2" />
          <path d="M61 26h30m-30 10h45M61 46h20" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
        </g>
        <circle cx="110" cy="66" r="25" fill="#c54300" stroke="white" strokeWidth="4" />
        <path d="M111 65a7 7 0 1 0-2-2l-11 11v4h5v-4h4v-4z" stroke="white" strokeLinejoin="round" strokeWidth="2" />
        <path d="M23 42h12m-6-6v12m111-24h10m-5-5v10" stroke="#fd923c" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <h3 className="text-lg font-bold">{title}</h3>
      <p className={`${muted} max-w-sm`}>{text}</p>
      {children}
    </div>
  );
}
