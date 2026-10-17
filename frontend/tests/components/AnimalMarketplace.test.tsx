import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AnimalMarketplace from '@/app/animal-livestock/page';
import api from '@/lib/api';

function mount(roleName?: string) {
  vi.spyOn(api, 'get').mockResolvedValue({ data: { data: [] } });
  const store = configureStore({ reducer: { auth: () => ({ isAuthenticated: Boolean(roleName), user: roleName ? { id: 41, roleName } : null }) } });
  return render(<Provider store={store}><AnimalMarketplace /></Provider>);
}

describe('public animal marketplace controls', () => {
  it('keeps guest copy public, provides named filters and links prospective sellers to onboarding', async () => {
    const { container } = mount();
    expect(await screen.findByText('No permitted animal listings found.')).toBeVisible();
    expect(container.textContent).not.toMatch(/wallet|ledger|Super Admin/);
    expect(screen.getByRole('link', { name: 'Sell on WMPC' })).toHaveAttribute('href', '/sell');
    expect(screen.getByRole('textbox', { name: 'Search animal listings' })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Animal category' })).toBeVisible();
  });

  it('does not offer administrator controls to a verified customer', async () => {
    mount('CUSTOMER');
    await screen.findByText('No permitted animal listings found.');
    expect(screen.queryByRole('link', { name: 'Super Admin controls' })).not.toBeInTheDocument();
  });

  it('retains privileged tools for a verified super administrator', async () => {
    mount('SUPER_ADMIN');
    await screen.findByText('No permitted animal listings found.');
    expect(screen.getByRole('link', { name: 'Super Admin controls' })).toHaveAttribute('href', '/dashboard/admin/animal-livestock');
    expect(screen.getByRole('link', { name: 'Create animal listing' })).toHaveAttribute('href', '/vendor/products/new');
  });
});
