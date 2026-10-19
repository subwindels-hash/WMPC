import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import SuperAdminConfigurationPage from '@/app/dashboard/super-admin/configuration/page';

// ---------------------------------------------------------------------------
// Super Admin → Configuration.
//
// The contract under test, in the order the security matters:
//  · a credential is never rendered — only its masked tail — and a stored-but-
//    undecryptable credential is visible as a problem instead of looking fine;
//  · writes go to the right endpoint with only the fields that changed, and the
//    module's own validation message is shown verbatim when it refuses;
//  · an environment-supplied API offers no edit control, because a form there
//    would be a lie;
//  · platform settings are validated as JSON objects before any request.
// ---------------------------------------------------------------------------

vi.mock('@/components/auth/ProtectedRoute', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

const TWILIO = {
  id: 'twilio',
  label: 'Twilio',
  group: 'messaging',
  purpose: 'SMS OTP, transactional WhatsApp sender and voice verification.',
  state: 'stored_unusable',
  enabled: true,
  configured: true,
  environment: null,
  credentials: [
    {
      label: 'Account SID', name: 'accountSid', source: 'vault', required: true,
      secretKey: 'nigerian.provider.twilio.account_sid',
      present: true, active: true, readable: true, masked: '••••1111', rotationDue: false,
      lastRotated: '2026-10-01T00:00:00.000Z',
    },
    {
      label: 'Auth token', name: 'authToken', source: 'vault', required: true,
      secretKey: 'nigerian.provider.twilio.auth_token',
      present: true, active: true, readable: false, masked: null, rotationDue: false,
      lastRotated: '2026-10-01T00:00:00.000Z',
    },
  ],
  fields: [
    { name: 'enabled', label: 'Enabled', kind: 'bool' },
    { name: 'senderNumber', label: 'Sending number', kind: 'text', help: 'E.164, e.g. +2348012345678' },
    { name: 'timeoutMs', label: 'Request timeout (ms)', kind: 'number', min: 1000, max: 60000 },
  ],
  notes: ['A stored credential does not decrypt under the current SECRETS_MASTER_KEY. Re-save it to restore the route.'],
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const PAYSTACK = {
  id: 'paystack',
  label: 'Paystack',
  group: 'payments',
  purpose: 'Card charges, authorisations, refunds and webhook verification (HMAC-SHA512).',
  state: 'environment_only',
  enabled: null,
  configured: null,
  environment: null,
  credentials: [
    {
      label: 'Secret key', name: 'secretKey', source: 'env', required: true,
      envVar: 'PAYSTACK_SECRET_KEY',
      present: true, active: true, readable: true, masked: '••••9876', rotationDue: false, lastRotated: null,
    },
  ],
  fields: [],
  notes: ['Secret key is supplied by PAYSTACK_SECRET_KEY at deploy time.'],
  updatedAt: null,
};

function overview(over: Record<string, unknown> = {}) {
  return {
    vault: { keyConfigured: true, keySource: 'SECRETS_MASTER_KEY' },
    generatedAt: '2026-10-19T08:00:00.000Z',
    integrations: [TWILIO, PAYSTACK],
    settings: [
      {
        key: 'maintenance_mode', label: 'Maintenance mode', category: 'operations',
        help: 'Blocks the storefront with a message — { "enabled": false, "message": "" }.',
        value: { enabled: false, message: '' }, stored: true, updatedAt: '2026-10-01T00:00:00.000Z',
      },
    ],
    unmanagedSecrets: [
      { key: 'legacy.webhook_secret', category: 'api', isActive: true, rotationDue: true, masked: '••••0000' },
    ],
    summary: { total: 2, ready: 0, incomplete: 0, disabled: 0, storedUnusable: 1, environmentOnly: 1, unavailable: [] },
    ...over,
  };
}

function mockOverview(data = overview()) {
  vi.spyOn(api, 'get').mockResolvedValue({ data: { data } } as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: {} } } as never);
  vi.spyOn(api, 'put').mockResolvedValue({ data: { data: {} } } as never);
});

async function renderPage() {
  mockOverview();
  render(<SuperAdminConfigurationPage />);
  await screen.findByRole('heading', { name: 'Configuration' });
}

async function openTwilioForm() {
  await renderPage();
  // The card whose Configure button belongs to Twilio; Paystack has none.
  const twilioCard = screen.getByText('Twilio').closest('div')?.parentElement as HTMLElement;
  fireEvent.click(within(twilioCard).getByRole('button', { name: /^Configure$/ }));
  return twilioCard;
}

describe('configuration screen — reading state', () => {
  it('shows a stored-but-unreadable credential as a problem, not as "set"', async () => {
    await renderPage();
    expect(screen.getByText('Credential unreadable')).toBeInTheDocument();
    expect(screen.getAllByText(/Stored — cannot be decrypted/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/re-save to repair/).length).toBeGreaterThan(0);
    // The readable sibling still shows its tail, so the two are distinguishable.
    expect(screen.getByText('••••1111')).toBeInTheDocument();
  });

  it('never renders a credential value, only the masked tail', async () => {
    await openTwilioForm();
    const html = document.body.innerHTML;
    expect(html).toContain('••••1111');
    // No input on the page is pre-filled with a secret, and none is type=text.
    // Opening the form must not pre-fill anything either: a credential input
    // that arrives populated is a credential the API handed back.
    for (const input of Array.from(document.querySelectorAll('input'))) {
      // Checkboxes report 'on' by default; every other control must be blank.
      if ((input as HTMLInputElement).type === 'checkbox') continue;
      expect((input as HTMLInputElement).value).toBe('');
    }
    expect(screen.getByLabelText(/Auth token/)).toHaveAttribute('type', 'password');
    expect(screen.getByText(/never shown again/)).toBeInTheDocument();
  });

  it('offers no edit control for a deployment-supplied API and says where it comes from', async () => {
    await renderPage();
    expect(screen.getByText(/from PAYSTACK_SECRET_KEY/)).toBeInTheDocument();
    expect(screen.getByText(/Set by the deployment environment/)).toBeInTheDocument();
    // Only the configurable integration gets a Configure button.
    expect(screen.getAllByRole('button', { name: /^Configure$/ })).toHaveLength(1);
  });

  it('warns loudly when no vault master key is configured', async () => {
    mockOverview(overview({ vault: { keyConfigured: false, keySource: null } }));
    render(<SuperAdminConfigurationPage />);
    expect(await screen.findByText(/No vault master key is configured/)).toBeInTheDocument();
  });

  it('lists stored secrets this screen does not manage, so nothing is invisible', async () => {
    await renderPage();
    expect(screen.getByText('legacy.webhook_secret')).toBeInTheDocument();
    expect(screen.getByText('rotation due')).toBeInTheDocument();
  });
});

describe('configuration screen — writing', () => {
  it('sends only the credential that was typed, and never the untouched ones', async () => {
    await openTwilioForm();
    fireEvent.change(screen.getByLabelText(/Auth token/), { target: { value: 'new-auth-token' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Twilio/ }));

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/super-admin/configuration/integrations/twilio', expect.anything()));
    const [, body] = (api.patch as unknown as { mock: { calls: [string, Record<string, unknown>][] } }).mock.calls[0];
    expect((body as { credentials: Record<string, string> }).credentials).toEqual({ authToken: 'new-auth-token' });
    // The blank Account SID input must not overwrite the stored one.
    expect((body as { credentials: Record<string, string> }).credentials).not.toHaveProperty('accountSid');
    // And the credential never travels in the config half of the body.
    expect((body as { config?: Record<string, unknown> }).config ?? {}).not.toHaveProperty('authToken');
  });

  it('surfaces the module\'s own validation message and keeps the form open', async () => {
    await openTwilioForm();
    vi.spyOn(api, 'patch').mockRejectedValueOnce({
      response: { data: { error: { message: 'Twilio Account SID and Auth Token are required before enabling' } } },
    } as never);
    fireEvent.change(screen.getByLabelText(/Auth token/), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Twilio/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/required before enabling/);
    // Still open: the operator can fix the field instead of losing their input.
    expect(screen.getByLabelText(/Auth token/)).toBeInTheDocument();
  });

  it('deactivates a credential through the vault endpoint rather than deleting it', async () => {
    await renderPage();
    const removeButtons = screen.getAllByRole('button', { name: /^Deactivate$/ });
    fireEvent.click(removeButtons[0]);
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/super-admin/configuration/secrets/nigerian.provider.twilio.account_sid', { active: false })
    );
  });

  it('saves a platform setting as a parsed JSON object', async () => {
    await renderPage();
    const editor = screen.getByLabelText(/Maintenance mode \(JSON\)/);
    fireEvent.change(editor, { target: { value: '{"enabled": true, "message": "Back at 09:00"}' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Save$/ })[0]);

    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/super-admin/configuration/settings/maintenance_mode', {
      value: { enabled: true, message: 'Back at 09:00' },
    }));
  });

  it('refuses to send invalid JSON or a non-object value', async () => {
    await renderPage();
    const editor = screen.getByLabelText(/Maintenance mode \(JSON\)/);

    fireEvent.change(editor, { target: { value: '{oops' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Save$/ })[0]);
    expect(await screen.findByText(/Not valid JSON/)).toBeInTheDocument();
    expect(api.put).not.toHaveBeenCalled();

    fireEvent.change(editor, { target: { value: '"just a string"' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Save$/ })[0]);
    expect(await screen.findByText(/must be a JSON object/)).toBeInTheDocument();
    expect(api.put).not.toHaveBeenCalled();
  });

  it('filters integrations by group without losing the totals', async () => {
    await renderPage();
    fireEvent.click(screen.getByRole('button', { name: /Payments/ }));
    expect(screen.getByText('Paystack')).toBeInTheDocument();
    expect(screen.queryByText('Twilio')).not.toBeInTheDocument();
    // The health strip still reflects every integration, not the filtered view.
    expect(screen.getByText(/1 unreadable/)).toBeInTheDocument();
  });
});
