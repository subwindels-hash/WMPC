import { useEffect, useMemo } from "react";
import { useAppDispatch, useAppSelector } from "../store";
import {
  eventReceived,
  realtimeReset,
  snapshotReceived,
} from "../store/realtimeSlice";
import {
  realtimeClient,
  type RealtimePrincipal,
} from "../services/realtime.service";

/**
 * Connects the shared mobile socket to the Redux store.
 *
 * Mounted once by `<RealtimeBridge />` inside `<Provider>`. Signing in, signing
 * out or switching tenant re-scopes the socket and resets the cursor, so a new
 * account can never inherit the previous one's replay position.
 */
export function useRealtimeSync(): void {
  const dispatch = useAppDispatch();
  const { user, isAuthenticated } = useAppSelector((state) => state.auth);

  const principal = useMemo<RealtimePrincipal>(() => {
    if (!isAuthenticated || !user) return null;
    return {
      userId: user.id,
      role: user.roleName,
      tenantId: null,
      vendorId: user.vendorProfile?.id ?? user.id,
    };
  }, [isAuthenticated, user]);

  const userId = principal?.userId ?? null;
  const role = principal?.role ?? null;

  useEffect(() => {
    const unsubscribe = realtimeClient.onSnapshot((snapshot) => {
      dispatch(snapshotReceived(snapshot));
    });

    void realtimeClient.start({ userId, role }, (envelope, meta) => {
      dispatch(eventReceived({ envelope, replay: meta.replay }));
    });

    return () => {
      unsubscribe();
      // The bridge sits above the navigator, so unmounting it means the app is
      // going away (or the signed-in principal changed): close the socket and
      // drop throttled refreshes so nothing dispatches into a dead tree.
      realtimeClient.stop();
      dispatch(realtimeReset());
    };
  }, [dispatch, userId, role]);
}

export default useRealtimeSync;
