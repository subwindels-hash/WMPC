'use client';

import { useEffect, useRef } from 'react';

const MENU_OPENED = 'wmpc:menu-opened';

/**
 * Keeps exactly one WMPC menu open at a time.
 *
 * The header menus, the bottom-nav sheet, the cart drawer, the language and
 * currency popover and the bell menu each own their own `useState`. Without a
 * shared signal, opening one left the previous one open behind it — two
 * overlays, two close buttons, and a stuck panel if the topmost one was
 * dismissed by an outside click.
 *
 * Every menu calls this with a stable `id`; when one opens it broadcasts, and
 * the others close themselves. The hook only reacts to *another* menu opening,
 * so a menu can never close itself through this path.
 */
export function useExclusiveMenu(id: string, open: boolean, close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    const onOpened = (event: Event) => {
      const opened = (event as CustomEvent<{ id?: string }>).detail;
      if (!opened || opened.id === id) return;
      closeRef.current();
    };
    window.addEventListener(MENU_OPENED, onOpened);
    return () => window.removeEventListener(MENU_OPENED, onOpened);
  }, [id]);

  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new CustomEvent(MENU_OPENED, { detail: { id } }));
  }, [id, open]);
}
