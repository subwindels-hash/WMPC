import { useDispatch, useSelector } from 'react-redux';
import { useCallback } from 'react';
import { RootState, AppDispatch } from '@/store';
import { login, register, logout, fetchProfile, clearError } from '@/store/authSlice';
import { LoginInput, RegisterInput } from '@/types/auth.types';

export function useAuth() {
  const dispatch = useDispatch<AppDispatch>();
  const { user, isAuthenticated, isLoading, error, redirectTo } = useSelector(
    (state: RootState) => state.auth
  );

  const handleLogin = useCallback(
    (input: LoginInput) => dispatch(login(input)),
    [dispatch]
  );

  const handleRegister = useCallback(
    (input: RegisterInput) => dispatch(register(input)),
    [dispatch]
  );

  const handleLogout = useCallback(
    () => dispatch(logout()),
    [dispatch]
  );

  const handleFetchProfile = useCallback(
    () => dispatch(fetchProfile()),
    [dispatch]
  );

  const handleClearError = useCallback(
    () => dispatch(clearError()),
    [dispatch]
  );

  return {
    user,
    isAuthenticated,
    isLoading,
    error,
    redirectTo,
    login: handleLogin,
    register: handleRegister,
    logout: handleLogout,
    fetchProfile: handleFetchProfile,
    clearError: handleClearError,
  };
}
