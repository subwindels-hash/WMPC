import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import SmmServiceManagementPage from '@/app/dashboard/admin/smm/page';

// ---------------------------------------------------------------------------
// Social media services — admin deletion controls.
//
// The contract under test is the *confirmation* behaviour: the dialog shows
// what the server says depends on the rows, a permanent delete is offered only
// when the server allows it, and neither action can fire without the echoed
// phrase plus the acknowledgement. Also that a refusal from the API is shown to
// the admin verbatim, and the dialog stays open with the catalog untouched.
// ---------------------------------------------------------------------------

vi.mock('@/components/auth/ProtectedRoute', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const PROVIDER = {
  id: 7, code: 'PEAK_SMM', name: 'Peak SMM', apiUrl: 'https://peak.example/api/v2',
  isActive: true, isSandbox: false, balance: 12, balanceCurrency: 'USD', defaultMarkupPct: 20,
  timeoutMs: 20000, serviceCount: 4, lastSyncedAt: null, lastError: null, hasApiKey: true, description: null,
};
const SERVICES = [1, 2, 3, 4].map((id) => ({
  id, providerId: 7, name: `Service ${id}`, category: 'Instagram', platform: 'INSTAGRAM', kind: 'DEFAULT',
  rate: 1000, currency: 'NGN', minQuantity: 10, maxQuantity: 100000,
  dripfeed: false, refill: false, cancelable: false, isEnabled: true,
}));

const ARCHIVE_OK = {
  mode: 'archive', allowed: true, code: 'SMM_DELETION_APPROVED',
  message: 'Provider deactivated: 4 service(s) hidden from the customer catalog and 1 subscription(s) paused.',
  servicesToDelete: 0, servicesToDisable: 4, subscriptionsToPause: 1, ordersPreserved: 3,
};
const HARD_BLOCKED_BY_FLIGHT = {
  mode: 'hard', allowed: false, code: 'SMM_PROVIDER_HAS_ACTIVE_ORDERS',
  message: 'This provider still has 1 order in flight. Wallet charges, refunds and provider order ids hang off those rows, so nothing can be deleted yet.',
  servicesToDelete: 0, servicesToDisable: 0, subscriptionsToPause: 0, ordersPreserved: 3,
};
const HARD_ALLOWED = {
  mode: 'hard', allowed: true, code: 'SMM_DELETION_APPROVED',
  message: 'Provider permanently removed with 4 services, 2 favourite(s) and 1 custom rate(s).',
  servicesToDelete: 4, servicesToDisable: 0, subscriptionsToPause: 0, ordersPreserved: 0,
};

/** One place that assembles a preview payload, so an override can't half-apply. */
function impact(options: {
  scope?: Record<string, unknown>; numbers?: Record<string, unknown>; summary?: string;
  confirmation?: string; archive?: Record<string, unknown>; hard?: Record<string, unknown>;
} = {}) {
  const { scope, numbers = {}, summary, confirmation, archive, hard } = options;
  return {
    scope: { kind: 'provider', providerId: 7, providerCode: 'PEAK_SMM', providerName: 'Peak SMM', ...scope },
    impact: {
      services: 4, enabledServices: 4, ordersTotal: 3, ordersActive: 1, activeSubscriptions: 1,
      customersAffected: 2, favorites: 2, userPrices: 1, billedVolume: 1234.5, servicesPinned: 2,
      providers: 1, providerIds: [7], blockedByOtherTenant: 0, ...numbers,
    },
    summary: summary ?? '4 services, 3 orders, 1 still in flight, 1 active subscription, 1 custom rate, 2 favourites',
    requiredConfirmation: confirmation ?? 'PEAK_SMM',
    decisions: { archive: { ...ARCHIVE_OK, ...archive }, hard: { ...HARD_BLOCKED_BY_FLIGHT, ...hard } },
    destructive: false,
  };
}

function mockGet(impactPayload = impact()) {
  vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
    if (url === '/smm/admin/providers') return { data: { data: [PROVIDER] } } as never;
    if (url === '/smm/admin/services') return { data: { data: SERVICES } } as never;
    if (url === '/smm/admin/orders') return { data: { data: [] } } as never;
    if (url === '/smm/admin/stats') return { data: { data: { byStatus: [], activeProviders: 1, enabledServices: 4, deliveredRevenue: 0 } } } as never;
    if (url.includes('/impact')) return { data: { data: impactPayload } } as never;
    return { data: { data: [] } } as never;
  });
}

/**
 * The acknowledgement checkbox of the delete dialog. Its label text is built
 * from an interpolated template, which this dom-accessibility-api version does
 * not fold into a computed name, so it is located by position among the page's
 * checkboxes and its wording is asserted where it matters.
 */
function tickIrreversibilityWarning(): HTMLInputElement {
  const boxes = screen.getAllByRole('checkbox');
  const box = boxes[boxes.length - 1] as HTMLInputElement;
  expect(box.closest('label')?.textContent).toMatch(/will be deleted permanently and cannot be restored/);
  return box;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(api, 'put').mockResolvedValue({ data: { data: {} } } as never);
  vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: {} } } as never);
  vi.spyOn(api, 'post').mockResolvedValue({ data: { data: {} } } as never);
  vi.spyOn(api, 'delete').mockResolvedValue({
    data: { data: { mode: 'archive', message: 'Provider deactivated: 4 service(s) hidden.' } },
  } as never);
});

async function openProviderDialog() {
  mockGet();
  render(<SmmServiceManagementPage />);
  fireEvent.click(await screen.findByRole('button', { name: /^Delete$/ }));
  return screen.findByRole('dialog', { name: 'Delete social media provider' });
}

describe('social media services: delete provider dialog', () => {
  it('shows the server-computed impact before asking for confirmation', async () => {
    const dialog = await openProviderDialog();
    expect(await screen.findByText('Delete provider — Peak SMM')).toBeVisible();
    expect(dialog.textContent).toMatch(/4 services, 3 orders, 1 still in flight/);
    expect(dialog.textContent).toMatch(/Orders, wallet balances and ledger entries are never deleted/);
    expect(dialog.textContent).toMatch(/Billed/);            // money at stake is surfaced
    expect(dialog.textContent).toMatch(/1,?234\.5(0)?/);     // …as the actual billed volume
    expect(api.get).toHaveBeenCalledWith('/smm/admin/providers/7/impact');
  });

  it('disables the permanent option when the API says orders still need the rows', async () => {
    await openProviderDialog();
    expect(screen.getByRole('radio', { name: /Delete permanently/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: /Deactivate/ })).toBeChecked();
    expect(screen.getByText(/Not available: This provider still has 1 order in flight/)).toBeVisible();
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('refuses to send anything until the code is typed and the risk acknowledged', async () => {
    await openProviderDialog();
    const submit = screen.getByRole('button', { name: 'Deactivate' });
    expect(submit).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox', { name: /Type PEAK_SMM to confirm/ }), { target: { value: 'PEAK_SM' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /disappear from the customer catalog/ }));
    expect(submit).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox', { name: /Type PEAK_SMM to confirm/ }), { target: { value: ' peak_smm ' } });
    expect(submit).toBeEnabled();
  });

  it('sends the archive delete with the echoed confirmation and reloads', async () => {
    await openProviderDialog();
    fireEvent.change(screen.getByRole('textbox', { name: /Type PEAK_SMM to confirm/ }), { target: { value: 'PEAK_SMM' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /disappear from the customer catalog/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));

    await waitFor(() => expect(api.delete).toHaveBeenCalledTimes(1));
    expect(api.delete).toHaveBeenCalledWith('/smm/admin/providers/7', {
      data: { confirmation: 'PEAK_SMM', mode: 'archive' },
    });
    await waitFor(() => expect(vi.mocked(toast.success)).toHaveBeenCalledWith('Provider deactivated: 4 service(s) hidden.'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lets a permanent delete through when the preview allows it', async () => {
    mockGet(impact({
      numbers: { ordersTotal: 0, ordersActive: 0, activeSubscriptions: 0, customersAffected: 0, billedVolume: 0, servicesPinned: 0 },
      summary: '4 services, 0 orders',
      hard: HARD_ALLOWED,
    }));
    render(<SmmServiceManagementPage />);
    fireEvent.click(await screen.findByRole('button', { name: /^Delete$/ }));
    await screen.findByRole('dialog', { name: 'Delete social media provider' });

    // The preview allows it, so the dialog opens on the real delete.
    const permanent = screen.getByRole('radio', { name: /Delete permanently/ });
    expect(permanent).toBeEnabled();
    expect(permanent).toBeChecked();
    fireEvent.click(permanent);
    // …and still nothing fires without the phrase and the acknowledgement.
    expect(screen.getByRole('button', { name: 'Delete permanently' })).toBeDisabled();

    fireEvent.change(screen.getByRole('textbox', { name: /Type PEAK_SMM to confirm/ }), { target: { value: 'PEAK_SMM' } });
    fireEvent.change(screen.getByRole('textbox', { name: /Reason \(recorded in the audit trail\)/ }), { target: { value: 'contract ended' } });
    fireEvent.click(tickIrreversibilityWarning());
    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/smm/admin/providers/7', {
      data: { confirmation: 'PEAK_SMM', mode: 'hard', reason: 'contract ended' },
    }));
  });

  it('surfaces the API refusal verbatim and keeps the catalog on screen', async () => {
    await openProviderDialog();
    vi.mocked(api.delete).mockRejectedValueOnce({
      response: { data: { error: { code: 'SMM_PROVIDER_HAS_ORDER_HISTORY', message: '4 completed orders reference this provider; orders are never deleted.' } } },
    } as never);

    fireEvent.change(screen.getByRole('textbox', { name: /Type PEAK_SMM to confirm/ }), { target: { value: 'PEAK_SMM' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /disappear from the customer catalog/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));

    await waitFor(() => expect(vi.mocked(toast.error)).toHaveBeenCalledWith(
      '4 completed orders reference this provider; orders are never deleted.'
    ));
    expect(await screen.findByRole('dialog', { name: 'Delete social media provider' })).toBeVisible();
  });
});

describe('social media services: delete all services dialog', () => {
  const CATALOG_SCOPE = { kind: 'catalog', providerId: null, providerCode: null, providerName: null };
  const CATALOG_NUMBERS = {
    ordersTotal: 0, ordersActive: 0, activeSubscriptions: 0, customersAffected: 1,
    billedVolume: 4200, servicesPinned: 1, providers: 2, providerIds: [7, 8],
  };

  async function openCatalogDialog(payload = impact({
    scope: CATALOG_SCOPE,
    numbers: CATALOG_NUMBERS,
    summary: '4 services, 0 orders',
    confirmation: 'DELETE ALL SERVICES',
    archive: { message: '4 services hidden from the customer catalog and 0 subscription(s) paused.', servicesToDisable: 4, subscriptionsToPause: 0, ordersPreserved: 0 },
    hard: {
      allowed: true, code: 'SMM_DELETION_APPROVED',
      message: '3 services with no order or subscription history deleted; 1 service is pinned by historical orders or subscriptions and were disabled instead of deleted.',
      servicesToDelete: 3, servicesToDisable: 1, subscriptionsToPause: 0, ordersPreserved: 0,
    },
  })) {
    mockGet(payload);
    render(<SmmServiceManagementPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete all services' }));
    await screen.findByRole('dialog', { name: 'Delete all social media services' });
  }

  it('asks for the fixed bulk phrase, not the provider code', async () => {
    await openCatalogDialog();
    expect(screen.getByText('Delete all social media services')).toBeVisible();
    expect(screen.getByRole('textbox', { name: /Type DELETE ALL SERVICES to confirm/ })).toBeVisible();
    expect(api.get).toHaveBeenCalledWith('/smm/admin/services/impact');
  });

  it('defaults to the permanent bulk delete and names what history protects', async () => {
    await openCatalogDialog();
    // Hard is the default mode for the bulk action, and the pinned count is shown.
    expect(screen.getByRole('radio', { name: /Delete permanently/ })).toBeChecked();
    expect(screen.getByText(/Physically removes 3 service row\(s\); 1 pinned by history are switched off instead/)).toBeVisible();

    fireEvent.change(screen.getByRole('textbox', { name: /Type DELETE ALL SERVICES to confirm/ }), { target: { value: 'delete all services' } });
    fireEvent.click(tickIrreversibilityWarning());
    fireEvent.click(screen.getByRole('button', { name: 'Delete permanently' }));

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/smm/admin/services', {
      data: { confirmation: 'delete all services', mode: 'hard' },
    }));
  });

  it('offers archive-only when an in-flight order blocks the bulk delete', async () => {
    await openCatalogDialog(impact({
      scope: CATALOG_SCOPE,
      numbers: { ...CATALOG_NUMBERS, ordersTotal: 5, ordersActive: 2, activeSubscriptions: 2, servicesPinned: 2 },
      summary: '4 services, 5 orders, 2 still in flight, 2 active subscriptions',
      confirmation: 'DELETE ALL SERVICES',
      archive: { message: '4 services hidden from the customer catalog and 2 subscription(s) paused.', servicesToDisable: 4, subscriptionsToPause: 2, ordersPreserved: 5 },
      hard: {
        allowed: false, code: 'SMM_SERVICES_HAVE_ACTIVE_ORDERS',
        message: '2 orders are still in flight against services in this scope.',
        servicesToDelete: 0, servicesToDisable: 0, subscriptionsToPause: 0, ordersPreserved: 5,
      },
    }));
    expect(screen.getByRole('radio', { name: /Delete permanently/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: /Deactivate/ })).toBeChecked();
    expect(screen.getByText(/Not available: 2 orders are still in flight/)).toBeVisible();

    fireEvent.change(screen.getByRole('textbox', { name: /Type DELETE ALL SERVICES to confirm/ }), { target: { value: 'DELETE ALL SERVICES' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /disappear from the customer catalog/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/smm/admin/services', {
      data: { confirmation: 'DELETE ALL SERVICES', mode: 'archive' },
    }));
  });
});
