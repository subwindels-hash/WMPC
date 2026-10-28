import { webcrypto } from 'node:crypto';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseSmsContactCsv } from '@/lib/smsCsv';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), error: vi.fn(), success: vi.fn(), role: 'CUSTOMER' }));
vi.mock('@/lib/api', () => ({ default: { get: mocks.get, post: mocks.post, put: mocks.put } }));
vi.mock('react-hot-toast', () => ({ default: { error: mocks.error, success: mocks.success } }));
vi.mock('react-redux', () => ({ useSelector: (selector: (state: unknown) => unknown) => selector({ auth: { user: { id: 7, roleName: mocks.role } } }) }));
import SmsDashboard from '@/components/sms/SmsDashboard';
import SmsAdmin from '@/components/sms/SmsAdmin';

const quote = { recipientCount: 1, duplicatesRemoved: 0, encoding: 'GSM-7', characterUnits: 5, segmentsPerRecipient: 1,
  billableSegments: 1, pricePerSegmentKobo: 500, estimatedTotalKobo: 500, missingPromotionalConsent: 0, restrictions: ['Acceptance is not delivery.'] };
beforeEach(() => {
  mocks.role = 'CUSTOMER'; mocks.get.mockReset(); mocks.post.mockReset(); mocks.put.mockReset();
  vi.stubGlobal('crypto', webcrypto); vi.spyOn(window, 'confirm').mockReturnValue(true);
  mocks.get.mockImplementation((path: string) => Promise.resolve({ data: { data:
    path === '/sms/account' ? { status: 'APPROVED' } : path === '/sms/balance' ? { currency: 'NGN', availableBalance: 50, isFrozen: false } :
    path === '/sms/sender-ids' ? [{ id: 1, name: 'TestBrand', status: 'APPROVED' }] :
    path === '/sms/admin/operations' ? { statuses: [], refundedKobo: 0, uncostedMessages: 0, actualGrossMarginKobo: null } :
    path === '/sms/admin/finance-estimate' ? { reservedKobo: 1000, refundedKobo: 500, estimatedNetRetailKobo: 500, estimatedWholesaleCommitmentKobo: 200, estimatedContributionKobo: 300, actualGrossMarginKobo: null } :
    path === '/sms/admin/provider' ? { id: null, apiUrl: '', enabled: false, hasApiKey: false, agreementReference: null, timeoutMs: 15000 } : [] } }));
});
async function compose(to = '08012345678') {
  await screen.findByRole('option', { name: 'TestBrand' });
  fireEvent.change(screen.getByLabelText('Approved sender ID'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Recipients'), { target: { value: to } });
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Hello' } });
  fireEvent.click(screen.getByRole('button', { name: 'Calculate estimate' }));
  await screen.findByText('Campaign estimate');
}

describe('Bulk SMS workspace', () => {
  it('requests access for an unreviewed account without submitting messages', async () => {
    mocks.get.mockImplementation((path: string) => Promise.resolve({ data: { data: path === '/sms/account' ? { status: 'NOT_REQUESTED' } : path === '/sms/balance' ? { availableBalance: 0 } : [] } }));
    mocks.post.mockResolvedValue({ data: { data: { status: 'PENDING' } } });
    render(<SmsDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Request SMS access' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/sms/account'));
    expect(mocks.post).not.toHaveBeenCalledWith('/sms/campaigns', expect.anything(), expect.anything());
  });

  it('requires consent before queuing promotional campaigns', async () => {
    mocks.post.mockResolvedValue({ data: { data: { ...quote, missingPromotionalConsent: 1 } } });
    render(<SmsDashboard />);
    await screen.findByRole('option', { name: 'TestBrand' });
    fireEvent.change(screen.getByLabelText('Message type'), { target: { value: 'PROMOTIONAL' } });
    await compose();
    expect(screen.getByText(/Consent missing for 1 recipient/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reserve and queue campaign' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /I confirm that every recipient consented/i }));
    expect(screen.getByRole('button', { name: 'Reserve and queue campaign' })).toBeDisabled();
  });

  it('does not label a non-NGN balance as naira or allow a reservation against it', async () => {
    const fallback = mocks.get.getMockImplementation()!;
    mocks.get.mockImplementation((path: string) => path === '/sms/balance'
      ? Promise.resolve({ data: { data: { currency: 'USD', availableBalance: 50, isFrozen: false } } }) : fallback(path));
    mocks.post.mockResolvedValue({ data: { data: quote } });
    render(<SmsDashboard />); await compose();
    expect(screen.getByText(/SMS reservations require an NGN wallet/)).toBeInTheDocument();
    expect(screen.getByText(/US\$50\.00/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reserve and queue campaign' })).toBeDisabled();
  });

  it('discards a quote if campaign details change while the estimate is in flight', async () => {
    let resolveQuote!: (value: unknown) => void;
    mocks.post.mockImplementation(() => new Promise((resolve) => { resolveQuote = resolve; }));
    render(<SmsDashboard />);
    await screen.findByRole('option', { name: 'TestBrand' });
    fireEvent.change(screen.getByLabelText('Approved sender ID'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Recipients'), { target: { value: '08012345678' } });
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Calculate estimate' }));
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Changed after quote started' } });
    await act(async () => { resolveQuote({ data: { data: quote } }); });
    expect(screen.queryByText('Campaign estimate')).not.toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalledWith('/sms/campaigns', expect.anything(), expect.anything());
  });

  it('reuses the idempotency key after an uncertain response and a page reload', async () => {
    mocks.post.mockImplementation((path: string) => path === '/sms/quote' ? Promise.resolve({ data: { data: quote } }) : Promise.reject(new Error('network interrupted')));
    const view = render(<SmsDashboard />); await compose();
    fireEvent.click(screen.getByRole('button', { name: 'Reserve and queue campaign' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/sms/campaigns', expect.anything(), expect.anything()));
    const first = mocks.post.mock.calls.find((call) => call[0] === '/sms/campaigns')![2].headers['Idempotency-Key'];
    const stored = JSON.stringify(localStorage);
    expect(stored).not.toContain('Hello'); expect(stored).not.toContain('08012345678');
    view.unmount(); mocks.post.mockClear();
    mocks.post.mockImplementation((path: string) => Promise.resolve({ data: { data: path === '/sms/quote' ? quote : { replayed: true } } }));
    render(<SmsDashboard />); await compose();
    fireEvent.click(screen.getByRole('button', { name: 'Reserve and queue campaign' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/sms/campaigns', expect.anything(), expect.anything()));
    const second = mocks.post.mock.calls.find((call) => call[0] === '/sms/campaigns')![2].headers['Idempotency-Key'];
    expect(second).toBe(first);
  });

  it('recovers an uncertain reservation without re-quoting or sending again', async () => {
    mocks.post.mockImplementation((path: string) => path === '/sms/quote' ? Promise.resolve({ data: { data: quote } }) : Promise.reject(new Error('network interrupted')));
    const view = render(<SmsDashboard />); await compose();
    expect(JSON.stringify(localStorage)).not.toContain('wmpc-sms-pending');
    fireEvent.click(screen.getByRole('button', { name: 'Reserve and queue campaign' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/sms/campaigns', expect.anything(), expect.anything()));
    const key = mocks.post.mock.calls.find((call) => call[0] === '/sms/campaigns')![2].headers['Idempotency-Key'];
    view.unmount(); mocks.post.mockClear();
    const fallback = mocks.get.getMockImplementation()!;
    mocks.get.mockImplementation((path: string) => path === '/sms/campaigns/lookup'
      ? Promise.resolve({ data: { data: { found: true, id: 42, totalKobo: 500 } } })
      : path === '/sms/campaigns/42' ? Promise.resolve({ data: { data: { id: 42, body: 'Hello', sender: 'TestBrand', messages: [] } } })
        : fallback(path));
    render(<SmsDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Check pending submission 1' }));
    await screen.findByText('Campaign #42 was found. Review its current status below.');
    await screen.findByText('Campaign #42 · TestBrand');
    expect(mocks.get).toHaveBeenCalledWith('/sms/campaigns/lookup', { headers: { 'Idempotency-Key': key } });
    expect(mocks.post).not.toHaveBeenCalled();
    expect(JSON.stringify(localStorage)).not.toContain(key);
  });

  it('keeps an unresolved key when a recovery lookup finds no reservation', async () => {
    localStorage.setItem('wmpc-sms-pending:7:unresolved', 'campaign-key-123');
    const fallback = mocks.get.getMockImplementation()!;
    mocks.get.mockImplementation((path: string) => path === '/sms/campaigns/lookup' ? Promise.resolve({ data: { data: { found: false } } }) : fallback(path));
    render(<SmsDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Check pending submission 1' }));
    expect(await screen.findByText(/The earlier request could still arrive/)).toBeInTheDocument();
    expect(localStorage.getItem('wmpc-sms-pending:7:unresolved')).toBe('campaign-key-123');
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('reuses the key if a retry reorders and reformats the same recipients', async () => {
    mocks.post.mockImplementation((path: string) => path === '/sms/quote' ? Promise.resolve({ data: { data: quote } }) : Promise.reject(new Error('network interrupted')));
    const view = render(<SmsDashboard />); await compose('08012345678, 09012345678');
    fireEvent.click(screen.getByRole('button', { name: 'Reserve and queue campaign' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/sms/campaigns', expect.anything(), expect.anything()));
    const first = mocks.post.mock.calls.find((call) => call[0] === '/sms/campaigns')![2].headers['Idempotency-Key'];
    view.unmount(); mocks.post.mockClear();
    mocks.post.mockImplementation((path: string) => Promise.resolve({ data: { data: path === '/sms/quote' ? quote : { replayed: true } } }));
    render(<SmsDashboard />); await compose('+2349012345678, 080 1234 5678');
    fireEvent.click(screen.getByRole('button', { name: 'Reserve and queue campaign' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/sms/campaigns', expect.anything(), expect.anything()));
    expect(mocks.post.mock.calls.find((call) => call[0] === '/sms/campaigns')![2].headers['Idempotency-Key']).toBe(first);
  });

  it('uses the quoted snapshot and preserves a new draft typed while submission is in flight', async () => {
    let resolveSubmit!: (value: unknown) => void;
    mocks.post.mockImplementation((path: string) => path === '/sms/quote' ? Promise.resolve({ data: { data: quote } })
      : new Promise((resolve) => { resolveSubmit = resolve; }));
    render(<SmsDashboard />); await compose();
    fireEvent.click(screen.getByRole('button', { name: 'Reserve and queue campaign' }));
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'A different draft' } });
    fireEvent.change(screen.getByLabelText('Recipients'), { target: { value: '09012345678' } });
    expect(mocks.post.mock.calls.find((call) => call[0] === '/sms/campaigns')![1]).toMatchObject({ body: 'Hello', recipients: ['08012345678'] });
    await act(async () => { resolveSubmit({ data: { data: { id: 1, replayed: false } } }); });
    expect(screen.getByLabelText('Message')).toHaveValue('A different draft');
    expect(screen.getByLabelText('Recipients')).toHaveValue('09012345678');
  });

  it('does not overwrite a different pending key written by another tab', async () => {
    mocks.post.mockImplementation((path: string) => path === '/sms/quote' ? Promise.resolve({ data: { data: quote } }) : Promise.reject(new Error('network interrupted')));
    render(<SmsDashboard />); await compose();
    fireEvent.click(screen.getByRole('button', { name: 'Reserve and queue campaign' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/sms/campaigns', expect.anything(), expect.anything()));
    const storageKey = Object.keys(localStorage).find((key) => key.startsWith('wmpc-sms-pending:7:'))!;
    localStorage.setItem(storageKey, 'another-tab-key-123');
    mocks.post.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Reserve and queue campaign' }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('A pending SMS key changed in another tab. Check pending submissions before retrying.'));
    expect(mocks.post).not.toHaveBeenCalled();
    expect(localStorage.getItem(storageKey)).toBe('another-tab-key-123');
  });

  it('does not submit when the recovery key cannot be stored safely', async () => {
    mocks.post.mockResolvedValue({ data: { data: quote } });
    render(<SmsDashboard />); await compose();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    fireEvent.click(screen.getByRole('button', { name: 'Reserve and queue campaign' }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith('Browser storage is unavailable. No SMS campaign was submitted.'));
    expect(mocks.post).not.toHaveBeenCalledWith('/sms/campaigns', expect.anything(), expect.anything());
  });

  it('clears consent confirmation and the old file when another CSV is selected', async () => {
    render(<SmsDashboard />);
    const file = (name: string, text: string) => {
      const result = new File([text], name, { type: 'text/csv' });
      Object.defineProperty(result, 'text', { value: () => Promise.resolve(text) });
      return result;
    };
    const input = screen.getByLabelText('Import CSV');
    fireEvent.change(input, { target: { files: [file('first.csv', 'phone,consent_source\n08012345678,signed form one')] } });
    await screen.findByText('Selected: first.csv');
    fireEvent.click(screen.getByRole('checkbox', { name: /confirm any consent sources/i }));
    expect(screen.getByRole('checkbox', { name: /confirm any consent sources/i })).toBeChecked();
    fireEvent.change(input, { target: { files: [file('second.csv', 'phone,consent_source\n09012345678,signed form two')] } });
    await screen.findByText('Selected: second.csv');
    expect(screen.getByRole('checkbox', { name: /confirm any consent sources/i })).not.toBeChecked();
    fireEvent.change(input, { target: { files: [new File([new Uint8Array(256001)], 'too-large.csv')] } });
    await waitFor(() => expect(screen.queryByText('Selected: second.csv')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Import contacts' })).not.toBeInTheDocument();
  });

  it('hides provider credentials and price controls from ordinary admins', async () => {
    mocks.role = 'ADMIN'; render(<SmsAdmin />);
    await screen.findByText('Bulk SMS control');
    expect(screen.queryByText('Provider configuration')).not.toBeInTheDocument();
    expect(screen.queryByText('Retail pricing')).not.toBeInTheDocument();
    expect(mocks.get).not.toHaveBeenCalledWith('/sms/admin/provider');
    expect(mocks.get).not.toHaveBeenCalledWith('/sms/admin/finance-estimate');
    expect(screen.queryByText('Financial estimate')).not.toBeInTheDocument();
  });

  it('shows the super-admin price and provider controls without revealing keys', async () => {
    mocks.role = 'SUPER_ADMIN'; render(<SmsAdmin />);
    expect(await screen.findByText('Provider configuration')).toBeInTheDocument();
    expect(screen.getByText('Retail pricing')).toBeInTheDocument();
    expect(screen.getByText('Financial estimate')).toBeInTheDocument();
    expect(await screen.findByText('₦3.00')).toBeInTheDocument();
    expect(screen.getByLabelText(/API key/)).toHaveAttribute('type', 'password');
  });
});

describe('SMS CSV parsing', () => {
  it('handles quoted fields and keeps explicit consent evidence', () => {
    expect(parseSmsContactCsv('phone,name,consent_source\r\n08012345678,"Doe, Jane","signed form, 2026"')).toEqual([
      { phone: '08012345678', name: 'Doe, Jane', consentSource: 'signed form, 2026' },
    ]);
    expect(parseSmsContactCsv('\uFEFF"phone","name"\n"08012345678","Jane"')).toEqual([{ phone: '08012345678', name: 'Jane' }]);
  });
  it('rejects malformed and oversized contact imports', () => {
    expect(() => parseSmsContactCsv('phone,name\n08012345678,"unterminated')).toThrow('unterminated');
    expect(() => parseSmsContactCsv('phone,name\n08012345678,"Jane"extra')).toThrow('Malformed CSV');
    expect(() => parseSmsContactCsv('x'.repeat(256001))).toThrow('256 KB');
    expect(() => parseSmsContactCsv('name\nJane')).toThrow('phone column');
    expect(() => parseSmsContactCsv('phone,phone_number\n08012345678,09012345678')).toThrow('duplicate');
    expect(() => parseSmsContactCsv('phone,consent_source\n08012345678,signed form,2026')).toThrow('more columns');
  });
});
