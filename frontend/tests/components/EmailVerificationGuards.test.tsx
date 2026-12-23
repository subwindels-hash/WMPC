import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import PortalGuard from '@/components/auth/PortalGuard';

const mocks = vi.hoisted(() => ({
  user: null as { roleName: string; emailVerified?: boolean } | null,
  replace: vi.fn(),
  push: vi.fn(),
}));

vi.mock('react-redux', () => ({
  useSelector: (selector: (state: unknown) => unknown) =>
    selector({
      auth: {
        user: mocks.user,
        isAuthenticated: Boolean(mocks.user),
        isLoading: false,
        hasInitialized: true,
      },
    }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mocks.replace, push: mocks.push }),
}));

const SECRET = 'DASHBOARD-CONTENT';

function setUser(emailVerified: boolean | undefined) {
  mocks.user = { roleName: 'CUSTOMER', ...(emailVerified === undefined ? {} : { emailVerified }) };
}

describe('email verification dashboard guards', () => {
  beforeEach(() => {
    mocks.replace.mockReset();
    mocks.push.mockReset();
  });

  it('ProtectedRoute never mounts children for an unverified session and redirects to verification', () => {
    setUser(false);
    render(
      <ProtectedRoute allowedRoles={['CUSTOMER']}>
        <div>{SECRET}</div>
      </ProtectedRoute>,
    );
    expect(screen.queryByText(SECRET)).toBeNull();
    expect(mocks.replace).toHaveBeenCalledWith('/email-verification-required');
  });

  it('ProtectedRoute renders children for a verified session', () => {
    setUser(true);
    render(
      <ProtectedRoute allowedRoles={['CUSTOMER']}>
        <div>{SECRET}</div>
      </ProtectedRoute>,
    );
    expect(screen.getByText(SECRET)).toBeTruthy();
    expect(mocks.replace).not.toHaveBeenCalledWith('/email-verification-required');
  });

  it('PortalGuard never mounts children for an unverified session and redirects to verification', () => {
    setUser(false);
    render(
      <PortalGuard requiredRole="CUSTOMER">
        <div>{SECRET}</div>
      </PortalGuard>,
    );
    expect(screen.queryByText(SECRET)).toBeNull();
    expect(mocks.replace).toHaveBeenCalledWith('/email-verification-required');
  });

  it('PortalGuard renders children for a verified session', () => {
    setUser(true);
    render(
      <PortalGuard requiredRole="CUSTOMER">
        <div>{SECRET}</div>
      </PortalGuard>,
    );
    expect(screen.getByText(SECRET)).toBeTruthy();
    expect(mocks.replace).not.toHaveBeenCalledWith('/email-verification-required');
  });
});
