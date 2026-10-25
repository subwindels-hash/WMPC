'use client';

import type { SearchModeCapability } from '@/lib/searchCapabilities';
import { formatBytes } from '@/lib/searchCapabilities';

/**
 * Small shared UI pieces for the unified search modes.
 *
 * Their purpose is honesty and consistency: every mode explains its real state
 * (engine, limits, privacy) using the capability payload from the API, shows
 * failures as failures with an actionable retry, and never renders a decorative
 * control that cannot work.
 */

export function ModeStatusBanner({ capability }: { capability: SearchModeCapability | null }) {
  if (!capability) return null;
  const tone = capability.available
    ? 'border-slate-200 bg-slate-50 text-slate-700'
    : 'border-amber-300 bg-amber-50 text-amber-900';
  return (
    <div className={`rounded-lg border p-3 text-xs leading-5 ${tone}`}>
      <p className="font-bold">
        {capability.label} — {capability.available ? 'available' : 'not available right now'}
      </p>
      <p className="mt-1">{capability.status}</p>
      {capability.reason && <p className="mt-1">{capability.reason}</p>}
      {capability.configuration && (
        <p className="mt-1 font-mono text-[11px] text-slate-600">Operators: {capability.configuration}</p>
      )}
      <p className="mt-1 text-[11px] opacity-80">Engine: {capability.engine}</p>
    </div>
  );
}

export function ModeError({ message, onRetry, retryLabel = 'Try again' }: { message: string; onRetry?: () => void; retryLabel?: string }) {
  return (
    <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
      {message}
      {onRetry && (
        <button type="button" onClick={onRetry} className="ml-2 font-bold underline underline-offset-2">
          {retryLabel}
        </button>
      )}
    </p>
  );
}

export function ModeNotice({ message }: { message: string }) {
  return (
    <p role="status" className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
      {message}
    </p>
  );
}

export function PrivacyNote({ text }: { text?: string }) {
  if (!text) return null;
  return <p className="text-[11px] leading-5 text-slate-500">{text}</p>;
}

export function UploadHint({ capability }: { capability: SearchModeCapability | null }) {
  if (!capability) return null;
  const size = formatBytes(capability.maxUploadBytes);
  const accepts = capability.accepts?.length ? capability.accepts.join(', ') : '';
  if (!size && !accepts) return null;
  return (
    <p className="text-[11px] leading-5 text-slate-500">
      {accepts && <>Accepted: {accepts}. </>}
      {size && <>Maximum file size: {size}. </>}
      Files are validated on the server by their real content, not by their declared type.
    </p>
  );
}

export function BusyRow({ label }: { label: string }) {
  return (
    <p role="status" aria-live="polite" className="flex items-center gap-2 text-sm text-slate-600">
      <span aria-hidden="true" className="inline-block h-3 w-3 animate-ping rounded-full bg-primary-600" />
      {label}
    </p>
  );
}

/** Accessible primary/secondary button styling shared by the mode panels. */
export const primaryButton = 'min-h-11 rounded-lg bg-primary-700 px-5 text-sm font-bold text-white hover:bg-primary-900 disabled:cursor-not-allowed disabled:opacity-60';
export const secondaryButton = 'min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60';
export const dangerButton = 'min-h-11 rounded-lg border border-rose-300 bg-white px-4 text-sm font-bold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60';
export const fieldClass = 'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-primary-600 focus:outline-none focus:ring-2 focus:ring-primary-100';
