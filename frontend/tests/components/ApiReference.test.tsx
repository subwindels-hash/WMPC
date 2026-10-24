import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ApiReference, { API_OPERATIONS, requestExample } from '@/components/developer/ApiReference';
import { GET } from '@/app/developer/api/openapi.json/route';
import { expectNoAxeViolations } from '../a11y/harness';

const search = (value: string) => fireEvent.change(screen.getByRole('searchbox', { name: 'Search endpoints' }), { target: { value } });

describe('API documentation', () => {
  it('opens without API requests and links a safe download and real support', () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    render(<ApiReference />);
    expect(screen.getByRole('heading', { name: 'API Documentation' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Download OpenAPI 3.1' })).toHaveAttribute('href', '/developer/api/openapi.json');
    expect(screen.getByRole('link', { name: 'Integration support' })).toHaveAttribute('href', '/support');
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /execute|try it|send request/i })).not.toBeInTheDocument();
  });

  it('searches path/purpose and combines search with functional groups', () => {
    render(<ApiReference />);
    search('wallet');
    // 2 wallet operations + 2 gift-card operations whose purpose mentions the wallet.
    expect(screen.getByText('4 of 29 operations')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Products & vendors endpoints' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Functional group'), { target: { value: 'Orders' } });
    expect(screen.getByText('No endpoints matched.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('29 of 29 operations')).toBeInTheDocument();
    search('/api/v1/auth/login');
    expect(screen.getByText('1 of 29 operations')).toBeInTheDocument();
    expect(document.getElementById('auth_login')).toHaveAttribute('open');
  });

  it('shows actual schemas and switches/copies JavaScript examples', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    render(<ApiReference />);
    search('/api/v1/auth/login');
    const endpoint = within(document.getElementById('auth_login')!);
    fireEvent.click(endpoint.getByRole('button', { name: 'JavaScript' }));
    expect(endpoint.getByRole('button', { name: 'JavaScript' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(endpoint.getByRole('button', { name: 'Copy Sign in JavaScript example' }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('await fetch('));
    expect(await endpoint.findByText('Copied')).toBeInTheDocument();
    expect(endpoint.getByRole('heading', { name: 'JSON request body (required)' })).toBeInTheDocument();
  });

  it('keeps generated request examples non-operational and does not invent authentication', () => {
    for (const op of API_OPERATIONS) {
      const curl = requestExample(op, 'curl');
      const js = requestExample(op, 'JavaScript');
      expect(curl).toContain('https://api.example.invalid/api/v1/');
      expect(js).not.toMatch(/localhost|127\.0\.0\.1/);
      expect(curl.includes('Authorization: Bearer')).toBe(op.security.length > 0);
      expect(js.includes('Authorization')).toBe(op.security.length > 0);
    }
  });

  it('serves only the static reviewed public artifact', async () => {
    const response = GET();
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Content-Disposition')).toContain('attachment');
    const spec = await response.json();
    expect(spec.openapi).toBe('3.1.0');
    // 19 marketplace ops + 10 Gift Card Public API ops (gift card developer
    // integration — all tested against real PostgreSQL before publication).
    expect(Object.values(spec.paths).flatMap((entry) => Object.keys(entry as object))).toHaveLength(29);
    const paths = Object.keys(spec.paths);
    for (const required of ['/api/v1/gift-cards', '/api/v1/gift-cards/{id}', '/api/v1/gift-cards/{id}/balance', '/api/v1/gift-cards/redeem', '/api/v1/gift-cards/validate', '/api/v1/gift-cards/transactions', '/api/v1/gift-cards/{id}/cancel', '/api/v1/gift-cards/redemptions/{reference}/reverse', '/api/v1/gift-cards/sandbox/test-cards', '/api/v1/developers/me']) {
      expect(paths).toContain(required);
    }
    expect(JSON.stringify(spec)).not.toMatch(/key_hash|secret_hash|\/admin\/|src\/controllers|SESSION_TRACKER/);
  });

  it('has no WCAG A/AA axe violations', async () => {
    await expectNoAxeViolations(<ApiReference />);
  }, 20000);
});
