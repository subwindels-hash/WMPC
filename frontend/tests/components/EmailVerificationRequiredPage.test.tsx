import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import EmailVerificationRequiredPage from '@/app/email-verification-required/page';
import PortalLoginForm from '@/components/auth/PortalLoginForm';
import LoginForm from '@/components/auth/LoginForm';

const mocks = vi.hoisted(() => ({
  user: null as { email?: string } | null,
  logout: vi.fn(),
  login: vi.fn(),
  clearError: vi.fn(),
  post: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  dispatch: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: mocks.user,
    logout: mocks.logout,
    login: mocks.login,
    isLoading: false,
    error: null,
    clearError: mocks.clearError,
  }),
}));
vi.mock('@/lib/api', () => ({ default: { post: mocks.post } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push, replace: mocks.replace }) }));
vi.mock('react-redux', () => ({ useDispatch: () => mocks.dispatch }));
vi.mock('@/components/auth/SocialLoginButtons', () => ({ default: () => null }));
vi.mock('@/components/auth/BotProtection', () => ({
  default: () => null,
  useBotChallenge: () => ({ getToken: vi.fn(async () => undefined), reset: vi.fn() }),
}));

describe('email verification messaging', () => {
  beforeEach(() => {
    mocks.user = null;
    mocks.post.mockReset();
    window.history.replaceState({}, '', '/email-verification-required');
  });

  it('tells unverified users to check Spam, Junk, or Promotions even when user email is not loaded', () => {
    render(<EmailVerificationRequiredPage />);
    expect(screen.getByText('Please check your email to complete verification.')).toBeTruthy();
    expect(screen.getByText(/your registered email address/i)).toBeTruthy();
    expect(screen.getByText('Spam, Junk, or Promotions')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'contact our support team' }).getAttribute('href')).toBe('/contact');
    expect(screen.getByText('Thank you for choosing Windels Marketplace Community!')).toBeTruthy();
    expect(screen.getByText(/automatically deleted if your email address is not verified within five days/i)).toBeTruthy();
  });

  it('shows the registered email address when available', () => {
    mocks.user = { email: 'ada@example.com' };
    render(<EmailVerificationRequiredPage />);
    expect(screen.getByText('ada@example.com')).toBeTruthy();
    expect(screen.getByText('Spam, Junk, or Promotions')).toBeTruthy();
  });

  it('reminds users to check Spam, Junk, or Promotions in the resend fallback message', async () => {
    mocks.post.mockResolvedValueOnce({ data: { data: {} } });
    render(<EmailVerificationRequiredPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Resend verification email' }));
    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Spam, Junk, or Promotions');
  });

  it('shows the verification and spam-folder notice on PortalLoginForm after registration', async () => {
    window.history.replaceState({}, '', '/vendor/login?registered=1');
    render(<PortalLoginForm portalRole="VENDOR" />);
    expect(await screen.findByText('Please check your email to complete verification.')).toBeTruthy();
    expect(screen.getByText('Spam, Junk, or Promotions')).toBeTruthy();
    expect(screen.getByText(/sign in to request a new verification link/i)).toBeTruthy();
  });

  it('shows the verification and spam-folder notice on LoginForm after registration', async () => {
    window.history.replaceState({}, '', '/login?registered=1');
    render(<LoginForm />);
    expect(await screen.findByText('Please check your email to complete verification.')).toBeTruthy();
    expect(screen.getByText('Spam, Junk, or Promotions')).toBeTruthy();
  });
});
