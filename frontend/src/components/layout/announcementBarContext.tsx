'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

type AnnouncementBarContextValue = {
  /** True while a page-level campaign bar (e.g. the Christmas bar) is mounted. */
  suppressed: boolean;
  /** Register a campaign bar; returns nothing — use the hook for auto-cleanup. */
  claim: () => void;
  release: () => void;
};

const AnnouncementBarContext = createContext<AnnouncementBarContextValue | null>(null);

/**
 * Coordinates the global moving announcement bar with page-level campaign bars.
 *
 * Templates such as the Christmas homepage render their own admin-configurable
 * announcement bar. Without coordination the user would see two stacked bars,
 * so a campaign bar "claims" the slot while mounted and the global bar steps
 * aside. Reference counted so overlapping mounts during a route transition
 * cannot leave the slot stuck in either state.
 */
export function AnnouncementBarProvider({ children }: { children: React.ReactNode }) {
  const [claims, setClaims] = useState(0);

  const claim = useCallback(() => setClaims(count => count + 1), []);
  const release = useCallback(() => setClaims(count => Math.max(0, count - 1)), []);

  const value = useMemo(
    () => ({ suppressed: claims > 0, claim, release }),
    [claims, claim, release],
  );

  return <AnnouncementBarContext.Provider value={value}>{children}</AnnouncementBarContext.Provider>;
}

/** Read-only: is a campaign bar currently occupying the announcement slot? */
export function useAnnouncementBarSuppressed(): boolean {
  return useContext(AnnouncementBarContext)?.suppressed ?? false;
}

/**
 * Call from a page-level campaign bar to hide the global bar while it renders.
 * Safe to call when no provider is present (the hook simply does nothing).
 */
export function useClaimAnnouncementSlot(active = true): void {
  const context = useContext(AnnouncementBarContext);
  const claim = context?.claim;
  const release = context?.release;

  useEffect(() => {
    if (!active || !claim || !release) return;
    claim();
    return () => release();
  }, [active, claim, release]);
}
