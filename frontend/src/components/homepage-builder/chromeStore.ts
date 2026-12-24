'use client';

import { useSyncExternalStore } from 'react';
import type { Footer, Header } from './types';

/**
 * The header and footer settings the shared site chrome should show: what is
 * published, or the draft while the editor preview is open.
 */
export interface Chrome { header: Header; footer: Footer }

let published: Chrome | null = null;
let preview: Chrome | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export function setPublishedChrome(chrome: Chrome | null) { published = chrome; emit(); }
export function setPreviewChrome(chrome: Chrome | null) { preview = chrome; emit(); }

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export const useChrome = () => useSyncExternalStore(subscribe, () => preview ?? published, () => null);
