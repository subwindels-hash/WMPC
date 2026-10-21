import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DeveloperPortal from '@/components/developer/DeveloperPortal';
import api, { AUTH_SESSION_CLEARED_EVENT } from '@/lib/api';

vi.mock('@/lib/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
  getAccessToken: () => localStorage.getItem('wmpc_access_token'),
  AUTH_SESSION_CLEARED_EVENT: 'wmpc:session-cleared',
}));
const key = { id: 101, name: 'Integration', key_prefix: 'wmck_example', scopes: [], is_active: true };
beforeEach(() => {
  vi.mocked(api.get).mockResolvedValue({ data: { data: [] } });
  vi.mocked(api.post).mockResolvedValue({ data: { data: { apiKey: key, rawKey: 'synthetic-one-time-key' } } });
  vi.mocked(api.delete).mockResolvedValue({ data: { data: {} } });
});
async function create() {
  fireEvent.change(screen.getByLabelText('API key label'), { target: { value: 'Integration' } });
  fireEvent.click(screen.getByRole('button', { name: 'Create key record' }));
  await screen.findByText('synthetic-one-time-key');
}

describe('developer credential workspace', () => {
  it('offers the reference without fetching private data or nonexistent SDK routes as a guest', () => {
    render(<DeveloperPortal />);
    expect(screen.getByRole('link', { name: 'API Documentation' })).toHaveAttribute('href', '/developer/api');
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(api.get).not.toHaveBeenCalled();
    expect(api.post).not.toHaveBeenCalled();
  });
  it('handles the real nested creation response, shows the one-time key without persisting it, and revokes', async () => {
    localStorage.setItem('wmpc_access_token', 'test-session');
    render(<DeveloperPortal />);
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/developer/api-keys'));
    await create();
    expect(api.post).toHaveBeenCalledWith('/developer/api-keys', { name: 'Integration', scopes: [] });
    expect(Object.values(localStorage)).not.toContain('synthetic-one-time-key');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss secret' }));
    expect(screen.queryByText('synthetic-one-time-key')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke Integration' }));
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/developer/api-keys/101'));
    expect(await screen.findByText(/Revoked/)).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledTimes(1);
  });
  it('clears secrets and private records when the session is cleared', async () => {
    localStorage.setItem('wmpc_access_token', 'test-session');
    render(<DeveloperPortal />);
    await create();
    act(() => { localStorage.removeItem('wmpc_access_token'); window.dispatchEvent(new Event(AUTH_SESSION_CLEARED_EVENT)); });
    expect(screen.queryByText('synthetic-one-time-key')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Revoke Integration' })).not.toBeInTheDocument();
  });
  it('does not fabricate key records when a response is malformed', async () => {
    localStorage.setItem('wmpc_access_token', 'test-session');
    vi.mocked(api.post).mockResolvedValue({ data: { data: {} } });
    render(<DeveloperPortal />);
    fireEvent.change(screen.getByLabelText('API key label'), { target: { value: 'Integration' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create key record' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to create a key');
    expect(screen.queryByRole('button', { name: 'Revoke Integration' })).not.toBeInTheDocument();
  });
});
