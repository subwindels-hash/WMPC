import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import RegisterForm from '@/components/auth/RegisterForm';

const register = vi.fn(async () => ({ meta: { requestStatus: 'rejected' }, payload: undefined }));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ register, isLoading: false, error: null, clearError: vi.fn() }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

function chooseRole(label: string) {
  fireEvent.click(screen.getByRole('radio', { name: label }));
}

describe('Create your account page asks the selling question', () => {
  beforeEach(() => register.mockClear());

  it('does not ask it for customers', () => {
    render(<RegisterForm />);
    expect(screen.queryByLabelText(/What are you selling/)).toBeNull();
    expect(screen.queryByLabelText(/What services do you render/)).toBeNull();
  });

  it('asks what the vendor sells on the same page when Vendor is chosen', () => {
    render(<RegisterForm />);
    chooseRole('Vendor');
    expect(screen.getByLabelText(/What are you selling/)).toBeTruthy();
  });

  it('switches to the services question when the vendor type is Service', () => {
    render(<RegisterForm />);
    chooseRole('Vendor');
    fireEvent.change(document.getElementById('vendor-type') as HTMLSelectElement, { target: { value: 'SERVICE' } });
    expect(screen.getByLabelText(/What services do you render/)).toBeTruthy();
  });
});
