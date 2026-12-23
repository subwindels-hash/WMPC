import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GovernmentPaymentHistoryClient from '@/components/government/GovernmentPaymentHistory.client';
import GovernmentPaymentReceiptClient from '@/components/government/GovernmentPaymentReceipt.client';
import {
  fetchGovPaymentHistory,
  fetchGovReceipt,
  formatGovPaymentAmount,
  govPaymentStatusLabel,
  isReceiptUnavailableError,
  isUnauthenticatedError,
  resendGovReceipt,
  type GovHistoryItem,
  type GovReceipt,
} from '@/lib/governmentServices';

vi.mock('@/lib/governmentServices', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/governmentServices')>();
  return {
    ...actual,
    fetchGovPaymentHistory: vi.fn(),
    fetchGovReceipt: vi.fn(),
    resendGovReceipt: vi.fn(),
  };
});

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: '42' }),
}));

const mockHistory = vi.mocked(fetchGovPaymentHistory);
const mockReceipt = vi.mocked(fetchGovReceipt);
const mockResend = vi.mocked(resendGovReceipt);

function makeItem(overrides: Partial<GovHistoryItem> = {}): GovHistoryItem {
  return {
    id: 42,
    serviceId: 9,
    agencyId: 1,
    provider: 'REMITA',
    environment: 'SANDBOX',
    status: 'PAID',
    amount: '2500.00',
    currency: 'NGN',
    reference: 'TEST-RRR-govrcpt-1',
    referenceExpiresAt: null,
    payer: { name: 'Ada Payer', email: 'ada@example.com', phone: null },
    failureReason: null,
    paidAt: '2026-12-23T10:00:00.000Z',
    verifiedAt: '2026-12-23T10:00:00.000Z',
    createdAt: '2026-12-23T09:55:00.000Z',
    receipt: {
      receiptNumber: 'WMPC-GOV-0123ABCDEF45',
      issuedAt: '2026-12-23T10:00:00.000Z',
      agencyReceiptReference: null,
    },
    ...overrides,
  };
}

function makeReceipt(overrides: Partial<GovReceipt> = {}): GovReceipt {
  return {
    receiptNumber: 'WMPC-GOV-0123ABCDEF45',
    issuer: 'WMPC',
    kind: 'WMPC_CONFIRMATION',
    statement: "This is WMPC's confirmation that your payment was verified as received.",
    agencyStatement: 'This is not an official agency receipt.',
    agencyReceipt: { reference: null, available: false },
    reference: 'TEST-RRR-govrcpt-1',
    transactionId: 42,
    provider: 'REMITA',
    environment: 'SANDBOX',
    amount: '2500.00',
    currency: 'NGN',
    agencyName: 'Test Receipt Agency',
    serviceName: 'Test fixed levy',
    payer: { name: 'Ada Payer', email: 'ada@example.com' },
    paidAt: '2026-12-23T10:00:00.000Z',
    issuedAt: '2026-12-23T10:00:00.000Z',
    delivery: {
      channel: 'EMAIL',
      status: 'SENT',
      attempts: 1,
      recipientEmail: 'ada@example.com',
      lastErrorCode: null,
      lastAttemptAt: '2026-12-23T10:00:00.000Z',
      sentAt: '2026-12-23T10:00:00.000Z',
    },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('government payment history page', () => {
  it('renders paid rows with their WMPC receipt link and pending rows without one', async () => {
    mockHistory.mockResolvedValue({
      items: [
        makeItem(),
        makeItem({
          id: 43,
          status: 'PENDING',
          reference: 'TEST-RRR-govrcpt-2',
          paidAt: null,
          receipt: null,
        }),
      ],
      total: 2,
      page: 1,
      limit: 20,
      totalPages: 1,
    });

    render(<GovernmentPaymentHistoryClient />);

    const receiptLink = await screen.findByRole('link', { name: /WMPC receipt WMPC-GOV-0123ABCDEF45/ });
    expect(receiptLink).toHaveAttribute('href', '/services/government/payments/42/receipt');
    // 'Paid' also matches the filter <option>; the status pill is one of the matches.
    expect(screen.getAllByText('Paid').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Awaiting payment').length).toBeGreaterThan(0);
    expect(screen.getByText('TEST-RRR-govrcpt-1')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /receipt/i })?.getAttribute('href')).toBe(
      '/services/government/payments/42/receipt',
    );
  });

  it('shows the sign-in prompt when the API answers 401', async () => {
    mockHistory.mockRejectedValue({ response: { status: 401 } });
    render(<GovernmentPaymentHistoryClient />);
    expect(await screen.findByText('Sign in to see your payments')).toBeTruthy();
  });

  it('shows the empty state when there are no payments', async () => {
    mockHistory.mockResolvedValue({ items: [], total: 0, page: 1, limit: 20, totalPages: 1 });
    render(<GovernmentPaymentHistoryClient />);
    expect(await screen.findByText('You have no government payments yet.')).toBeTruthy();
  });
});

describe('government payment receipt page', () => {
  it('renders the WMPC confirmation with the agency distinction and resent delivery state', async () => {
    mockReceipt.mockResolvedValue(makeReceipt());
    mockResend.mockResolvedValue(
      makeReceipt({
        delivery: {
          channel: 'EMAIL',
          status: 'SENT',
          attempts: 2,
          recipientEmail: 'ada@example.com',
          lastErrorCode: null,
          lastAttemptAt: '2026-12-23T11:00:00.000Z',
          sentAt: '2026-12-23T11:00:00.000Z',
        },
      }),
    );

    render(<GovernmentPaymentReceiptClient />);

    expect(await screen.findByRole('heading', { name: 'Receipt WMPC-GOV-0123ABCDEF45' })).toBeTruthy();
    expect(screen.getByText(/not an official agency receipt/i)).toBeTruthy();
    expect(screen.getByText(/None supplied by the provider/)).toBeTruthy();
    expect(screen.getByText('TEST-RRR-govrcpt-1')).toBeTruthy();
    expect(screen.getByText(/Receipt emailed to ada@example\.com/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Resend receipt email' }));
    expect(await screen.findByText(/Receipt emailed to ada@example\.com/)).toBeTruthy();
    expect(mockResend).toHaveBeenCalledWith(42);
  });

  it('shows the not-available state when the payment is not PAID (409)', async () => {
    mockReceipt.mockRejectedValue({
      response: { status: 409, data: { error: { code: 'GOVERNMENT_RECEIPT_NOT_AVAILABLE' } } },
    });
    render(<GovernmentPaymentReceiptClient />);
    expect(await screen.findByText('Receipt not available yet')).toBeTruthy();
  });
});

describe('governmentServices slice-4 pure helpers', () => {
  it('labels statuses and formats amounts', () => {
    expect(govPaymentStatusLabel('PAID')).toBe('Paid');
    expect(govPaymentStatusLabel('PENDING')).toBe('Awaiting payment');
    expect(formatGovPaymentAmount('2500.00', 'NGN')).toContain('2,500');
    expect(formatGovPaymentAmount('not-a-number', 'NGN')).toBe('NGN not-a-number');
  });

  it('classifies axios-style errors', () => {
    expect(isUnauthenticatedError({ response: { status: 401 } })).toBe(true);
    expect(isUnauthenticatedError({ response: { status: 500 } })).toBe(false);
    expect(isUnauthenticatedError(new Error('boom'))).toBe(false);
    expect(
      isReceiptUnavailableError({
        response: { status: 409, data: { error: { code: 'GOVERNMENT_RECEIPT_NOT_AVAILABLE' } } },
      }),
    ).toBe(true);
    expect(isReceiptUnavailableError({ response: { status: 409, data: { error: { code: 'OTHER' } } } })).toBe(false);
  });
});
