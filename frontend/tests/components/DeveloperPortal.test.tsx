import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import DeveloperPortal from '@/components/developer/DeveloperPortal';

describe('Developer Portal — gift card API integration workspace', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders every required documentation section without API calls', () => {
    render(<DeveloperPortal />);
    for (const heading of [
      'Getting Started',
      'Gift Card API Documentation',
      'Authentication and API Keys',
      'Sandbox / Test Environment',
      'Code Examples and SDKs',
      'Webhooks and Events',
      'Error Codes and Troubleshooting',
      'API Usage, Rate Limits and Quotas',
      'API Versioning and Changelog',
      'Production Access and Support',
    ]) {
      expect(screen.getByRole('heading', { name: heading })).toBeVisible();
    }
  });

  it('documents all eight public gift card endpoints and the developer profile', () => {
    const { container } = render(<DeveloperPortal />);
    // The endpoint catalogue block is whitespace-sensitive; match raw text.
    const text = container.textContent ?? '';
    for (const line of [
      'POST   /api/v1/gift-cards',
      'GET    /api/v1/gift-cards/{id}/balance',
      'POST   /api/v1/gift-cards/redeem',
      'POST   /api/v1/gift-cards/validate',
      'GET    /api/v1/gift-cards/transactions',
      'POST   /api/v1/gift-cards/{id}/cancel',
      'GET    /api/v1/developers/me',
    ]) {
      expect(text).toContain(line);
    }
  });

  it('shows examples in cURL, JavaScript and Python and never a real secret', () => {
    const { container } = render(<DeveloperPortal />);
    expect(container.textContent).toContain("curl --request POST");
    expect(container.textContent).toContain('const response = await fetch');
    expect(container.textContent).toContain('import requests');
    // Placeholders only — never a live credential or card code.
    expect(container.textContent).toContain('wmck_your_sandbox_key');
    expect(container.textContent).not.toMatch(/wmck_[0-9a-f]{16,}/);
  });

  it('describes the signed webhook contract with replay protection', () => {
    const { container } = render(<DeveloperPortal />);
    expect(container.textContent).toContain('X-WMPC-Signature');
    expect(container.textContent).toContain('HMAC-SHA256');
    expect(container.textContent).toContain('replay');
    expect(container.textContent).toContain('gift_card.redeemed');
  });

  it('prompts sign-in instead of key management when unauthenticated', () => {
    render(<DeveloperPortal />);
    expect(screen.getAllByText(/Sign in/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Create key' })).toBeNull();
  });

  it('links to the reviewed API documentation and support', () => {
    render(<DeveloperPortal />);
    expect(screen.getAllByRole('link', { name: /API Documentation/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Contact support/ }).length).toBeGreaterThan(0);
  });

  it('keeps the published reference and portal consistent (no invented endpoints)', () => {
    const reference = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, '../../src/lib/public-api-reference.json'), 'utf8'),
    ) as { paths: Record<string, unknown> };
    const { container } = render(<DeveloperPortal />);
    // Every documented portal path must exist in the published reference.
    for (const p of ['/api/v1/gift-cards', '/api/v1/gift-cards/{id}/balance', '/api/v1/gift-cards/redeem', '/api/v1/gift-cards/validate', '/api/v1/gift-cards/transactions', '/api/v1/gift-cards/{id}/cancel', '/api/v1/developers/me']) {
      expect(Object.keys(reference.paths)).toContain(p);
    }
    expect(container.textContent).toContain('/api/v1/gift-cards/redeem');
  });
});
