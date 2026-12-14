import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Pair } from '@/app/library/licenses/Controls';

HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
HTMLDialogElement.prototype.close ??= function () { this.open = false; };
const request = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ default: { request } }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const source = { activationId: 'original', target: 'old.example.org', environment: 'STAGING', installationId: 'former-id' };
const props = { path: '/licensing/me/licenses/unit', productId: 9, environments: ['STAGING', 'PRODUCTION'], site: true, close: vi.fn() };
const approval = {
  canonicalTarget: 'new.example.org',
  expiresAt: new Date(Date.now() + 300000).toISOString(),
  challenge: 'private-response',
  replacement: { activationId: source.activationId, environment: 'PRODUCTION' },
};
function submit() {
  fireEvent.change(screen.getByLabelText('License key'), { target: { value: 'fixture-key' } });
  fireEvent.change(screen.getByLabelText(/Installation ID/), { target: { value: 'new-id' } });
  fireEvent.change(screen.getByLabelText(/Public key/), { target: { value: 'a'.repeat(43) } });
  fireEvent.change(screen.getByLabelText(/Hostname/), { target: { value: approval.canonicalTarget } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'PRODUCTION' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create pairing' }));
}

it('asks the owner to choose an environment and links only the released activation', async () => {
  request.mockResolvedValue({ data: { data: approval } });
  render(<Pair {...props} replacement={source} />);
  expect(screen.getByText(/Replacing old.example.org/)).toBeVisible();
  expect(screen.getByRole('combobox')).toHaveValue('');
  submit();
  expect(await screen.findByText(/Replacement environment:/)).toHaveTextContent(/production/i);
  expect(request).toHaveBeenCalledOnce();
  expect(request.mock.calls[0][0].data).toMatchObject({
    replacesActivationId: source.activationId, environment: 'PRODUCTION', host: 'new.example.org', installationId: 'new-id',
  });
  expect(screen.getByText(/private-response/)).toBeVisible();
  expect(document.body.textContent).not.toContain('fixture-key');
});

it.each([undefined, { activationId: 'different', environment: 'PRODUCTION' }, { activationId: 'original', environment: 'STAGING' }])(
  'does not expose a mismatched approval: %j', async (replacement) => {
    request.mockResolvedValue({ data: { data: { ...approval, replacement } } });
    render(<Pair {...props} replacement={source} />);
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Replacement approval did not match');
    expect(screen.queryByText(/private-response/)).toBeNull();
    expect(screen.getByLabelText('License key')).toHaveValue('');
  },
);

it('leaves ordinary pairing requests unlinked', async () => {
  request.mockResolvedValue({ data: { data: { ...approval, replacement: undefined } } });
  render(<Pair {...props} />);
  submit();
  expect(await screen.findByText(/private-response/)).toBeVisible();
  expect(request.mock.calls[0][0].data).not.toHaveProperty('replacesActivationId');
});
