'use client';

import { useSyncExternalStore } from 'react';
import type { Footer } from './types';

/** Lets the published homepage add to the footer that the site chrome renders. */
let current: Footer | null = null;
const listeners = new Set<() => void>();

export function setHomepageFooter(footer: Footer | null) {
  current = footer;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const useHomepageFooter = () => useSyncExternalStore(subscribe, () => current, () => null);
