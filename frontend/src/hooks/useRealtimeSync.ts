'use client';

import { useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '@/store';
import { eventReceived, snapshotReceived } from '@/store/realtimeSlice';
import { realtimeClient, type RealtimePrincipal } from '@/lib/realtime';
import { getSelectedTenantId } from '@/lib/tenantStorage';

/**
 * Attaches the shared real-time connection to the Redux store.
 *
 * Mounted once (in `Providers`). It does not own any data: envelopes land in
 * `state.realtime`, whose revisions the middleware uses to re-run the existing
 * fetchers. Signing in/out or switching tenant re-scopes the connection so a
 * new account never inherits the previous one's cursor or rooms.
 */
export function useRealtimeSync(): void {
  const dispatch = useDispatch<AppDispatch>();
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);

  const principal = useMemo<RealtimePrincipal>(() => {
    if (!isAuthenticated || !user) return null;
    return {
      userId: user.id,
      role: user.roleName,
      tenantId: getSelectedTenantId(),
      vendorId: user.vendorProfile?.id ?? user.id,
    };
  }, [isAuthenticated, user]);

  const userId = principal?.userId ?? null;
  const role = principal?.role ?? null;
  const tenantId = principal?.tenantId ?? null;

  useEffect(() => {
    const unsubscribe = realtimeClient.onSnapshot((snapshot) => {
      dispatch(snapshotReceived(snapshot));
    });

    realtimeClient.start({ userId, role, tenantId }, (envelope, meta) => {
      dispatch(eventReceived({ envelope, replay: meta.replay }));
    });

    return () => {
      unsubscribe();
      // The socket stays open across route changes — only the subscription of
      // this component is dropped. `realtimeClient.stop()` is reserved for
      // sign-out/testing so we never tear down a working connection on
      // navigation.
    };
  }, [dispatch, userId, role, tenantId]);
}

export default useRealtimeSync;
