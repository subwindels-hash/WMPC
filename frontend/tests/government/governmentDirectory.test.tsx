import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GovernmentDirectoryClient from '@/components/government/GovernmentDirectory.client';
import GovernmentServiceDetailClient from '@/components/government/GovernmentServiceDetail.client';
import {
  fetchGovCategories,
  fetchGovService,
  fetchGovServices,
  type GovServiceDetail,
  type GovServiceListItem,
} from '@/lib/governmentServices';

vi.mock('@/lib/governmentServices', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/governmentServices')>();
  return {
    ...actual,
    fetchGovCategories: vi.fn(),
    fetchGovServices: vi.fn(),
    fetchGovService: vi.fn(),
  };
});

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: '9' }),
}));

const categories = {
  levels: [
    { level: 'FEDERAL' as const, agencies: 1, services: 1, availableServices: 0 },
    { level: 'STATE' as const, agencies: 1, services: 1, availableServices: 0 },
    { level: 'FCT' as const, agencies: 0, services: 0, availableServices: 0 },
    { level: 'LOCAL' as const, agencies: 0, services: 0, availableServices: 0 },
  ],
  states: [{ code: 'LAGOS', agencies: 1 }],
  provider: { configured: false, active: false, environment: 'SANDBOX', status: 'NOT_CONFIGURED' },
};

const fixtureItem: GovServiceListItem = {
  id: 9,
  name: 'Tax clearance certificate processing (development fixture)',
  description: 'Development fixture illustrating a federal tax service.',
  amount: null,
  amountLabel: null,
  currency: 'NGN',
  status: 'UNAVAILABLE',
  availability: 'UNAVAILABLE',
  source: 'DEV_FIXTURE',
  isDevFixture: true,
  agency: { id: 1, name: 'Federal Inland Revenue Service', level: 'FEDERAL', stateCode: null, lgaCode: null, status: 'UNAVAILABLE' },
};

const mockCategories = vi.mocked(fetchGovCategories);
const mockServices = vi.mocked(fetchGovServices);
const mockService = vi.mocked(fetchGovService);

beforeEach(() => {
  vi.clearAllMocks();
  mockCategories.mockResolvedValue(categories);
  mockServices.mockResolvedValue({ items: [], total: 0, page: 1, limit: 24, providerActive: false });
});

describe('government services directory', () => {
  it('shows the honest empty state when nothing is payable', async () => {
    render(<GovernmentDirectoryClient />);
    expect(await screen.findByText('No payable government services yet')).toBeInTheDocument();
    expect(screen.getByText(/not connected yet/i)).toBeInTheDocument();
  });

  it('badges development fixtures and never presents them as payable', async () => {
    mockServices.mockResolvedValue({ items: [fixtureItem], total: 1, page: 1, limit: 24, providerActive: false });
    render(<GovernmentDirectoryClient />);
    expect(await screen.findByText(fixtureItem.name)).toBeInTheDocument();
    expect(screen.getByText('Not available yet')).toBeInTheDocument();
    expect(screen.getByText('Development preview')).toBeInTheDocument();
    expect(screen.getByText(/confirmed by the agency before payment/i)).toBeInTheDocument();
  });
});

describe('government service detail', () => {
  it('explains unavailability and lists the provider-defined fields', async () => {
    const detail: GovServiceDetail = {
      ...fixtureItem,
      instructions: null,
      processingInfo: null,
      providerStatus: null,
      lastSyncedAt: null,
      fields: [
        { id: 1, key: 'taxpayer_name', label: 'Taxpayer name', type: 'TEXT', required: true, helpText: null, options: null, sortOrder: 1 },
        { id: 2, key: 'tax_id', label: 'Tax identification number', type: 'TEXT', required: true, helpText: 'As shown on your tax documents.', options: null, sortOrder: 2 },
      ],
    };
    mockService.mockResolvedValue(detail);
    render(<GovernmentServiceDetailClient />);
    expect(await screen.findByText(detail.name)).toBeInTheDocument();
    expect(screen.getByText(/Development preview\./)).toBeInTheDocument();
    expect(screen.getByText(/not currently available for payment/i)).toBeInTheDocument();
    expect(screen.getByText(/Taxpayer name/)).toBeInTheDocument();
    expect(screen.getByText(/As shown on your tax documents\./)).toBeInTheDocument();
    expect(screen.getByText(/exact amount is assessed/i)).toBeInTheDocument();
  });
});
