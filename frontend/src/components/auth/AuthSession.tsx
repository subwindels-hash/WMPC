'use client';

import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '@/store';
import { fetchProfile, sessionCleared } from '@/store/authSlice';
import { AUTH_SESSION_CLEARED_EVENT, getAccessToken } from '@/lib/api';

/** Restore a verified session on every route, not just homepage themes. */
export default function AuthSession() {
  const dispatch = useDispatch<AppDispatch>();
  const { hasInitialized, isLoading } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    if (hasInitialized || isLoading) return;
    if (getAccessToken()) void dispatch(fetchProfile());
    else dispatch(sessionCleared());
  }, [dispatch, hasInitialized, isLoading]);

  useEffect(() => {
    const clearSession = () => { dispatch(sessionCleared()); };
    const syncSession = (event: StorageEvent) => {
      if (event.key !== null && event.key !== 'wmpc_access_token' && event.key !== 'wmpc_refresh_token') return;
      // Never keep the previous account's private UI while a different tab
      // signs out or switches accounts. A stored token alone grants no UI.
      clearSession();
      if (getAccessToken()) void dispatch(fetchProfile());
    };
    window.addEventListener(AUTH_SESSION_CLEARED_EVENT, clearSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(AUTH_SESSION_CLEARED_EVENT, clearSession);
      window.removeEventListener('storage', syncSession);
    };
  }, [dispatch]);

  return null;
}
