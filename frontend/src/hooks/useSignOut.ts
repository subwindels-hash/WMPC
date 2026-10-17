'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import { logout } from '@/store/authSlice';

/**
 * Sign out from any header/menu surface.
 *
 * Clears the session through the store (the thunk always clears tokens, even
 * if the API call fails) and returns the visitor to the portal chooser, so no
 * private surface — wallet included — stays on screen.
 */
export function useSignOut() {
  const dispatch = useDispatch();
  const router = useRouter();

  return useCallback(async () => {
    await dispatch(logout() as never);
    router.push('/portal');
  }, [dispatch, router]);
}
