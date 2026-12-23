import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import VerifyEmailPage from '@/app/verify-email/page';

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  token: 'valid-token-value-0123456789abcdef',
}));

vi.mock('@/lib/api', () => ({ default: { post: mocks.post } }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(mocks.token ? `token=${mocks.token}` : ''),
}));

describe('verify-email landing page', () => {
  beforeEach(() => {
    mocks.post.mockReset();
    mocks.token = 'valid-token-value-0123456789abcdef';
  });

  it('redeems the token from the link exactly once and routes by role after success', async () => {
    mocks.post.mockResolvedValueOnce({
      data: { data: { email: 'vendor@example.com', verified: true, roleName: 'VENDOR' } },
    });
    render(<VerifyEmailPage />);

    expect(await screen.findByText('vendor@example.com is confirmed.')).toBeTruthy();
    expect(mocks.post).toHaveBeenCalledTimes(1);
    expect(mocks.post).toHaveBeenCalledWith('/auth/verify-email', { token: mocks.token });

    const continueLink = await screen.findByRole('link', { name: 'Continue to your dashboard' });
    expect(continueLink.getAttribute('href')).toBe('/dashboard/vendor');
  });

  it('falls back to sign-in when the response carries no role', async () => {
    mocks.post.mockResolvedValueOnce({
      data: { data: { email: 'someone@example.com', verified: true } },
    });
    render(<VerifyEmailPage />);

    const continueLink = await screen.findByRole('link', { name: 'Continue to sign in' });
    expect(continueLink.getAttribute('href')).toBe('/login');
  });

  it('shows the server error for an invalid or expired link', async () => {
    mocks.post.mockRejectedValueOnce({
      response: { data: { error: { message: 'Verification token is invalid or expired' } } },
    });
    render(<VerifyEmailPage />);

    expect(await screen.findByText('Verification token is invalid or expired')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Sign in to request a new link' }).getAttribute('href')).toBe('/login');
  });

  it('does not call the API when the link has no token', async () => {
    mocks.token = '';
    render(<VerifyEmailPage />);

    expect(await screen.findByText(/missing its confirmation token/i)).toBeTruthy();
    expect(mocks.post).not.toHaveBeenCalled();
  });
});
