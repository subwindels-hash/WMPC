import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import TripGicManagement from '@/components/super-admin/TripGicManagement';
import * as tripgic from '@/lib/tripgic';

vi.mock('@/lib/tripgic', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/tripgic')>();
  return { ...actual, getTripGicOverview: vi.fn(), getTripGicLogs: vi.fn(), getTripGicMonitoring: vi.fn(), setTripGicService: vi.fn(), saveTripGicCredentials: vi.fn(), selectTripGicEnvironment: vi.fn(), testTripGicConnection: vi.fn(), retryTripGicConnection: vi.fn() };
});

const services = [
  ['FLIGHTS', 'Flight Aggregation API', true], ['HOTELS', 'Hotel Booking API', false], ['TRANSFERS', 'Transfer API', false],
  ['CARS', 'Car Rental API', false], ['ACTIVITIES', 'Activities & Tours API', false], ['TOUR_PACKAGES', 'Tour Package API', false],
  ['TRAINS', 'Train API', false], ['VISAS', 'Visa API', false], ['LOUNGES', 'Business Lounge API', false],
  ['MEET_GREET', 'Meet & Greet API', false], ['ESIMS', 'Travel eSIM API', false], ['FAST_TRACK', 'Fast Track API', false],
] as const;

function overview() {
  return {
    activeEnvironment: 'sandbox' as const,
    environments: [
      { environment: 'sandbox' as const, configured: false, readable: false, baseUrl: null, fields: ['baseUrl', 'partnerId', 'apikey', 'secretecode'].map((name) => ({ name, configured: false, secret: name === 'apikey' || name === 'secretecode' })), rotatedAt: null },
      { environment: 'live' as const, configured: false, readable: false, baseUrl: null, fields: [], rotatedAt: null },
    ],
    services: services.map(([key, label, enabled]) => ({ key, label, primary: key === 'FLIGHTS', enabled, available: false, state: enabled ? 'NOT_CONFIGURED' : 'DISABLED', reason: 'Credentials missing', blockers: ['Supplier specification required'], documentedPaths: [], connectionTestSupported: key === 'FLIGHTS' })),
    connection: { status: null, checkedAt: null, latencyMs: null }, bookingCertified: false, policy: 'Super Admin only',
  };
}

beforeEach(() => {
  vi.mocked(tripgic.getTripGicOverview).mockResolvedValue(overview());
  vi.mocked(tripgic.getTripGicLogs).mockResolvedValue([]);
  vi.mocked(tripgic.getTripGicMonitoring).mockResolvedValue({ bookingCount: 0, failedRequests: 0, bookings: [], payments: [], transactions: [], refunds: [] });
});

describe('TripGic Super Admin management', () => {
  it('renders all 12 independent switches with optional services disabled and no certified bookings', async () => {
    render(<TripGicManagement />);
    await waitFor(() => expect(screen.getAllByRole('switch')).toHaveLength(12));
    const switches = screen.getAllByRole('switch') as HTMLInputElement[];
    expect(switches[0].checked).toBe(true);
    for (const toggle of switches.slice(1)) expect(toggle.checked).toBe(false);
    expect(screen.getByText(/Booking certification is pending/)).toBeInTheDocument();
    expect(screen.getByText(/no service is certified to accept bookings yet/)).toBeInTheDocument();
  });

  it('keeps credentials write-only and production selection behind explicit acknowledgement', async () => {
    render(<TripGicManagement />);
    await waitFor(() => expect(screen.getAllByRole('switch')).toHaveLength(12));
    const apiKey = screen.getByLabelText('API key') as HTMLInputElement;
    const secret = screen.getByLabelText('Secret code') as HTMLInputElement;
    expect(apiKey.type).toBe('password');
    expect(secret.type).toBe('password');
    expect(apiKey.value).toBe('');
    expect(screen.getByRole('button', { name: 'Use production' })).toBeDisabled();
  });
});
