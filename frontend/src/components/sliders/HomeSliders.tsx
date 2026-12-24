'use client';

import { createContext, useContext, type ReactNode } from 'react';

/** The homepage draws its own search header, so its top sliders are drawn below that. */
export const HomeSlidersContext = createContext<ReactNode>(null);

export default function HomeSliders() {
  return <>{useContext(HomeSlidersContext)}</>;
}
