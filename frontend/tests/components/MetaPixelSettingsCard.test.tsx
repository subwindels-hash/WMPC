import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { analyze } from '../a11y/harness';

// ---------------------------------------------------------------------------
// Admin → Settings → Meta Pixel.
//
// The card is the only place the Pixel is configured. What it must guarantee:
//   · it reads and writes the dedicated /admin/meta-pixel endpoint only;
//   · it offers exactly four event switches — Sign Up, Lead, Purchase, Booking;
//   · an obviously wrong Pixel ID, or "on" without an ID, is stopped before any
//     request is made, and a server refusal is shown in the server's words;
//   · the status line reflects what the server says is live, not the form;
//   · an unreadable response shows everything as off rather than guessing.
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/lib/api', () => ({ default: { get: mocks.get, put: mocks.put } }));
vi.mock('react-hot-toast', () => ({ default: { success: mocks.toastSuccess, error: mocks.toastError } }));

const { default: MetaPixelSettingsCard, validateMetaPixelForm } = await import('@/components/admin/MetaPixelSettingsCard');

const PIXEL_ID = '123456789012345';
const NO_EVENTS = { sign_up: false, lead: false, purchase: false, booking: false };
const ALL_EVENTS = { sign_up: true, lead: true, purchase: true, booking: true };

function settings(overrides: Record<string, unknown> = {}) {
  return { enabled: false, pixelId: '', events: NO_EVENTS, active: false, ...overrides };
}
const ok = (data: unknown) => ({ data: { success: true, data } });

const pixelIdInput = () => screen.getByLabelText('Meta Pixel ID') as HTMLInputElement;
const masterSwitch = () => screen.getByRole('switch', { name: 'Enable Meta Pixel' });
const eventSwitch = (label: string) => screen.getByRole('switch', { name: `Report ${label}` });
const saveButton = () => screen.getByRole('button', { name: 'Save Meta Pixel settings' });

/** Render and wait until the stored settings have been applied to the form. */
async function renderLoaded(data: unknown = settings()) {
  mocks.get.mockResolvedValue(ok(data));
  const view = render(<MetaPixelSettingsCard />);
  await waitFor(() => expect(saveButton()).toBeEnabled());
  return view;
}

beforeEach(() => {
  mocks.get.mockReset();
  mocks.put.mockReset();
  mocks.toastSuccess.mockReset();
  mocks.toastError.mockReset();
});

describe('validateMetaPixelForm', () => {
  const form = (pixelId: string, enabled = false) => ({ enabled, pixelId, events: NO_EVENTS });

  it('accepts an empty ID while the Pixel is off, and a 10–20 digit ID', () => {
    expect(validateMetaPixelForm(form(''))).toBe('');
    expect(validateMetaPixelForm(form('1234567890'))).toBe('');
    expect(validateMetaPixelForm(form('12345678901234567890', true))).toBe('');
    expect(validateMetaPixelForm(form(`  ${PIXEL_ID}  `, true))).toBe('');
  });

  it.each(['123', '123456789', '123456789012345678901', '12345 67890', 'abc1234567890', '1234567890<script>', '１２３４５６７８９０'])(
    'rejects the Pixel ID %j',
    (pixelId) => {
      expect(validateMetaPixelForm(form(pixelId))).toMatch(/numeric Pixel ID/);
    },
  );

  it('requires an ID before the Pixel can be switched on', () => {
    expect(validateMetaPixelForm(form('', true))).toMatch(/before switching the Meta Pixel on/);
    expect(validateMetaPixelForm(form('   ', true))).toMatch(/before switching the Meta Pixel on/);
  });
});

describe('<MetaPixelSettingsCard /> loading', () => {
  it('reads the dedicated endpoint and starts with everything off', async () => {
    await renderLoaded();

    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(mocks.get).toHaveBeenCalledWith('/admin/meta-pixel');
    expect(pixelIdInput().value).toBe('');
    expect(masterSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('status')).toHaveTextContent('Not active — the Pixel is not loaded for anyone');
  });

  it('offers exactly four event switches: Sign Up, Lead, Purchase and Booking', async () => {
    await renderLoaded();

    const names = screen.getAllByRole('switch').map((element) => element.getAttribute('aria-label'));
    expect(names).toEqual(['Enable Meta Pixel', 'Report Sign Up', 'Report Lead', 'Report Purchase', 'Report Booking']);
    for (const element of screen.getAllByRole('switch')) expect(element).toHaveAttribute('aria-checked', 'false');
    for (const metaName of ['CompleteRegistration', 'Lead', 'Purchase', 'Schedule']) {
      expect(screen.getByText(metaName, { selector: 'code' })).toBeInTheDocument();
    }
  });

  it('states that consent is prospective only, and offers no switch that changes it', async () => {
    await renderLoaded();

    const card = screen.getByText(/A conversion is reported only if it happens after the event is switched on/);
    expect(card).toHaveTextContent('after the customer has allowed marketing measurement');
    expect(card).toHaveTextContent('Nothing from before either moment is ever sent, and there is no setting that changes this.');
    // Five switches, as before: nothing for a look-back, a window or a backfill.
    expect(screen.getAllByRole('switch')).toHaveLength(5);
    expect(document.body.textContent).not.toMatch(/backfill|look-?back|last 3 days|72 hours/i);
  });

  it('tells the administrator that Sign Up is currently never sent, and why — on that event only', async () => {
    await renderLoaded();

    const note = screen.getByTestId('meta-pixel-event-limitation-sign_up');
    expect(note).toHaveTextContent('Currently never sent.');
    expect(note).toHaveTextContent('A customer can only allow marketing measurement after their account exists, and nothing from before that permission is reported.');
    for (const key of ['lead', 'purchase', 'booking']) {
      expect(screen.queryByTestId(`meta-pixel-event-limitation-${key}`)).not.toBeInTheDocument();
    }
    // The switch itself is unchanged: the setting is still stored if chosen.
    expect(eventSwitch('Sign Up')).toBeEnabled();
  });

  it('shows the stored settings and the live status reported by the server', async () => {
    await renderLoaded(settings({ enabled: true, pixelId: PIXEL_ID, events: { ...NO_EVENTS, purchase: true }, active: true }));

    expect(pixelIdInput().value).toBe(PIXEL_ID);
    expect(masterSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(eventSwitch('Purchase')).toHaveAttribute('aria-checked', 'true');
    expect(eventSwitch('Sign Up')).toHaveAttribute('aria-checked', 'false');
    expect(eventSwitch('Lead')).toHaveAttribute('aria-checked', 'false');
    expect(eventSwitch('Booking')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('status')).toHaveTextContent(/^Active/);
  });

  it.each([
    ['null', null],
    ['a string', 'enabled'],
    ['truthy non-booleans', { enabled: 'yes', pixelId: 42, events: { sign_up: 1, lead: 'true', purchase: {}, booking: [] }, active: 'true' }],
    ['unknown events', { enabled: false, pixelId: '', events: { page_view: true, add_to_cart: true }, active: false }],
  ])('shows everything as off for an unexpected response (%s)', async (_label, data) => {
    await renderLoaded(data);

    expect(pixelIdInput().value).toBe('');
    expect(screen.getAllByRole('switch')).toHaveLength(5);
    for (const element of screen.getAllByRole('switch')) expect(element).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('status')).toHaveTextContent(/^Not active/);
  });

  it('keeps the controls locked until the stored settings have arrived', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    mocks.get.mockReturnValue(new Promise((done) => { resolve = done; }));
    render(<MetaPixelSettingsCard />);

    expect(saveButton()).toBeDisabled();
    expect(pixelIdInput()).toBeDisabled();
    for (const element of screen.getAllByRole('switch')) expect(element).toBeDisabled();

    resolve(ok(settings({ pixelId: PIXEL_ID })));
    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(pixelIdInput().value).toBe(PIXEL_ID);
  });

  it('reports a failed load and retries on request, without showing an editable empty form', async () => {
    mocks.get.mockRejectedValueOnce(new Error('503'));
    render(<MetaPixelSettingsCard />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Meta Pixel settings could not be loaded.');
    expect(screen.queryByRole('button', { name: 'Save Meta Pixel settings' })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();

    mocks.get.mockResolvedValueOnce(ok(settings({ pixelId: PIXEL_ID })));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(pixelIdInput().value).toBe(PIXEL_ID);
    expect(mocks.get).toHaveBeenCalledTimes(2);
  });
});

describe('<MetaPixelSettingsCard /> saving', () => {
  it('sends the Pixel ID, the master switch and the four event switches — and nothing else', async () => {
    await renderLoaded();
    mocks.put.mockResolvedValue(ok(settings({ enabled: true, pixelId: PIXEL_ID, events: { ...NO_EVENTS, lead: true, purchase: true }, active: true })));

    fireEvent.change(pixelIdInput(), { target: { value: `  ${PIXEL_ID} ` } });
    fireEvent.click(masterSwitch());
    fireEvent.click(eventSwitch('Lead'));
    fireEvent.click(eventSwitch('Purchase'));
    fireEvent.click(saveButton());

    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    expect(mocks.put).toHaveBeenCalledWith('/admin/meta-pixel', {
      enabled: true,
      pixelId: PIXEL_ID,
      events: { sign_up: false, lead: true, purchase: true, booking: false },
    });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^Active/));
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Meta Pixel settings saved');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('can switch every event on and off independently', async () => {
    await renderLoaded(settings({ enabled: true, pixelId: PIXEL_ID, events: ALL_EVENTS, active: true }));
    mocks.put.mockResolvedValue(ok(settings({ enabled: true, pixelId: PIXEL_ID, events: { ...ALL_EVENTS, booking: false }, active: true })));

    fireEvent.click(eventSwitch('Booking'));
    expect(eventSwitch('Booking')).toHaveAttribute('aria-checked', 'false');
    expect(eventSwitch('Sign Up')).toHaveAttribute('aria-checked', 'true');
    expect(eventSwitch('Lead')).toHaveAttribute('aria-checked', 'true');
    expect(eventSwitch('Purchase')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(saveButton());

    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    expect(mocks.put.mock.calls[0][1].events).toEqual({ sign_up: true, lead: true, purchase: true, booking: false });
  });

  it('switching the Pixel off sends enabled: false and keeps the stored ID and event choices', async () => {
    await renderLoaded(settings({ enabled: true, pixelId: PIXEL_ID, events: ALL_EVENTS, active: true }));
    mocks.put.mockResolvedValue(ok(settings({ enabled: false, pixelId: PIXEL_ID, events: ALL_EVENTS, active: false })));

    fireEvent.click(masterSwitch());
    fireEvent.click(saveButton());

    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    expect(mocks.put).toHaveBeenCalledWith('/admin/meta-pixel', { enabled: false, pixelId: PIXEL_ID, events: ALL_EVENTS });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^Not active/));
  });

  it('shows the live status from the server response, not from the form', async () => {
    await renderLoaded();
    // The server accepted the save but reports the Pixel as not live.
    mocks.put.mockResolvedValue(ok(settings({ enabled: true, pixelId: PIXEL_ID, events: NO_EVENTS, active: false })));

    fireEvent.change(pixelIdInput(), { target: { value: PIXEL_ID } });
    fireEvent.click(masterSwitch());
    fireEvent.click(saveButton());

    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
    expect(screen.getByRole('status')).toHaveTextContent(/^Not active/);
  });

  it.each(['12345', 'not-a-pixel', '1234 5678 9012 345'])('stops the invalid Pixel ID %j before any request', async (value) => {
    await renderLoaded();

    fireEvent.change(pixelIdInput(), { target: { value } });
    fireEvent.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(/numeric Pixel ID/);
    expect(pixelIdInput()).toHaveAttribute('aria-invalid', 'true');
    expect(mocks.put).not.toHaveBeenCalled();
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it('will not switch the Pixel on without an ID', async () => {
    await renderLoaded();

    fireEvent.click(masterSwitch());
    fireEvent.click(eventSwitch('Purchase'));
    fireEvent.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(/before switching the Meta Pixel on/);
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it('clears the validation message as soon as the ID is edited', async () => {
    await renderLoaded();
    fireEvent.change(pixelIdInput(), { target: { value: '12' } });
    fireEvent.click(saveButton());
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    fireEvent.change(pixelIdInput(), { target: { value: PIXEL_ID } });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(pixelIdInput()).toHaveAttribute('aria-invalid', 'false');
  });

  it('warns that "on" with no event selected stays inactive', async () => {
    await renderLoaded(settings({ pixelId: PIXEL_ID }));
    const warning = /switched on but no event is selected/;
    expect(screen.queryByText(warning)).not.toBeInTheDocument();

    fireEvent.click(masterSwitch());
    expect(screen.getByText(warning)).toBeInTheDocument();

    fireEvent.click(eventSwitch('Lead'));
    expect(screen.queryByText(warning)).not.toBeInTheDocument();
  });

  it('shows the server\'s reason when a save is refused and keeps what was typed', async () => {
    await renderLoaded();
    mocks.put.mockRejectedValue({ response: { status: 400, data: { error: { code: 'INVALID_PIXEL_ID', message: 'Pixel ID must be 10 to 20 digits.' } } } });

    fireEvent.change(pixelIdInput(), { target: { value: PIXEL_ID } });
    fireEvent.click(eventSwitch('Sign Up'));
    fireEvent.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('Pixel ID must be 10 to 20 digits.');
    expect(pixelIdInput().value).toBe(PIXEL_ID);
    expect(eventSwitch('Sign Up')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('status')).toHaveTextContent(/^Not active/);
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    await waitFor(() => expect(saveButton()).toBeEnabled());
  });

  it('falls back to a plain message when the failure carries no reason', async () => {
    await renderLoaded(settings({ pixelId: PIXEL_ID }));
    mocks.put.mockRejectedValue(new Error('Network Error'));

    fireEvent.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('Meta Pixel settings could not be saved.');
  });

  it('cannot be submitted twice while a save is in flight', async () => {
    await renderLoaded(settings({ pixelId: PIXEL_ID }));
    let resolve: (value: unknown) => void = () => undefined;
    mocks.put.mockReturnValue(new Promise((done) => { resolve = done; }));

    fireEvent.click(saveButton());
    await waitFor(() => expect(saveButton()).toBeDisabled());
    fireEvent.click(saveButton());
    expect(mocks.put).toHaveBeenCalledTimes(1);

    resolve(ok(settings({ pixelId: PIXEL_ID })));
    await waitFor(() => expect(saveButton()).toBeEnabled());
  });
});

describe('<MetaPixelSettingsCard /> accessibility', () => {
  it('has no WCAG A/AA violations, with and without a validation message', async () => {
    const { container } = await renderLoaded(settings({ enabled: true, pixelId: PIXEL_ID, events: ALL_EVENTS, active: true }));
    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);

    fireEvent.change(pixelIdInput(), { target: { value: 'x' } });
    fireEvent.click(saveButton());
    await screen.findByRole('alert');
    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);
  });

  it('labels the ID field and describes it with the help text', async () => {
    await renderLoaded();

    expect(pixelIdInput()).toHaveAttribute('aria-describedby', 'meta-pixel-id-help');
    expect(document.getElementById('meta-pixel-id-help')).toHaveTextContent(/Events Manager/);
    expect(pixelIdInput()).toHaveAttribute('inputmode', 'numeric');
  });
});
