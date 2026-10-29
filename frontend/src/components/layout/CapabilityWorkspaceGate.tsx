'use client';

import { useState, type ReactNode } from 'react';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

/**
 * Authenticated interactive console gate for PlatformCapabilityPage routes.
 *
 * Signed-out visitors see only the public capability overview (keeping SSR
 * output free of private account/wallet controls and preserving guest privacy).
 * Signed-in users can expand the live module console on demand.
 */
export default function CapabilityWorkspaceGate({ workspace }: { workspace?: ReactNode }) {
  const isAuthenticated = useIsAuthenticated();
  const [open, setOpen] = useState(false);

  if (!workspace || !isAuthenticated) {
    return null;
  }

  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-primary-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Interactive Workspace</p>
          <h2 className="mt-1 text-base font-extrabold text-slate-900">Live module console</h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Open the interactive operational console for this capability under your authenticated session.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="rounded-lg bg-primary-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-primary-800"
        >
          {open ? 'Hide interactive console' : 'Open interactive console'}
        </button>
      </div>
      {open ? <div className="mt-6 min-w-0 overflow-x-auto border-t border-slate-200 pt-6">{workspace}</div> : null}
    </section>
  );
}
