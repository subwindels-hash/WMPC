'use client';

import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';

/**
 * Only a server-verified account may reveal private UI. A stored access token
 * can be expired or revoked, so it must never make a visitor "signed in".
 * The mounted gate also keeps the initial server/client markup identical.
 */
export function useIsAuthenticated(): boolean {
  const auth = useSelector((state: RootState) => state?.auth);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  return mounted && Boolean(auth?.isAuthenticated) && Boolean(auth?.user);
}
