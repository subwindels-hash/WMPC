import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import userEvent from '@testing-library/user-event';
import { LocationControl } from '@/components/marketplace-home/MarketplaceHeader';
import { loadCustomerLocation, saveCustomerLocation } from '@/lib/cartStorage';

describe('global delivery location', () => {
  it('never assumes a Nigerian city for a guest who has not chosen a location', () => {
    render(<LocationControl />);
    expect(screen.getByRole('button', { name: 'Delivery location: Choose location' })).toBeVisible();
    expect(loadCustomerLocation()).toBeNull();
  });

  it('restores a saved location only after server/client hydration', () => {
    saveCustomerLocation({ city: 'London', country: 'United Kingdom', source: 'manual' });
    const html = renderToString(<LocationControl />);
    expect(html).toContain('Choose location');
    expect(html).not.toContain('London');
    render(<LocationControl />);
    expect(screen.getByRole('button', { name: 'Delivery location: London, United Kingdom' })).toBeVisible();
  });

  it('saves the customer selection instead of silently defaulting its country', async () => {
    render(<LocationControl />);
    await userEvent.click(screen.getByRole('button', { name: /Delivery location:/ }));
    await userEvent.type(screen.getByLabelText('Delivery city and country'), 'Paris, France');
    await userEvent.click(screen.getByRole('button', { name: 'Use location' }));
    expect(loadCustomerLocation()).toMatchObject({ city: 'Paris', country: 'France', source: 'manual' });
    expect(screen.getByRole('button', { name: 'Delivery location: Paris, France' })).toBeVisible();
  });
});
