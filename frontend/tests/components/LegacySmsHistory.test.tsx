import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams('type=BULK_SMS') }));
vi.mock('@/components/layout/ServiceAccessGate', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/components/services/ProfessionalServicesDirectory', () => ({ default: () => null }));
import ServicesPageClient from '@/components/services/ServicesPage.client';

describe('retired Bulk SMS order history', () => {
  it('routes new SMS requests to the workspace and leaves other services actionable', async () => {
    const common = { destination: '***5678', amount: '100', currency: 'NGN', status: 'PROCESSING',
      payment_status: 'REQUIRES_ACTION', external_ref: 'provider-ref', created_at: '2026-10-28T12:00:00Z' };
    api.get.mockImplementation((path: string) => Promise.resolve({ data: { data: path === '/ng/services'
      ? [{ id: 1, service_type: 'BULK_SMS', provider: 'SANDBOX', label: 'Bulk SMS', category: 'communications', price_markup: '0', config: {} }]
      : path === '/ng/orders' ? [
        { ...common, id: 1, service_type: 'BULK_SMS', payment_authorization_url: 'https://old.example.test', legacy_notice: 'Legacy sandbox success is not evidence of SMS delivery.' },
        { ...common, id: 2, service_type: 'AIRTIME', payment_authorization_url: 'https://other.example.test' },
      ] : [] } }));
    render(<ServicesPageClient />);
    expect(await screen.findByText('Legacy sandbox success is not evidence of SMS delivery.')).toBeInTheDocument();
    expect(screen.getByText('Contact support to reconcile this retired order.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open SMS workspace' })).toHaveAttribute('href', '/dashboard/sms');
    expect(screen.getAllByRole('link', { name: 'Pay now' })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Pay now' })).toHaveAttribute('href', 'https://other.example.test');
    expect(screen.getAllByRole('button', { name: 'Check payment' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Refresh' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /confirm and pay/i })).not.toBeInTheDocument();
  });
});
