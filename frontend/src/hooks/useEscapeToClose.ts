'use client';

import { useEffect } from 'react';

/**
 * Close an overlay when Escape is pressed.
 *
 * Several overlays in this application were dismissible only by clicking the
 * backdrop. That is a pointer-only affordance: a keyboard or screen-reader
 * user could open the overlay and then have no way to leave it except the
 * close button, if one existed at all.
 *
 * Marking such a backdrop `role="presentation"` satisfies a linter, but it is
 * only *honest* once the interaction it replaces exists somewhere else. This
 * hook is that somewhere else, so the backdrop can be treated as decoration
 * because dismissal genuinely lives on the keyboard.
 *
 * @param active whether the overlay is currently open
 * @param onClose invoked on Escape
 */
export function useEscapeToClose(active: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!active) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [active, onClose]);
}
