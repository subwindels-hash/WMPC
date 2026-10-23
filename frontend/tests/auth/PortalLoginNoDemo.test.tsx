import fs from 'node:fs';
import path from 'node:path';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import authReducer from '@/store/authSlice';
import VendorLoginPage from '@/app/vendor/login/page';
import DeliveryLoginPage from '@/app/delivery/login/page';
import AdminLoginPage from '@/app/admin/login/page';
import SuperAdminLoginPage from '@/app/super-admin/login/page';

// The Vendor, Delivery, Admin and Super Admin sign-in pages must offer the
// real email + password form only: no demo-credential panel, no "fill
// credentials" shortcut, no pre-populated fields, and no client-side role
// selection that skips the server's credential check.

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), replace: vi.fn(), push: vi.fn() }));
vi.mock('@/lib/api', () => ({
  default: { get: mocks.get, post: mocks.post },
  setTokens: vi.fn(),
  clearTokens: vi.fn(),
  getAccessToken: () => null,
  getRefreshToken: () => null,
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mocks.replace, push: mocks.push }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock('@/components/brand/BrandLogo', () => ({ BrandLockup: () => <span>WMPC</span> }));

const PORTALS: Array<[string, () => JSX.Element, string]> = [
  ['Vendor', VendorLoginPage, 'VENDOR'],
  ['Delivery', DeliveryLoginPage, 'DELIVERY'],
  ['Admin', AdminLoginPage, 'ADMIN'],
  ['Super Admin', SuperAdminLoginPage, 'SUPER_ADMIN'],
];

async function renderPortal(Page: () => JSX.Element) {
  const store = configureStore({ reducer: { auth: authReducer } });
  let utils!: ReturnType<typeof render>;
  // Let the provider-config fetch (social login / bot protection) settle.
  await act(async () => {
    utils = render(
      <Provider store={store}>
        <Page />
      </Provider>,
    );
  });
  return utils;
}

const DEMO_COPY = /demo|quick login|login as|fill .*credentials|use this .*account|all demo accounts/i;
const KNOWN_DEMO_SECRETS = [
  'Password123!',
  'SuperAdmin@2024',
  'Vendor@2024',
  'Delivery@2024',
  'Customer@2024',
  'demo1234',
  '@windels.test',
  '@wmpc.demo',
  'superadmin@windels.com',
];

beforeEach(() => {
  mocks.get.mockReset().mockResolvedValue({ data: { data: null } });
  mocks.post.mockReset();
  mocks.replace.mockReset();
  mocks.push.mockReset();
});

describe.each(PORTALS)('%s login page has no demo-login shortcuts', (_label, Page) => {
  it('renders the real form with empty, unpopulated credential fields', async () => {
    await renderPortal(Page);

    const email = screen.getByLabelText('Email address') as HTMLInputElement;
    const password = screen.getByLabelText('Password') as HTMLInputElement;
    expect(email.value).toBe('');
    expect(password.value).toBe('');
    expect(password.type).toBe('password');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password');
  });

  it('shows no demo panel, quick-login button, or credential text', async () => {
    const { container } = await renderPortal(Page);

    expect(screen.queryByRole('button', { name: DEMO_COPY })).toBeNull();
    expect(container.textContent ?? '').not.toMatch(DEMO_COPY);
    for (const secret of KNOWN_DEMO_SECRETS) {
      expect(container.textContent ?? '').not.toContain(secret);
    }
    // The only buttons are the real form's (plus the Super Admin bootstrap tabs).
    const names = screen.getAllByRole('button').map((button) => button.textContent?.trim());
    for (const name of names) {
      expect(['Sign in', 'Sign In', 'First Super Admin Sign-Up', 'Create First Super Admin & Sign In']).toContain(name);
    }
  });

  it('sends exactly what the user typed to the real login endpoint and shows the server rejection', async () => {
    mocks.post.mockRejectedValueOnce({ response: { data: { error: { message: 'Invalid email or password' } } } });
    await renderPortal(Page);

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'someone@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'not-the-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
    const loginCalls = mocks.post.mock.calls.filter(([url]) => url === '/auth/login');
    expect(loginCalls).toHaveLength(1);
    expect(loginCalls[0][1]).toMatchObject({ email: 'someone@example.com', password: 'not-the-password' });
    // A rejected sign-in must not navigate anywhere.
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it('only navigates after the server returns a session, to the role the SERVER reported', async () => {
    mocks.post.mockResolvedValueOnce({
      data: {
        data: {
          accessToken: 'a',
          refreshToken: 'r',
          user: { id: 1, email: 'real@example.com', roleName: 'CUSTOMER' },
        },
      },
    });
    await renderPortal(Page);

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'real@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'a-real-password-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    // Visiting a staff portal does not make the user staff: the destination is
    // derived from the role in the server's response, not from the portal URL.
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/dashboard'));
  });
});

describe('source guard: no demo credentials or demo-login code in the login UI', () => {
  const SRC = path.resolve(__dirname, '../../src');

  function read(rel: string) {
    return fs.readFileSync(path.join(SRC, rel), 'utf8');
  }

  it('PortalLoginForm has no demo accounts, hints, or fill helpers', () => {
    const src = read('components/auth/PortalLoginForm.tsx');
    expect(src).not.toMatch(/demo/i);
    expect(src).not.toMatch(/showDemoHints|fillDemo|demoAccounts/);
    for (const secret of KNOWN_DEMO_SECRETS) expect(src).not.toContain(secret);
  });

  it('no login component or route under src/ embeds a known demo credential', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
          const text = fs.readFileSync(full, 'utf8');
          if (KNOWN_DEMO_SECRETS.some((secret) => text.includes(secret))) offenders.push(path.relative(SRC, full));
        }
      }
    };
    walk(SRC);
    expect(offenders).toEqual([]);
  });
});
