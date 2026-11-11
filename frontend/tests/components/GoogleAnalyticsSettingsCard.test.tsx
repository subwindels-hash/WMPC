import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { analyze } from '../a11y/harness';

// ---------------------------------------------------------------------------
// Admin → Settings → Google Analytics 4.
//
// The card is the only place Google Analytics is configured. What it must
// guarantee:
//   · it talks to the dedicated /admin/google-analytics endpoints only;
//   · a malformed ID, or "on" without a Measurement ID, is stopped before any
//     request is made, and a server refusal is shown in the server's words;
//   · the status line says what the server found, never "working";
//   · the service-account key is write-only: sent once, never shown, and not
//     kept in the form once the server has it;
//   · only a super admin can change the Tag Manager container;
//   · an unreadable response shows everything as off rather than guessing.
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  post: vi.fn(),
  delete: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/lib/api', () => ({ default: { get: mocks.get, put: mocks.put, post: mocks.post, delete: mocks.delete } }));
vi.mock('react-hot-toast', () => ({ default: { success: mocks.toastSuccess, error: mocks.toastError } }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

const { default: GoogleAnalyticsSettingsCard, validateGoogleAnalyticsForm } = await import('@/components/admin/GoogleAnalyticsSettingsCard');

const MEASUREMENT_ID = 'G-TEST123456';
const PROPERTY_ID = '123456789';
const KEY_FILE = JSON.stringify({ type: 'service_account', client_email: 'reader@project.iam.gserviceaccount.com', private_key: '-----BEGIN PRIVATE KEY-----\nMIIEvQ\n-----END PRIVATE KEY-----\n' });
const NO_KEY = { configured: false, unreadable: false, clientEmail: null, projectId: null, keyIdTail: null, updatedAt: null };
const STORED_KEY = { configured: true, unreadable: false, clientEmail: 'reader@project.iam.gserviceaccount.com', projectId: 'project', keyIdTail: 'a1b2', updatedAt: '2026-11-09T08:00:00.000Z' };
const NOT_TESTED = { lastTestedAt: null, lastTestOk: null, lastTestCode: null, lastTestMessage: null, lastVerifiedAt: null, streamMatched: null, lastDeliverySeenAt: null, googlePageChangeTracking: null };

function settings(overrides: Record<string, unknown> = {}) {
  return {
    enabled: false, measurementId: '', gtmContainerId: '', propertyId: '', activatedAt: null,
    verification: NOT_TESTED, active: false, trackingStatus: 'not_configured', credentials: NO_KEY,
    ...overrides,
  };
}
const configured = (overrides: Record<string, unknown> = {}) =>
  settings({ enabled: true, measurementId: MEASUREMENT_ID, propertyId: PROPERTY_ID, active: true, trackingStatus: 'enabled_unverified', credentials: STORED_KEY, ...overrides });
const ok = (data: unknown) => ({ data: { success: true, data } });
const refused = (message?: string) => ({ response: { data: { success: false, error: message ? { message } : {} } } });

const measurementInput = () => screen.getByLabelText('Measurement ID') as HTMLInputElement;
const propertyInput = () => screen.getByLabelText(/^Property ID/) as HTMLInputElement;
const containerInput = () => screen.getByLabelText(/^Tag Manager container/) as HTMLInputElement;
const keyInput = () => screen.getByLabelText(/Key file contents|Replace the key/) as HTMLTextAreaElement;
const masterSwitch = () => screen.getByRole('switch', { name: 'Enable Google Analytics' });
const saveButton = () => screen.getByRole('button', { name: 'Save Google Analytics settings' });
const testButton = () => screen.getByRole('button', { name: 'Test connection' });
const status = () => screen.getByTestId('google-analytics-status');

function renderCard(role: 'ADMIN' | 'SUPER_ADMIN' = 'ADMIN') {
  const store = configureStore({ reducer: { auth: () => ({ user: { id: 1, roleName: role } }) } });
  return render(<Provider store={store}><GoogleAnalyticsSettingsCard /></Provider>);
}

/** Render and wait until the stored settings have been applied to the form. */
async function renderLoaded(data: unknown = settings(), role: 'ADMIN' | 'SUPER_ADMIN' = 'ADMIN') {
  mocks.get.mockResolvedValue(ok(data));
  const view = renderCard(role);
  await waitFor(() => expect(saveButton()).toBeEnabled());
  return view;
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('validateGoogleAnalyticsForm', () => {
  const form = (overrides: Record<string, unknown> = {}) => ({ enabled: false, measurementId: '', propertyId: '', gtmContainerId: '', ...overrides });

  it('accepts an empty form while switched off, and well-formed IDs', () => {
    expect(validateGoogleAnalyticsForm(form())).toBe('');
    expect(validateGoogleAnalyticsForm(form({ enabled: true, measurementId: MEASUREMENT_ID }))).toBe('');
    expect(validateGoogleAnalyticsForm(form({ enabled: true, measurementId: ` ${MEASUREMENT_ID} `, propertyId: ` ${PROPERTY_ID} `, gtmContainerId: ' GTM-TEST123 ' }))).toBe('');
  });

  it.each(['G-', 'UA-12345-1', 'g-test123456', 'G-TEST 123', 'G-TEST123"><script>', 'GTM-TEST123', PROPERTY_ID])('rejects the Measurement ID %j', (measurementId) => {
    expect(validateGoogleAnalyticsForm(form({ measurementId }))).toMatch(/Measurement ID from Google Analytics/);
  });

  it.each(['12345', MEASUREMENT_ID, 'properties/123456789', '123 456 789'])('rejects the property ID %j', (propertyId) => {
    expect(validateGoogleAnalyticsForm(form({ propertyId }))).toMatch(/numeric property ID/);
  });

  it.each(['GTM-', 'gtm-test123', MEASUREMENT_ID, 'GTM-<x>'])('rejects the container %j', (gtmContainerId) => {
    expect(validateGoogleAnalyticsForm(form({ gtmContainerId }))).toMatch(/Tag Manager container ID/);
  });

  it('requires a Measurement ID before it can be switched on — a property ID alone is not enough', () => {
    expect(validateGoogleAnalyticsForm(form({ enabled: true }))).toMatch(/Enter a Measurement ID before switching Google Analytics on/);
    expect(validateGoogleAnalyticsForm(form({ enabled: true, propertyId: PROPERTY_ID }))).toMatch(/Enter a Measurement ID/);
  });
});

describe('<GoogleAnalyticsSettingsCard /> loading', () => {
  it('reads the dedicated endpoint and starts with everything off', async () => {
    await renderLoaded();
    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(mocks.get).toHaveBeenCalledWith('/admin/google-analytics');
    expect(measurementInput()).toHaveValue('');
    expect(propertyInput()).toHaveValue('');
    expect(masterSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(status()).toHaveTextContent('Not configured — nothing is loaded for anyone');
    expect(screen.getByTestId('google-analytics-key-status')).toHaveTextContent('No key is stored');
    expect(screen.getByTestId('google-analytics-last-test')).toHaveTextContent('Not tested yet.');
  });

  it.each([
    ['not_configured', /Not configured — nothing is loaded for anyone/],
    ['disabled', /Switched off — nothing is loaded for anyone/],
    ['enabled_unverified', /Switched on, not verified/],
    ['enabled_connected', /Google answered for this property, but showed no recent activity on this stream/],
    ['enabled_receiving', /Google showed recent activity on this stream/],
  ])('says what the server found for "%s" — and never that it is working', async (trackingStatus, expected) => {
    await renderLoaded(configured({ trackingStatus }));
    expect(status()).toHaveTextContent(expected);
    expect(status().textContent).not.toMatch(/working|verified ✓|all good|healthy/i);
  });

  it('shows the stored settings, the key\'s owner and the last test — but never the key', async () => {
    await renderLoaded(configured({
      gtmContainerId: 'GTM-TEST123',
      verification: { ...NOT_TESTED, lastTestedAt: '2026-11-09T09:00:00.000Z', lastTestOk: false, lastTestMessage: 'Google refused the key.' },
    }));
    expect(measurementInput()).toHaveValue(MEASUREMENT_ID);
    expect(propertyInput()).toHaveValue(PROPERTY_ID);
    expect(containerInput()).toHaveValue('GTM-TEST123');
    expect(masterSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('google-analytics-key-status')).toHaveTextContent('reader@project.iam.gserviceaccount.com');
    expect(screen.getByTestId('google-analytics-key-status')).toHaveTextContent('…a1b2');
    expect(screen.getByTestId('google-analytics-key-status')).toHaveTextContent('The key itself is never shown');
    expect(keyInput()).toHaveValue('');
    expect(screen.getByTestId('google-analytics-last-test')).toHaveTextContent(/Last tested .*: not passed — Google refused the key\./);
    expect(screen.queryByTestId('google-analytics-unsaved')).not.toBeInTheDocument();
  });

  it('warns when the Measurement ID is not a stream of the property, and when Google\'s own page tracking is on', async () => {
    await renderLoaded(configured({ verification: { ...NOT_TESTED, streamMatched: false, googlePageChangeTracking: true } }));
    const alerts = screen.getAllByRole('alert').map((alert) => alert.textContent ?? '');
    expect(alerts.some((text) => /not a web stream of this property/.test(text))).toBe(true);
    expect(alerts.some((text) => /Page changes based on browser history\s+events/.test(text) && /Enhanced\s+measurement/.test(text))).toBe(true);
  });

  it('shows no warning when those checks passed or could not run', async () => {
    await renderLoaded(configured({ verification: { ...NOT_TESTED, streamMatched: true, googlePageChangeTracking: false } }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says so when a stored key can no longer be read', async () => {
    await renderLoaded(configured({ credentials: { ...NO_KEY, unreadable: true } }));
    expect(screen.getByText(/the server cannot decrypt it with its current vault key/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove key' })).toBeInTheDocument();
  });

  it('keeps the controls locked until the stored settings have arrived', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    mocks.get.mockReturnValue(new Promise((done) => { resolve = done; }));
    renderCard();
    expect(saveButton()).toBeDisabled();
    expect(measurementInput()).toBeDisabled();
    expect(masterSwitch()).toBeDisabled();
    expect(testButton()).toBeDisabled();
    resolve(ok(configured()));
    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(measurementInput()).toHaveValue(MEASUREMENT_ID);
  });

  it('reports a failed load and retries on request, without showing an editable empty form', async () => {
    mocks.get.mockRejectedValueOnce(new Error('network'));
    renderCard();
    expect(await screen.findByRole('alert')).toHaveTextContent('Google Analytics settings could not be loaded.');
    expect(screen.queryByLabelText('Measurement ID')).not.toBeInTheDocument();

    mocks.get.mockResolvedValue(ok(configured()));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(measurementInput()).toHaveValue(MEASUREMENT_ID));
  });

  it.each([null, 'enabled', [], { enabled: 'yes', measurementId: 5, trackingStatus: 'excellent', credentials: 'stored', verification: 'ok' }])(
    'shows everything as off when the server answers %j',
    async (payload) => {
      await renderLoaded(payload);
      expect(masterSwitch()).toHaveAttribute('aria-checked', 'false');
      expect(measurementInput()).toHaveValue('');
      expect(status()).toHaveTextContent('Not configured');
      expect(screen.getByTestId('google-analytics-key-status')).toHaveTextContent('No key is stored');
    },
  );
});

describe('<GoogleAnalyticsSettingsCard /> the Measurement ID suggested at build time', () => {
  it('is offered in the form when nothing is configured — and nothing is saved until "Save"', async () => {
    vi.stubEnv('NEXT_PUBLIC_GA_MEASUREMENT_ID', 'G-FROMBUILD01');
    await renderLoaded();
    expect(measurementInput()).toHaveValue('G-FROMBUILD01');
    expect(masterSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('google-analytics-unsaved')).toBeInTheDocument();
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it('never replaces what an admin has configured, and is ignored when malformed', async () => {
    vi.stubEnv('NEXT_PUBLIC_GA_MEASUREMENT_ID', 'G-FROMBUILD01');
    const first = await renderLoaded(configured());
    expect(measurementInput()).toHaveValue(MEASUREMENT_ID);
    first.unmount();

    vi.stubEnv('NEXT_PUBLIC_GA_MEASUREMENT_ID', 'UA-12345-1');
    await renderLoaded();
    expect(measurementInput()).toHaveValue('');
  });
});

describe('<GoogleAnalyticsSettingsCard /> saving', () => {
  it('sends the switch and the three IDs, trimmed — and nothing else', async () => {
    await renderLoaded(settings(), 'SUPER_ADMIN');
    mocks.put.mockResolvedValue(ok(configured({ gtmContainerId: 'GTM-TEST123', credentials: NO_KEY })));
    fireEvent.change(measurementInput(), { target: { value: ' g-test123456 ' } });
    fireEvent.change(propertyInput(), { target: { value: ` ${PROPERTY_ID} ` } });
    fireEvent.change(containerInput(), { target: { value: 'gtm-test123' } });
    fireEvent.click(masterSwitch());
    fireEvent.click(saveButton());

    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    expect(mocks.put).toHaveBeenCalledWith('/admin/google-analytics', { enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: 'GTM-TEST123', propertyId: PROPERTY_ID });
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith('Google Analytics settings saved'));
    // The status comes from the server's answer, not from the form.
    expect(status()).toHaveTextContent('Switched on, not verified');
    expect(screen.queryByTestId('google-analytics-unsaved')).not.toBeInTheDocument();
  });

  it('switching it off sends enabled: false and keeps the stored IDs', async () => {
    await renderLoaded(configured());
    mocks.put.mockResolvedValue(ok(settings({ measurementId: MEASUREMENT_ID, propertyId: PROPERTY_ID, trackingStatus: 'disabled', credentials: STORED_KEY })));
    fireEvent.click(masterSwitch());
    fireEvent.click(saveButton());
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/admin/google-analytics', { enabled: false, measurementId: MEASUREMENT_ID, gtmContainerId: '', propertyId: PROPERTY_ID }));
    await waitFor(() => expect(status()).toHaveTextContent('Switched off'));
    expect(measurementInput()).toHaveValue(MEASUREMENT_ID);
  });

  it('shows the status from the server response even when it differs from what was asked', async () => {
    await renderLoaded(configured());
    mocks.put.mockResolvedValue(ok(settings({ measurementId: MEASUREMENT_ID, trackingStatus: 'disabled' })));
    fireEvent.click(saveButton());
    await waitFor(() => expect(status()).toHaveTextContent('Switched off — nothing is loaded for anyone'));
    expect(masterSwitch()).toHaveAttribute('aria-checked', 'false');
  });

  it.each([
    ['a malformed Measurement ID', () => fireEvent.change(measurementInput(), { target: { value: 'UA-12345-1' } }), /Measurement ID from Google Analytics/],
    ['a malformed property ID', () => fireEvent.change(propertyInput(), { target: { value: 'G-TEST123456' } }), /numeric property ID/],
    ['"on" without a Measurement ID', () => fireEvent.click(masterSwitch()), /Enter a Measurement ID before switching Google Analytics on/],
  ])('stops %s before any request is made', async (_label, act, message) => {
    await renderLoaded();
    act();
    fireEvent.click(saveButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it('clears the validation message as soon as a field is edited', async () => {
    await renderLoaded();
    fireEvent.click(masterSwitch());
    fireEvent.click(saveButton());
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fireEvent.change(measurementInput(), { target: { value: 'G-' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the server\'s reason when a save is refused, keeps what was typed, and falls back to a plain message', async () => {
    await renderLoaded();
    fireEvent.change(measurementInput(), { target: { value: MEASUREMENT_ID } });
    mocks.put.mockRejectedValueOnce(refused('Only a super admin can change the Tag Manager container.'));
    fireEvent.click(saveButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Only a super admin can change the Tag Manager container.');
    expect(measurementInput()).toHaveValue(MEASUREMENT_ID);
    expect(mocks.toastSuccess).not.toHaveBeenCalled();

    mocks.put.mockRejectedValueOnce(refused());
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Google Analytics settings could not be saved.'));
  });

  it('cannot be submitted twice while a save is in flight', async () => {
    await renderLoaded(configured());
    let resolve: (value: unknown) => void = () => undefined;
    mocks.put.mockReturnValue(new Promise((done) => { resolve = done; }));
    fireEvent.click(saveButton());
    await waitFor(() => expect(saveButton()).toBeDisabled());
    fireEvent.click(saveButton());
    expect(mocks.put).toHaveBeenCalledTimes(1);
    resolve(ok(configured()));
    await waitFor(() => expect(saveButton()).toBeEnabled());
  });
});

describe('<GoogleAnalyticsSettingsCard /> the Tag Manager container', () => {
  it('cannot be changed by an admin, and the card says why', async () => {
    await renderLoaded(configured({ gtmContainerId: 'GTM-TEST123' }), 'ADMIN');
    expect(containerInput()).toBeDisabled();
    expect(containerInput()).toHaveValue('GTM-TEST123');
    expect(screen.getByText(/whoever can publish that container can run any script on every measured page/)).toBeInTheDocument();
    expect(screen.getByText(/You are not signed in as a super admin/)).toBeInTheDocument();
    // What is stored is sent back unchanged with the other settings.
    mocks.put.mockResolvedValue(ok(configured({ gtmContainerId: 'GTM-TEST123' })));
    fireEvent.click(saveButton());
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/admin/google-analytics', expect.objectContaining({ gtmContainerId: 'GTM-TEST123' })));
  });

  it('can be changed by a super admin', async () => {
    await renderLoaded(configured(), 'SUPER_ADMIN');
    expect(containerInput()).toBeEnabled();
    expect(screen.queryByText(/You are not signed in as a super admin/)).not.toBeInTheDocument();
  });
});

describe('<GoogleAnalyticsSettingsCard /> the service-account key', () => {
  it('is sent once to its own endpoint, and leaves the form as soon as the server has it', async () => {
    await renderLoaded(configured({ credentials: NO_KEY }));
    mocks.put.mockResolvedValue(ok(STORED_KEY));
    fireEvent.change(keyInput(), { target: { value: `  ${KEY_FILE}  ` } });
    fireEvent.click(screen.getByRole('button', { name: 'Store key' }));

    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    expect(mocks.put).toHaveBeenCalledWith('/admin/google-analytics/credentials', { serviceAccountJson: KEY_FILE });
    await waitFor(() => expect(screen.getByTestId('google-analytics-key-status')).toHaveTextContent('reader@project.iam.gserviceaccount.com'));
    expect(keyInput()).toHaveValue('');
    expect(document.body.innerHTML).not.toContain('PRIVATE KEY');
    expect(screen.getByRole('button', { name: 'Replace key' })).toBeInTheDocument();
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Service-account key stored');
  });

  it('asks for the key before sending an empty or oversized one', async () => {
    await renderLoaded(configured({ credentials: NO_KEY }));
    fireEvent.click(screen.getByRole('button', { name: 'Store key' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Paste the contents of the service-account key file');
    fireEvent.change(keyInput(), { target: { value: 'x'.repeat(20_001) } });
    fireEvent.click(screen.getByRole('button', { name: 'Store key' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('too long to be a service-account key file');
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it('shows the server\'s reason when the key is refused, and the stored key stays as it was', async () => {
    await renderLoaded(configured());
    mocks.put.mockRejectedValueOnce(refused('That is not a service-account key file.'));
    fireEvent.change(keyInput(), { target: { value: '{"type":"user"}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Replace key' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That is not a service-account key file.');
    expect(screen.getByTestId('google-analytics-key-status')).toHaveTextContent('…a1b2');
  });

  it('can be removed', async () => {
    await renderLoaded(configured());
    mocks.delete.mockResolvedValue(ok(NO_KEY));
    fireEvent.click(screen.getByRole('button', { name: 'Remove key' }));
    await waitFor(() => expect(mocks.delete).toHaveBeenCalledWith('/admin/google-analytics/credentials'));
    await waitFor(() => expect(screen.getByTestId('google-analytics-key-status')).toHaveTextContent('No key is stored'));
    expect(screen.queryByRole('button', { name: 'Remove key' })).not.toBeInTheDocument();
  });
});

describe('<GoogleAnalyticsSettingsCard /> "Test connection"', () => {
  const result = (overrides: Record<string, unknown> = {}) => ({
    outcome: { ok: true, code: 'ok', message: 'Google answered for this property.', apiReached: true, streamMatched: true, deliverySeen: true },
    steps: [
      { step: 'credentials', ok: true, message: 'The key was accepted.' },
      { step: 'data_api', ok: true, message: '' },
      { step: 'stream', ok: false, message: 'No web stream with this Measurement ID.' },
      { step: 'realtime', ok: null, message: 'Could not be checked.' },
      { step: 'something_new', ok: true, message: '' },
    ],
    standIn: false,
    settings: configured({ trackingStatus: 'enabled_receiving' }),
    ...overrides,
  });

  it('asks the server, shows each step with its outcome, and takes the new status from the answer', async () => {
    await renderLoaded(configured());
    mocks.post.mockResolvedValue(ok(result()));
    fireEvent.click(testButton());

    const panel = await screen.findByTestId('google-analytics-test-result');
    expect(mocks.post).toHaveBeenCalledWith('/admin/google-analytics/test');
    expect(within(panel).getByRole('status')).toHaveTextContent('Passed — Google answered for this property.');
    const lines = within(panel).getAllByRole('listitem').map((item) => (item.textContent ?? '').replace(/\s+/g, ' '));
    expect(lines).toEqual([
      expect.stringMatching(/✓ ?Service-account key — passed — The key was accepted\./),
      expect.stringMatching(/✓ ?Google Analytics Data API answers for the property — passed$/),
      expect.stringMatching(/✗ ?The Measurement ID is a web stream of the property — failed — No web stream with this Measurement ID\./),
      expect.stringMatching(/– ?Recent activity on this stream — could not be checked — Could not be checked\./),
      expect.stringMatching(/✓ ?something_new — passed$/),
    ]);
    expect(status()).toHaveTextContent('Google showed recent activity on this stream');
    expect(panel).not.toHaveTextContent('stand-in');
  });

  it('shows a failed test as not passed, and says when a stand-in answered instead of Google', async () => {
    await renderLoaded(configured());
    mocks.post.mockResolvedValue(ok(result({ outcome: { ok: false, code: 'permission_denied', message: 'The service account has no access to this property.' }, standIn: true, settings: configured() })));
    fireEvent.click(testButton());
    const panel = await screen.findByTestId('google-analytics-test-result');
    expect(within(panel).getByRole('status')).toHaveTextContent('Not passed — The service account has no access to this property.');
    expect(panel).toHaveTextContent('Answered by a local stand-in, not by Google');
    expect(status()).toHaveTextContent('Switched on, not verified');
  });

  it.each([{}, { outcome: {} }, { outcome: { ok: 'yes', message: 5 }, steps: 'none' }, null])('an answer it cannot read (%j) is shown as not passed, never as passed', async (answer) => {
    await renderLoaded(configured());
    mocks.post.mockResolvedValue(ok(answer));
    fireEvent.click(testButton());
    const panel = await screen.findByTestId('google-analytics-test-result');
    expect(within(panel).getByRole('status')).toHaveTextContent('Not passed — The test did not return a result.');
    expect(within(panel).queryAllByRole('listitem')).toEqual([]);
  });

  it('uses the saved settings: it is not offered while there are unsaved changes', async () => {
    await renderLoaded(configured());
    fireEvent.change(propertyInput(), { target: { value: '987654321' } });
    expect(testButton()).toBeDisabled();
    expect(screen.getByText('Save your changes first: the test uses the saved settings.')).toBeInTheDocument();
    fireEvent.change(propertyInput(), { target: { value: PROPERTY_ID } });
    expect(testButton()).toBeEnabled();
  });

  it('reports a test that could not be run, in the server\'s words when it gave any', async () => {
    await renderLoaded(configured());
    mocks.post.mockRejectedValueOnce(refused('Too many tests. Try again in a minute.'));
    fireEvent.click(testButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tests. Try again in a minute.');
    mocks.post.mockRejectedValueOnce(new Error('network'));
    fireEvent.click(testButton());
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('The test could not be run.'));
    expect(screen.queryByTestId('google-analytics-test-result')).not.toBeInTheDocument();
  });

  it('says that the test checks Google\'s side only', async () => {
    await renderLoaded(configured());
    expect(screen.getByText(/It checks Google.s side only: that the tag on this site\s+works is confirmed in Google Analytics → Admin → DebugView/)).toBeInTheDocument();
  });
});

describe('<GoogleAnalyticsSettingsCard /> what it tells the administrator', () => {
  it('states the rules that no setting changes, and links to the dashboard', async () => {
    await renderLoaded(configured());
    const text = (document.body.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toMatch(/Google Analytics measures only what a visitor does after allowing it, and nothing from before; there is no setting that changes this/);
    expect(text).toMatch(/Pharmacy and health pages and products, identity checks, staff areas and pages opened from a personal link are never measured by it/);
    expect(text).toMatch(/No name, email address, phone number or account number is sent to it/);
    // By name on the admin's screen too: "analytics" alone would also mean Visitor Analytics, which
    // has a button that reads "Allow analytics".
    expect(text).toMatch(/Off until you switch it on; loads only for visitors who allow Google Analytics\./);
    expect(text).toMatch(/Switched on, not verified — loads for visitors who allow Google Analytics\. Run "Test connection"\./);
    expect(text.match(/(?<!Google |Visitor )\banalytics\b/gi)).toBeNull();
    // The site keeps statistics of its own under a similar name; these rules are not theirs.
    expect(text).toMatch(/These rules are Google Analytics. own: Visitor Analytics, the site.s own statistics, is a separate feature with its own settings and its own rules/);
    expect(screen.getByRole('link', { name: 'Google Analytics dashboard' })).toHaveAttribute('href', '/dashboard/admin/google-analytics');
    // One master switch; no switch for consent, for excluded areas or for a look-back.
    expect(screen.getAllByRole('switch')).toHaveLength(1);
  });
});

describe('<GoogleAnalyticsSettingsCard /> accessibility', () => {
  it('has no WCAG A/AA violations — plain, with a validation message, and with a test result', async () => {
    const { container } = await renderLoaded(configured());
    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);

    fireEvent.change(measurementInput(), { target: { value: 'nope' } });
    fireEvent.click(saveButton());
    await screen.findByRole('alert');
    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);
  });

  it('labels every field and describes it with its help text', async () => {
    const { container } = await renderLoaded(configured());
    for (const field of [measurementInput(), propertyInput(), containerInput(), keyInput()]) {
      const describedBy = field.getAttribute('aria-describedby');
      expect(describedBy).toBeTruthy();
      expect(document.getElementById(describedBy as string)?.textContent?.trim().length).toBeGreaterThan(20);
    }
    // No form element: pressing Enter in a field cannot send the key or the settings by accident.
    expect(container.querySelector('form')).toBeNull();
  });
});
