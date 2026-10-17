'use client';

import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { getAccessToken } from '@/lib/api';

/**
 * True only for signed-in visitors. Redux is the source of truth; the stored
 * access token covers the brief period before /profile resolves.
 *
 * The mounted gate keeps the first client render identical to the server
 * render, so signed-in state never causes a hydration mismatch. Used to gate
 * every wallet surface: guests must never see a wallet.
 */
export function useIsAuthenticated(): boolean {
  const { isAuthenticated, user } = useSelector((state: RootState) => state.auth);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (isAuthenticated && user) return true;
  if (!mounted) return false;
  return Boolean(getAccessToken());
}
