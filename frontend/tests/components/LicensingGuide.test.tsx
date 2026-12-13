import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import Guide from '@/app/developer/licensing/v1/Guide';
import ref from '@/app/developer/licensing/v1/reference.json';
import { installationUse } from '../../../sdk/typescript/src/licensing';
import { expectNoAxeViolations } from '../a11y/harness';

it('filters only reviewed licensing operations and resets empty results', () => {
  render(<Guide />);
  const search = screen.getByRole('searchbox');
  expect(ref.operations).toHaveLength(10);
  expect(JSON.stringify(ref)).not.toMatch(/\/admin|\/vendor|\/draft|WIND-/);
  fireEvent.change(search, { target: { value: '/api/v1/licensing/updates/check' } });
  expect(screen.getByText('1 of 10 endpoints')).toBeVisible();
  expect(screen.getByText('Check for updates').closest('details')).toHaveAttribute('open');
  fireEvent.change(search, { target: { value: 'private draft' } });
  fireEvent.click(screen.getByText('Clear search'));
  expect(screen.getByText('10 of 10 endpoints')).toBeVisible();
});

it('distinguishes denial from outage without sending requests', () => {
  const fetch = vi.spyOn(globalThis, 'fetch');
  render(<Guide />);
  expect(screen.getByText('allow')).toBeVisible();
  fireEvent.click(screen.getByText('Expired'));
  expect(screen.getByText('deny')).toBeVisible();
  fireEvent.click(screen.getByText('Outage'));
  expect(screen.getByText('unavailable')).toBeVisible();
  expect(fetch).not.toHaveBeenCalled();
  fetch.mockRestore();
});

it('does not grant use from an owner decision, another license or an invalid response', () => {
  const data = {
    productId: ref.productId,
    licenseId: ref.licenseId,
    status: 'ACTIVE',
    use: { allowed: true },
    activation: { bindingValid: true },
  };
  for (const patch of [
    { activation: { bindingValid: null } },
    { licenseId: 'other' },
    { productId: 17 },
    { status: 'UNKNOWN' },
    { use: { allowed: 'true' } },
  ]) {
    expect(installationUse(200, { success: true, data: { ...data, ...patch } }, ref)).toBe('unavailable');
  }
  expect(installationUse(503, { success: true, data }, ref)).toBe('unavailable');
  expect(installationUse(200, null, ref)).toBe('unavailable');
  expect(
    installationUse(200, { success: true, data: { ...data, activation: { bindingValid: false } } }, ref),
  ).toBe('deny');
});

it('shows a matching source example and runtime for every installation SDK', () => {
  render(<Guide />);
  expect(screen.getByText(/crypto.subtle.sign/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'PHP / WordPress' }));
  expect(screen.getByText(/InstallationClient::wordpress/)).toBeVisible();
  expect(screen.queryByText(/crypto.subtle.sign/)).not.toBeInTheDocument();
  for (const name of ['Python', 'Java', '.NET'] as const) {
    const button = screen.getByRole('button', { name });
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(ref.examples[name].path)).toBeVisible();
    expect(screen.getByText(ref.examples[name].runtime)).toBeVisible();
    expect(screen.getByText(/InstallationClient/, { selector: 'code' })).toBeVisible();
  }
});

it('has accessible navigation, controls and examples', async () => {
  await expectNoAxeViolations(<Guide />);
});
