import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import VendorRegisterPage from '@/app/vendor/register/page';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  post: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/lib/api', () => ({ default: { post: mocks.post } }));

function fillRequiredFields() {
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Ada' } });
  fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Obi' } });
  fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '+234 8012345678' } });
  fireEvent.change(screen.getByLabelText('Business name'), { target: { value: 'Ada Services Ltd' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@vendor.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123!' } });
}

describe('Register Your Business page branding', () => {
  it('shows the approved WINDELS lockup instead of the placeholder "W" tile', () => {
    render(<VendorRegisterPage />);
    const logo = screen.getByAltText('WINDELS Marketplace Community');
    expect(logo.getAttribute('src')).toContain('windels-logo');
    // The logo is a real home link, like every other sign-in surface.
    expect(logo.closest('a')?.getAttribute('href')).toBe('/');
    // No hand-built brand tile is left behind.
    expect(screen.queryByText('W')).toBeNull();
  });
});

describe('Register Your Business page phone number', () => {
  it('detects the country and allows changing it', () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-GB']);
    render(<VendorRegisterPage />);
    const country = screen.getByLabelText('Country') as HTMLSelectElement;
    expect(country.value).toBe('GB');
    expect(screen.getByLabelText('Phone number')).toHaveAttribute('placeholder', '+44 ...');
    fireEvent.change(country, { target: { value: 'KE' } });
    expect(country.value).toBe('KE');
  });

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

describe('Register Your Business page selling question', () => {
  beforeEach(() => {
    mocks.push.mockReset();
    mocks.post.mockReset();
    mocks.post.mockResolvedValue({ data: { success: true, data: {} } });
  });

  it('asks product vendors "What are you selling?" as free text', () => {
    render(<VendorRegisterPage />);
    expect(screen.getByLabelText('What are you selling?')).toBeTruthy();
  });

  it('offers the platform service catalogue when vendor type is Service', () => {
    render(<VendorRegisterPage />);
    fireEvent.change(document.getElementById('vendor-type') as HTMLSelectElement, { target: { value: 'SERVICE' } });
    expect(screen.getByText('What services do you render?')).toBeTruthy();
    // Chips mirror the backend SERVICE_CATEGORIES catalogue.
    for (const name of ['Repairs & maintenance', 'Home & property', 'Tech & digital', 'Business & legal', 'Beauty & wellness', 'Events & catering', 'Education & tutoring', 'Health & care', 'Logistics & delivery', 'Construction & trades', 'Other services']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });

  it('composes the answer from picked services plus details and registers the vendor', async () => {
    render(<VendorRegisterPage />);
    fireEvent.change(document.getElementById('vendor-type') as HTMLSelectElement, { target: { value: 'SERVICE' } });
    fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Repairs & maintenance' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tech & digital' }));
    fireEvent.change(screen.getByLabelText('Tell us more about your services (optional)'), { target: { value: 'AC and laptop repair' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Register Your Business' }).closest('form')!);

    await vi.waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
    const [url, body] = mocks.post.mock.calls[0];
    expect(url).toBe('/auth/register');
    expect(body.roleName).toBe('VENDOR');
    expect(body.countryCode).toBe((screen.getByLabelText('Country') as HTMLSelectElement).value);
    expect(body.vendorType).toBe('SERVICE');
    expect(body.whatAreYouSelling).toBe('Repairs & maintenance, Tech & digital — AC and laptop repair');
    await vi.waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/vendor/login?registered=1'));
  });

  it('refuses to submit a service vendor with no answer', async () => {
    render(<VendorRegisterPage />);
    fireEvent.change(document.getElementById('vendor-type') as HTMLSelectElement, { target: { value: 'SERVICE' } });
    fillRequiredFields();
    fireEvent.submit(screen.getByRole('button', { name: 'Register Your Business' }).closest('form')!);

    expect(await screen.findByText('Tell us which services you render')).toBeTruthy();
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('picked chips toggle off again', () => {
    render(<VendorRegisterPage />);
    fireEvent.change(document.getElementById('vendor-type') as HTMLSelectElement, { target: { value: 'SERVICE' } });
    const chip = screen.getByRole('button', { name: 'Logistics & delivery' });
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('false');
  });
});

describe('Register Your Business page spacing under the announcement bar', () => {
  it('supplies responsive breathing room and never lets a tall form slide under the sticky bar', () => {
    const { container } = render(<VendorRegisterPage />);
    const shell = container.firstElementChild as HTMLElement;

    // The 2.25rem announcement bar stays pinned above this page with no site
    // menu between them, so the page owns the gap: 40px phone, 56px tablet,
    // 64px desktop — enough to clear the bar, not enough to waste a screen.
    for (const className of ['min-h-screen', 'flex-col', 'pt-10', 'sm:pt-14', 'lg:pt-16', 'pb-8', 'sm:pb-12', 'lg:pb-16']) {
      expect(shell).toHaveClass(className);
    }

    // `items-center` centres a card taller than the viewport by overflowing it
    // upwards, which pushed the logo under the bar. Auto margins collapse to
    // zero in that case, so the card starts below the padding instead.
    expect(shell.className).not.toContain('items-center');
    const card = shell.firstElementChild as HTMLElement;
    expect(card).toHaveClass('m-auto', 'max-w-md');
  });

  it('keeps the logo, heading, subtitle and form at the existing sizes and order', () => {
    const { container } = render(<VendorRegisterPage />);
    expect(screen.getByAltText('WINDELS Marketplace Community')).toHaveClass('h-10');
    const heading = screen.getByRole('heading', { level: 1, name: 'Register Your Business' });
    expect(heading).toHaveClass('mt-5', 'text-2xl');
    expect(screen.getByText('Start selling on WINDELS Marketplace.')).toHaveClass('mt-3');
    expect(screen.getByRole('button', { name: 'Register Your Business' }).closest('form')?.parentElement).toHaveClass('bg-white', 'p-6', 'rounded-xl');
    expect(container.firstElementChild?.firstElementChild).toHaveClass('max-w-md');
    expect(screen.getByLabelText('Business name')).toBeTruthy();
  });
});
