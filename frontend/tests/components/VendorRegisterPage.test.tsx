import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import VendorRegisterPage from '@/app/vendor/register/page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe('Register Your Business page phone number', () => {
  it('asks for a phone number', () => {
    render(<VendorRegisterPage />);
    const phone = document.getElementById('phone') as HTMLInputElement;
    expect(phone).toBeTruthy();
    expect(screen.getByLabelText('Phone number')).toBe(phone);
  });

  it('switches the calling code when the country changes', () => {
    render(<VendorRegisterPage />);
    const phone = document.getElementById('phone') as HTMLInputElement;
    fireEvent.change(phone, { target: { value: '+234 8012345678' } });
    fireEvent.change(document.getElementById('country') as HTMLSelectElement, { target: { value: 'KE' } });
    expect(phone.value).toBe('+254 8012345678');
  });
});
