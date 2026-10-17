import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import FoodRequestPanel, { phoneHref } from '@/components/food/FoodRequestPanel';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

let authenticated = true;
vi.mock('@/hooks/useIsAuthenticated', () => ({ useIsAuthenticated: () => authenticated }));

vi.mock('@/lib/api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

const contact = {
  id: 77,
  name: 'Abuja Grill House',
  logo: null,
  isVerified: true,
  phone: '+234 803 555 0100',
  chatEnabled: true,
  isFoodVendor: true,
};

function mount() {
  return render(<FoodRequestPanel vendorId={77} vendorName="Abuja Grill House" redirectPath="/stores/77" />);
}

beforeEach(() => {
  authenticated = true;
  vi.clearAllMocks();
  vi.mocked(api.get).mockResolvedValue({ data: { data: contact } } as never);
  vi.mocked(api.post).mockResolvedValue({ data: { data: { conversationId: 501, messageId: 9 } } } as never);
});

describe('food vendor custom request panel', () => {
  it('publishes the vendor phone number as a tappable call link', async () => {
    mount();
    const call = await screen.findByRole('link', { name: /Call to order/i });
    expect(call).toHaveAttribute('href', 'tel:+2348035550100');
    expect(call).toHaveTextContent('+234 803 555 0100');
  });

  it('sends whatever food the shopper asks for to the vendor chat', async () => {
    mount();
    await screen.findByRole('link', { name: /Call to order/i });

    await userEvent.type(
      screen.getByLabelText('What would you like to eat?'),
      'Jollof rice and grilled chicken for 6 people',
    );
    await userEvent.type(screen.getByLabelText('Servings'), '6');
    await userEvent.type(screen.getByLabelText('Budget (₦)'), '25000');
    await userEvent.selectOptions(screen.getByLabelText('Needed'), 'TOMORROW');
    await userEvent.type(screen.getByLabelText('Anything else the kitchen should know?'), 'Mild pepper');

    await userEvent.click(screen.getByRole('button', { name: /Send request in chat/i }));

    expect(api.post).toHaveBeenCalledWith('/food/vendors/77/requests', {
      food: 'Jollof rice and grilled chicken for 6 people',
      servings: 6,
      budget: 25000,
      neededBy: 'TOMORROW',
      notes: 'Mild pepper',
    });

    expect(await screen.findByText(/Request sent to Abuja Grill House/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open Messages' })).toHaveAttribute('href', '/messages');
  });

  it('asks guests to sign in before sending a request', async () => {
    authenticated = false;
    mount();

    const signIn = await screen.findByRole('link', { name: /Sign in to send your request/i });
    expect(signIn).toHaveAttribute('href', '/login?redirect=%2Fstores%2F77');
    expect(screen.queryByRole('button', { name: /Send request in chat/i })).toBeNull();
  });

  it('explains that the vendor has no published number', async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: { ...contact, phone: null } } } as never);
    mount();

    expect(await screen.findByText(/has not published a phone number yet/i)).toBeVisible();
    expect(screen.queryByRole('link', { name: /Call to order/i })).toBeNull();
  });

  it('surfaces backend errors without losing the form', async () => {
    vi.mocked(api.post).mockRejectedValue({
      response: { status: 400, data: { error: { message: 'This vendor does not take food requests' } } },
    } as never);
    mount();

    await screen.findByRole('link', { name: /Call to order/i });
    await userEvent.type(screen.getByLabelText('What would you like to eat?'), 'Party jollof');
    await userEvent.click(screen.getByRole('button', { name: /Send request in chat/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('This vendor does not take food requests');
    expect(screen.getByLabelText('What would you like to eat?')).toBeVisible();
  });
});

describe('phoneHref', () => {
  it('keeps international prefixes and strips formatting', () => {
    expect(phoneHref('+234 803-555-0100')).toBe('tel:+2348035550100');
    expect(phoneHref('0803 555 0100')).toBe('tel:08035550100');
  });
});
