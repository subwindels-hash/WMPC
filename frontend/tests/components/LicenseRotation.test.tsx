import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ReplaceKey } from '@/app/library/licenses/Controls';

HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function () {
  this.open = false;
};
const post = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ default: { post } }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn() } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const props = {
  path: '/licensing/me/licenses/unit',
  licenseId: 'unit',
  revision: 7,
  used: 2,
  close: vi.fn(),
  refresh: vi.fn(),
};
function confirm() {
  fireEvent.change(screen.getByLabelText('Account password'), { target: { value: 'local-test-only' } });
  fireEvent.click(screen.getByRole('checkbox'));
  const submit = screen.getByRole('button', { name: /Replace key and disconnect/ });
  fireEvent.click(submit);
  fireEvent.click(submit);
}
it('requires explicit disconnection and never automatically reveals a replacement', async () => {
  post
    .mockResolvedValueOnce({ data: { data: { token: 'fixture-proof' } } })
    .mockResolvedValueOnce({ data: { data: { rotated: true, revision: 8 } } });
  render(<ReplaceKey {...props} />);
  expect(screen.getByText(/active installations \(2\)/)).toBeVisible();
  expect(screen.getByRole('button', { name: /Replace key and disconnect/ })).toBeDisabled();
  confirm();
  await waitFor(() => expect(props.refresh).toHaveBeenCalledOnce());
  expect(props.close).toHaveBeenCalledOnce();
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[0][0]).toBe('/account-security/step-up');
  expect(post.mock.calls[0][1]).toMatchObject({ licenseId: 'unit', purpose: 'ROTATE_LICENSE_KEY' });
  expect(post.mock.calls[1]).toEqual([
    props.path + '/rotate',
    { confirmDisconnect: true },
    { headers: { 'If-Match': '"7"', 'X-Step-Up-Token': 'fixture-proof', 'Idempotency-Key': expect.any(String) } },
  ]);
  expect(screen.getByLabelText('Account password')).toHaveValue('');
});
it('resets consent on verification failure and does not attempt rotation', async () => {
  post.mockRejectedValueOnce(new Error('Verification required'));
  render(<ReplaceKey {...props} />);
  confirm();
  expect(await screen.findByRole('alert')).toHaveTextContent('Verification required');
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  expect(post).toHaveBeenCalledOnce();
  expect(props.refresh).not.toHaveBeenCalled();
});
