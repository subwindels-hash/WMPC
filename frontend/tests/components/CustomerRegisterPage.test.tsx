import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CustomerRegisterPage from '@/app/customer/register/page';

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ login: vi.fn(), isLoading: false, error: null, clearError: vi.fn() }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe('customer registration country', () => {
  it('suggests a country, allows correction, and submits the selection', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (url === '/api/localization/country') return { ok: true, json: async () => ({ country: null }) } as Response;
      return { ok: true, json: async () => ({ success: false }) } as Response;
    });
    render(<CustomerRegisterPage />);
    const country = screen.getByLabelText('Country') as HTMLSelectElement;
    expect(country.value).toBe('GB');
    fireEvent.change(country, { target: { value: 'GH' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Create Account' }).closest('form')!);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/v1/auth/register', expect.anything()));
    const registrationCall = fetchMock.mock.calls.find(([url]) => url === '/api/v1/auth/register')!;
    const body = JSON.parse(registrationCall[1]!.body as string);
    expect(body.countryCode).toBe('GH');
    expect(body.roleName).toBe('CUSTOMER');
  });
});
