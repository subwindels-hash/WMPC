import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { analyze } from '../a11y/harness';

// ---------------------------------------------------------------------------
// Admin → Settings → TikTok Pixel.
//
// The card is the only place the Pixel is configured. What it must guarantee:
//   · it reads and writes the dedicated /admin/tiktok-pixel endpoint only;
//   · it offers exactly the eleven allowlisted event switches — no sign-up,
//     no booking, nothing the server would not release;
//   · Test Events mode round-trips instead of being silently reset;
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

const { default: TikTokPixelAdminPanel, validateTikTokPixelForm } = await import('@/components/admin/TikTokPixelAdminPanel');
type TikTokPixelEventFlags = import('@/lib/tiktokPixel/events').TikTokPixelEventFlags;

const PIXEL_ID = 'CVQT4GJC77U89V958HM0';
const ALL_ON: TikTokPixelEventFlags = {
  page_view: true, view_content: true, search: true, add_to_cart: true, remove_from_cart: true,
  initiate_checkout: true, add_payment_info: true, place_order: true, complete_payment: true,
  contact: true, submit_form: true,
};
const NO_EVENTS: TikTokPixelEventFlags = Object.fromEntries(Object.keys(ALL_ON).map((key) => [key, false])) as unknown as TikTokPixelEventFlags;
// Events are rendered in the shared allowlist order.
const EVENT_LABELS: Array<[string, string]> = [
  ['page_view', 'PageView'],
  ['view_content', 'ViewContent'],
  ['search', 'Search'],
  ['add_to_cart', 'AddToCart'],
  ['remove_from_cart', 'RemoveFromCart'],
  ['initiate_checkout', 'InitiateCheckout'],
  ['add_payment_info', 'AddPaymentInfo'],
  ['place_order', 'PlaceAnOrder'],
  ['complete_payment', 'CompletePayment'],
  ['contact', 'Contact'],
  ['submit_form', 'SubmitForm'],
];

function settings(overrides: Record<string, unknown> = {}) {
  return { enabled: false, pixelId: '', testMode: false, events: NO_EVENTS, active: false, ...overrides };
}
const ok = (data: unknown) => ({ data: { success: true, data } });

const pixelIdInput = () => screen.getByLabelText('TikTok Pixel ID') as HTMLInputElement;
const masterSwitch = () => screen.getByRole('switch', { name: 'Enable TikTok Pixel' });
const testModeSwitch = () => screen.getByRole('switch', { name: 'Test Events mode' });
const eventSwitch = (label: string) => screen.getByRole('switch', { name: `Report ${label}` });
const saveButton = () => screen.getByRole('button', { name: 'Save TikTok Pixel settings' });

/** Render and wait until the stored settings have been applied to the form. */
async function renderLoaded(data: unknown = settings()) {
  mocks.get.mockResolvedValue(ok(data));
  const view = render(<TikTokPixelAdminPanel />);
  await waitFor(() => expect(saveButton()).toBeEnabled());
  return view;
}

beforeEach(() => {
  mocks.get.mockReset();
  mocks.put.mockReset();
  mocks.toastSuccess.mockReset();
  mocks.toastError.mockReset();
});

describe('validateTikTokPixelForm', () => {
  const form = (pixelId: string, enabled = false) => ({ enabled, pixelId, testMode: false, events: NO_EVENTS });

  it('accepts an empty ID while the Pixel is off, and an 8–32 character alphanumeric ID', () => {
    expect(validateTikTokPixelForm(form(''))).toBe('');
    expect(validateTikTokPixelForm(form('ABCD1234'))).toBe(''); // 8
    expect(validateTikTokPixelForm(form(PIXEL_ID, true))).toBe(''); // 20
    expect(validateTikTokPixelForm(form('A'.repeat(32), true))).toBe(''); // 32
    expect(validateTikTokPixelForm(form(`  ${PIXEL_ID}  `, true))).toBe('');
    expect(validateTikTokPixelForm(form('cvqt4gjc77u89v958hm0'))).toBe(''); // lowercase is fine
  });

  it.each(['1234567', 'A'.repeat(33), 'CVQT 4GJC 77U8', 'CVQT4GJC<script>', 'CVQT4GJC_77U8', 'CVQT-4GJC77U8', '１２３４５６７８９０１２３４５'])(
    'rejects the Pixel ID %j',
    (pixelId) => {
      expect(validateTikTokPixelForm(form(pixelId))).toMatch(/alphanumeric Pixel ID/);
    },
  );

  it('requires an ID before the Pixel can be switched on', () => {
    expect(validateTikTokPixelForm(form('', true))).toMatch(/before switching the TikTok Pixel on/);
    expect(validateTikTokPixelForm(form('   ', true))).toMatch(/before switching the TikTok Pixel on/);
  });
});

describe('<TikTokPixelAdminPanel /> loading', () => {
  it('reads the dedicated endpoint and starts with everything off', async () => {
    await renderLoaded();

    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(mocks.get).toHaveBeenCalledWith('/admin/tiktok-pixel');
    expect(pixelIdInput().value).toBe('');
    expect(masterSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(testModeSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('status')).toHaveTextContent('Not active — the Pixel is not loaded for anyone');
  });

  it('offers exactly thirteen switches: the master switch, Test Events mode and the eleven events', async () => {
    await renderLoaded();

    const names = screen.getAllByRole('switch').map((element) => element.getAttribute('aria-label'));
    expect(names).toEqual(['Enable TikTok Pixel', 'Test Events mode', ...EVENT_LABELS.map(([, label]) => `Report ${label}`)]);
    for (const element of screen.getAllByRole('switch')) expect(element).toHaveAttribute('aria-checked', 'false');
    // No sign-up or booking switch exists for TikTok: those are not released.
    for (const absent of ['Sign Up', 'Booking', 'CompleteRegistration', 'Purchase']) {
      expect(screen.queryByRole('switch', { name: new RegExp(absent) })).not.toBeInTheDocument();
    }
    for (const [, label] of EVENT_LABELS) {
      expect(screen.getByText(label, { selector: 'code' })).toBeInTheDocument();
    }
  });

  it('states the prospective-only rule, the two verified outcomes and the intent of the rest', async () => {
    await renderLoaded();

    const note = screen.getByText(/An event is reported only if it happens after the event is switched on/);
    expect(note).toHaveTextContent('after the customer has allowed TikTok measurement');
    expect(note).toHaveTextContent('Nothing from before either moment is ever sent, and there is no setting that changes this.');
    expect(note).toHaveTextContent('PlaceAnOrder, CompletePayment');
    expect(note).toHaveTextContent('intent signals');
    // Nothing offers a look-back, a window or a backfill.
    expect(document.body.textContent).not.toMatch(/backfill|look-?back|72 hours/i);
  });

  it('shows the stored settings and the live status reported by the server', async () => {
    await renderLoaded(settings({ enabled: true, pixelId: PIXEL_ID, testMode: true, events: { ...NO_EVENTS, place_order: true }, active: true }));

    expect(pixelIdInput().value).toBe(PIXEL_ID);
    expect(masterSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(testModeSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(eventSwitch('PlaceAnOrder')).toHaveAttribute('aria-checked', 'true');
    expect(eventSwitch('PageView')).toHaveAttribute('aria-checked', 'false');
    expect(eventSwitch('CompletePayment')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('status')).toHaveTextContent(/^Active/);
  });

  it.each([
    ['null', null],
    ['a string', 'enabled'],
    ['truthy non-booleans', { enabled: 'yes', pixelId: 42, testMode: 'yes', events: { page_view: 1, place_order: 'true' }, active: 'true' }],
    ['unknown events', { enabled: false, pixelId: '', testMode: false, events: { sign_up: true, lead: true }, active: false }],
  ])('shows everything as off for an unexpected response (%s)', async (_label, data) => {
    await renderLoaded(data);

    expect(pixelIdInput().value).toBe('');
    expect(screen.getAllByRole('switch')).toHaveLength(13);
    for (const element of screen.getAllByRole('switch')) expect(element).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('status')).toHaveTextContent(/^Not active/);
  });

  it('keeps the controls locked until the stored settings have arrived', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    mocks.get.mockReturnValue(new Promise((done) => { resolve = done; }));
    render(<TikTokPixelAdminPanel />);

    expect(saveButton()).toBeDisabled();
    expect(pixelIdInput()).toBeDisabled();
    for (const element of screen.getAllByRole('switch')) expect(element).toBeDisabled();

    resolve(ok(settings({ pixelId: PIXEL_ID })));
    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(pixelIdInput().value).toBe(PIXEL_ID);
  });

  it('reports a failed load and retries on request, without showing an editable empty form', async () => {
    mocks.get.mockRejectedValueOnce(new Error('503'));
    render(<TikTokPixelAdminPanel />);

    expect(await screen.findByRole('alert')).toHaveTextContent('TikTok Pixel settings could not be loaded.');
    expect(screen.queryByRole('button', { name: 'Save TikTok Pixel settings' })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();

    mocks.get.mockResolvedValueOnce(ok(settings({ pixelId: PIXEL_ID })));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(saveButton()).toBeEnabled());
    expect(pixelIdInput().value).toBe(PIXEL_ID);
    expect(mocks.get).toHaveBeenCalledTimes(2);
  });
});

describe('<TikTokPixelAdminPanel /> saving', () => {
  it('sends the Pixel ID, the master switch, Test Events mode and the eleven event switches — and nothing else', async () => {
    await renderLoaded();
    mocks.put.mockResolvedValue(ok(settings({ enabled: true, pixelId: PIXEL_ID, events: { ...NO_EVENTS, view_content: true, complete_payment: true }, active: true })));

    fireEvent.change(pixelIdInput(), { target: { value: `  ${PIXEL_ID} ` } });
    fireEvent.click(masterSwitch());
    fireEvent.click(eventSwitch('ViewContent'));
    fireEvent.click(eventSwitch('CompletePayment'));
    fireEvent.click(saveButton());

    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    expect(mocks.put).toHaveBeenCalledWith('/admin/tiktok-pixel', {
      enabled: true,
      pixelId: PIXEL_ID,
      testMode: false,
      events: { ...NO_EVENTS, view_content: true, complete_payment: true },
    });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/^Active/));
    expect(mocks.toastSuccess).toHaveBeenCalledWith('TikTok Pixel settings saved');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('round-trips Test Events mode instead of silently switching it off', async () => {
    await renderLoaded(settings({ enabled: true, pixelId: PIXEL_ID, testMode: true, events: { ...NO_EVENTS, place_order: true }, active: true }));
    mocks.put.mockResolvedValue(ok(settings({ enabled: true, pixelId: PIXEL_ID, testMode: false, events: { ...NO_EVENTS, place_order: true }, active: true })));

    expect(testModeSwitch()).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(testModeSwitch());
    expect(testModeSwitch()).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(saveButton());

    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    expect(mocks.put.mock.calls[0][1].testMode).toBe(false);
  });

  it('can switch every event on and off independently', async () => {
    await renderLoaded(settings({ enabled: true, pixelId: PIXEL_ID, events: ALL_ON, active: true }));
    mocks.put.mockResolvedValue(ok(settings({ enabled: true, pixelId: PIXEL_ID, events: { ...ALL_ON, submit_form: false }, active: true })));

    fireEvent.click(eventSwitch('SubmitForm'));
    expect(eventSwitch('SubmitForm')).toHaveAttribute('aria-checked', 'false');
    expect(eventSwitch('PlaceAnOrder')).toHaveAttribute('aria-checked', 'true');
    expect(eventSwitch('PageView')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(saveButton());

    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    expect(mocks.put.mock.calls[0][1].events).toEqual({ ...ALL_ON, submit_form: false });
  });

  it('switching the Pixel off sends enabled: false and keeps the stored ID and event choices', async () => {
    await renderLoaded(settings({ enabled: true, pixelId: PIXEL_ID, events: ALL_ON, active: true }));
    mocks.put.mockResolvedValue(ok(settings({ enabled: false, pixelId: PIXEL_ID, events: ALL_ON, active: false })));

    fireEvent.click(masterSwitch());
    fireEvent.click(saveButton());

    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    expect(mocks.put).toHaveBeenCalledWith('/admin/tiktok-pixel', { enabled: false, pixelId: PIXEL_ID, testMode: false, events: ALL_ON });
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

  it.each(['1234567', 'not alphanumeric!', 'CVQT-4GJC77U8'])('stops the invalid Pixel ID %j before any request', async (value) => {
    await renderLoaded();

    fireEvent.change(pixelIdInput(), { target: { value } });
    fireEvent.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(/alphanumeric Pixel ID/);
    expect(pixelIdInput()).toHaveAttribute('aria-invalid', 'true');
    expect(mocks.put).not.toHaveBeenCalled();
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it('will not switch the Pixel on without an ID', async () => {
    await renderLoaded();

    fireEvent.click(masterSwitch());
    fireEvent.click(eventSwitch('PlaceAnOrder'));
    fireEvent.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(/before switching the TikTok Pixel on/);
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

    fireEvent.click(eventSwitch('CompletePayment'));
    expect(screen.queryByText(warning)).not.toBeInTheDocument();
  });

  it("shows the server's reason when a save is refused and keeps what was typed", async () => {
    await renderLoaded();
    mocks.put.mockRejectedValue({ response: { status: 400, data: { error: { code: 'INVALID_PIXEL_ID', message: 'TikTok Pixel ID must be 8 to 32 letters or digits.' } } } });

    fireEvent.change(pixelIdInput(), { target: { value: PIXEL_ID } });
    fireEvent.click(eventSwitch('PageView'));
    fireEvent.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('TikTok Pixel ID must be 8 to 32 letters or digits.');
    expect(pixelIdInput().value).toBe(PIXEL_ID);
    expect(eventSwitch('PageView')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('status')).toHaveTextContent(/^Not active/);
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    await waitFor(() => expect(saveButton()).toBeEnabled());
  });

  it('falls back to a plain message when the failure carries no reason', async () => {
    await renderLoaded(settings({ pixelId: PIXEL_ID }));
    mocks.put.mockRejectedValue(new Error('Network Error'));

    fireEvent.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('TikTok Pixel settings could not be saved.');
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

describe('<TikTokPixelAdminPanel /> accessibility', () => {
  it('has no WCAG A/AA violations, with and without a validation message', async () => {
    const { container } = await renderLoaded(settings({ enabled: true, pixelId: PIXEL_ID, testMode: true, events: ALL_ON, active: true }));
    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);

    fireEvent.change(pixelIdInput(), { target: { value: 'x' } });
    fireEvent.click(saveButton());
    await screen.findByRole('alert');
    expect((await analyze(container)).map((violation) => violation.id)).toEqual([]);
  });

  it('labels the ID field and describes it with the help text', async () => {
    await renderLoaded();

    expect(pixelIdInput()).toHaveAttribute('aria-describedby', 'tiktok-pixel-id-help');
    expect(document.getElementById('tiktok-pixel-id-help')).toHaveTextContent(/Events Manager/);
    expect(pixelIdInput()).toHaveAttribute('inputmode', 'text');
  });
});
