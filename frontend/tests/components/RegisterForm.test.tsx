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
  beforeEach(() => {
    register.mockClear();
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-NG']);
  });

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

  it('lets every role change the detected country', () => {
    render(<RegisterForm />);
    const country = document.getElementById('countryCode') as HTMLSelectElement;
    expect(country.value).toBe('NG');
    fireEvent.change(country, { target: { value: 'GH' } });
    expect(country.value).toBe('GH');
    chooseRole('Vendor');
    expect((document.getElementById('countryCode') as HTMLSelectElement).value).toBe('GH');
  });

  it('suggests the browser country and submits a manual choice', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
    render(<RegisterForm />);
    const country = screen.getByLabelText('Country') as HTMLSelectElement;
    expect(country.value).toBe('GB');
    expect(screen.getByLabelText('Phone number (optional)')).toHaveAttribute('placeholder', '+44 ...');
    fireEvent.change(country, { target: { value: 'GH' } });
    expect(screen.getByLabelText('Phone number (optional)')).toHaveValue('');
    chooseRole('Delivery');
    fireEvent.change(screen.getByLabelText('First name'), { target: { name: 'firstName', value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('Last name'), { target: { name: 'lastName', value: 'Obi' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { name: 'email', value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { name: 'password', value: 'Password123!' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { name: 'confirmPassword', value: 'Password123!' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Create account' }).closest('form')!);
    await vi.waitFor(() => expect(register).toHaveBeenCalledWith(expect.objectContaining({ countryCode: 'GH', roleName: 'DELIVERY' })));
  });

  it('requires a selection when detection is unsupported or unavailable', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-HK']);
    render(<RegisterForm />);
    const country = screen.getByLabelText('Country') as HTMLSelectElement;
    expect(country.value).toBe('');
    expect(country.required).toBe(true);
  });

  it('changes the phone calling code to the vendor country', () => {
    render(<RegisterForm />);
    chooseRole('Vendor');
    fireEvent.change(document.getElementById('phone') as HTMLInputElement, { target: { name: 'phone', value: '+234 8012345678' } });
    fireEvent.change(document.getElementById('countryCode') as HTMLSelectElement, { target: { name: 'countryCode', value: 'KE' } });
    expect((document.getElementById('phone') as HTMLInputElement).value).toBe('+254 8012345678');
  });

  it('changes the phone calling code for customers too', () => {
    render(<RegisterForm />);
    fireEvent.change(document.getElementById('phone') as HTMLInputElement, { target: { name: 'phone', value: '+234 8012345678' } });
    fireEvent.change(document.getElementById('countryCode') as HTMLSelectElement, { target: { name: 'countryCode', value: 'KE' } });
    expect((document.getElementById('phone') as HTMLInputElement).value).toBe('+254 8012345678');
  });

  it('changes the phone calling code for delivery users too', () => {
    render(<RegisterForm />);
    fireEvent.click(screen.getByRole('radio', { name: 'Delivery' }));
    fireEvent.change(document.getElementById('phone') as HTMLInputElement, { target: { name: 'phone', value: '+234 8012345678' } });
    fireEvent.change(document.getElementById('countryCode') as HTMLSelectElement, { target: { name: 'countryCode', value: 'GH' } });
    expect((document.getElementById('phone') as HTMLInputElement).value).toBe('+233 8012345678');
  });
});
