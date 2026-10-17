'use client';

import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '@/store';
import { fetchWallet } from '@/store/walletSlice';
import { useIsAuthenticated } from './useIsAuthenticated';

/** No wallet request or cached balance is available before profile validation. */
export function useWalletBalance(): number | null {
  const authenticated = useIsAuthenticated();
  const userId = useSelector((state: RootState) => state.auth.user?.id);
  const wallet = useSelector((state: RootState) => state.wallet.wallet);
  const dispatch = useDispatch<AppDispatch>();

  useEffect(() => {
    if (authenticated && userId) void dispatch(fetchWallet());
  }, [authenticated, userId, dispatch]);

  return authenticated && wallet ? Number(wallet.balance) : null;
}
