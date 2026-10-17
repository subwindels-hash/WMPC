'use client';

import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { getAccessToken } from '@/lib/api';

/**
 * True only for signed-in visitors. Redux is the source of truth; the
 * stored access token covers the brief period before /profile resolves.
 * Used to gate every wallet surface: guests must never see a wallet.
 */
export function useIsAuthenticated(): boolean {
  const { isAuthenticated, user } = useSelector((s: RootState) => s.auth);
  if (isAuthenticated && user) return true;
  if (typeof window === 'undefined') return false;
  // Token alone is not proof of a loaded profile — only trust Redux for
  // rendering balances, but a token + pending profile still counts as
  // signed-in for link visibility (the /wallet page re-checks itself).
  return isAuthenticated || Boolean(getAccessToken());
}
