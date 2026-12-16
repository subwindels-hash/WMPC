import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import NgServicesPage from '@/app/dashboard/admin/ng-services/page';

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));
vi.mock('@/components/auth/ProtectedRoute', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/components/layout/DashboardLayout', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));

beforeEach(() => {
  api.get.mockReset();
  api.put.mockReset();
  api.post.mockReset();
  api.get.mockRejectedValue(new Error('network unavailable'));
});

describe('NG Services dashboard feed states', () => {
  it('shows recoverable failures rather than leaving provider cards in loading forever', async () => {
    render(<NgServicesPage />);

    expect(await screen.findByText(/Some data feeds could not be loaded/)).toBeInTheDocument();
    expect(screen.getAllByText('Status: unavailable')).toHaveLength(3);
    expect(screen.getByText('Reloadly configuration could not be loaded.')).toBeInTheDocument();
    expect(screen.getByText('HeroSMS configuration could not be loaded.')).toBeInTheDocument();
    expect(screen.getByText('GDS configuration could not be loaded.')).toBeInTheDocument();
    expect(screen.getByText('Airline partners could not be loaded.')).toBeInTheDocument();
    expect(screen.queryByText('loading…')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry all' }));
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(28));
  });

  it('keeps the rest of the dashboard usable when just one provider feed fails, then retries that feed', async () => {
    let airlineAttempts = 0;
    api.get.mockImplementation((path: string) => {
      if (path === '/ng/flights/airlines') {
        airlineAttempts += 1;
        return airlineAttempts === 1
          ? Promise.reject(new Error('airline feed unavailable'))
          : Promise.resolve({ data: { data: [{ id: 1, code: 'WMP', name: 'Windels Air', country_code: 'NG' }] } });
      }
      if (path === '/ng/admin/services' || path === '/ng/admin/provider-health') {
        return Promise.resolve({ data: { data: [] } });
      }
      if (path === '/ng/admin/providers/reloadly') {
        return Promise.resolve({ data: { data: { enabled: true, environment: 'sandbox', configured: false } } });
      }
      if (path === '/ng/admin/providers/gds') {
        return Promise.resolve({ data: { data: { enabled: true, environment: 'sandbox', configured: false, baseUrl: 'https://sandbox.example.test' } } });
      }
      return Promise.resolve({ data: { data: null } });
    });

    render(<NgServicesPage />);
    expect(await screen.findByText('Airline partners could not be loaded.')).toBeInTheDocument();
    expect(screen.queryByText(/Some data feeds could not be loaded/)).not.toBeInTheDocument();
    expect(screen.getByText('Status: sandbox · enabled · sandbox-capable (no live credentials)')).toBeInTheDocument();
    expect(screen.queryByText('loading…')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/WMP · Windels Air/)).toBeInTheDocument();
    expect(airlineAttempts).toBe(2);
  });

  it('reports a synchronously thrown provider failure without waiting for other pending feeds', async () => {
    let vtpassAttempts = 0;
    let catalogAttempts = 0;
    let resolveFirstCatalog!: (response: { data: { data: unknown[] } }) => void;
    const pendingFirstCatalog = new Promise<{ data: { data: unknown[] } }>((resolve) => {
      resolveFirstCatalog = resolve;
    });
    api.get.mockImplementation((path: string) => {
      if (path === '/ng/admin/services') {
        catalogAttempts += 1;
        return catalogAttempts === 1 ? pendingFirstCatalog : Promise.resolve({ data: { data: [] } });
      }
      if (path === '/ng/admin/providers/vtpass') {
        vtpassAttempts += 1;
        if (vtpassAttempts === 1) throw new Error('adapter failed before returning a promise');
        return Promise.resolve({ data: { data: {
          enabled: true,
          environment: 'sandbox',
          timeoutMs: 10000,
          baseUrl: 'https://sandbox.vtpass.example.test',
          configured: false,
          hasApiKey: false,
          hasPublicKey: false,
          hasSecretKey: false,
        } } });
      }
      if (path === '/ng/admin/providers/twilio') {
        return Promise.resolve({ data: { data: {
          enabled: true,
          timeoutMs: 10000,
          configured: false,
          hasAccountSid: false,
          hasAuthToken: false,
        } } });
      }
      if (path === '/ng/admin/providers/reloadly') {
        return Promise.resolve({ data: { data: { enabled: true, environment: 'sandbox', configured: false } } });
      }
      if (path === '/ng/admin/providers/gds') {
        return Promise.resolve({ data: { data: { enabled: true, environment: 'sandbox', configured: false, baseUrl: 'https://sandbox.example.test' } } });
      }
      return Promise.resolve({ data: { data: null } });
    });

    render(<NgServicesPage />);
    expect(await screen.findByText(/Some data feeds could not be loaded: VTPass/)).toBeInTheDocument();
    expect(screen.getByText('Twilio communications')).toBeInTheDocument();
    expect(screen.queryByText('loading…')).not.toBeInTheDocument();
    // The catalog call is intentionally still pending; the VTPass failure is
    // surfaced immediately instead of waiting for this unrelated request.
    resolveFirstCatalog({ data: { data: [] } });

    fireEvent.click(screen.getByRole('button', { name: 'Retry all' }));
    expect(await screen.findByText('VTPass provider')).toBeInTheDocument();
    await waitFor(() => expect(vtpassAttempts).toBe(2));
    expect(screen.queryByText(/Some data feeds could not be loaded/)).not.toBeInTheDocument();
  });
});
