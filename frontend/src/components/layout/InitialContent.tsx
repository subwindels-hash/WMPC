'use client';

import { createContext, type ReactNode } from 'react';
import type { InitialPageLayout } from '@/components/homepage-builder/usePageLayout';
import type { InitialSliders } from '@/components/sliders/useSliders';

export interface InitialContent { pageLayout: InitialPageLayout | null; sliders: InitialSliders | null }

/** What the server fetched for the first page shown, so that it is in the server HTML. */
export const InitialContentContext = createContext<InitialContent>({ pageLayout: null, sliders: null });

export default function InitialContentProvider({ value, children }: { value: InitialContent; children: ReactNode }) {
  return <InitialContentContext.Provider value={value}>{children}</InitialContentContext.Provider>;
}
