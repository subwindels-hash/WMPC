import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The three AI endpoints that had no UI surface (capabilities, preferences,
 * multimodal turn) must be reachable AND honest:
 *
 *  • a capability that cannot work is disabled with the reason shown;
 *  • a modality result is passed through, never invented client-side;
 *  • consent is re-read from the server after a change, not assumed;
 *  • an unauthenticated visitor never sees personalization controls.
 */
const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  getAccessToken: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  default: { get: mocks.get, post: mocks.post },
  getAccessToken: mocks.getAccessToken,
}));

import AssistantModalityControls from '@/components/search/AssistantModalityControls';

const CAPABILITIES = {
  text: { available: true },
  voice: { input: { available: true }, serverTranscription: { available: false } },
  image: { available: false, detail: 'No product images are indexed yet, so visual matching cannot return matches.' },
  barcode: { available: true },
};

function mockApi({ capabilities = CAPABILITIES, preferences = null as null | Record<string, unknown> } = {}) {
  mocks.get.mockImplementation((url: string) => {
    if (url === '/ai/assistant/capabilities') return Promise.resolve({ data: { data: capabilities } });
    if (url === '/ai/assistant/preferences') {
      return Promise.resolve({ data: { data: preferences ?? { consent: { granted: false, status: 'MISSING' }, scope: 'Only your own signed-in account.' } } });
    }
    return Promise.resolve({ data: { data: null } });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAccessToken.mockReturnValue(null);
  mockApi();
});

describe('capability honesty', () => {
  it('disables photo search and states why when no images are indexed', async () => {
    render(<AssistantModalityControls onResult={vi.fn()} onError={vi.fn()} />);

    const button = await screen.findByRole('button', { name: 'Photo search' });
    await waitFor(() => expect(button).toBeDisabled());
    expect(screen.getByText(/No product images are indexed yet/)).toBeInTheDocument();
  });

  it('enables photo search when the deployment reports a working visual index', async () => {
    mockApi({ capabilities: { ...CAPABILITIES, image: { available: true, detail: '12 of 20 active products have a visual index entry.' } } });
    render(<AssistantModalityControls onResult={vi.fn()} onError={vi.fn()} />);

    const button = await screen.findByRole('button', { name: 'Photo search' });
    await waitFor(() => expect(button).toBeEnabled());
    expect(screen.queryByText(/No product images are indexed/)).not.toBeInTheDocument();
  });

  it('does not claim availability when capabilities cannot be fetched', async () => {
    mocks.get.mockRejectedValue(new Error('network'));
    render(<AssistantModalityControls onResult={vi.fn()} onError={vi.fn()} />);

    const button = await screen.findByRole('button', { name: 'Photo search' });
    await waitFor(() => expect(button).toBeDisabled());
    expect(screen.getByText(/Availability could not be checked/)).toBeInTheDocument();
  });
});

describe('multimodal turn', () => {
  it('sends a barcode to the multimodal endpoint and passes the result through', async () => {
    const onResult = vi.fn();
    mocks.post.mockResolvedValue({
      data: { data: { answer: 'Found Samsung Galaxy A55.', safetyNote: 'A barcode confirms a code match, not authenticity.' } },
    });
    render(<AssistantModalityControls onResult={onResult} onError={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Barcode / QR' }));
    await userEvent.type(screen.getByLabelText('Barcode or QR value'), '8801234567890');
    await userEvent.click(screen.getByRole('button', { name: 'Look up' }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/ai/assistant/public/multimodal/turn', {
      attachment: { kind: 'barcode', code: '8801234567890' },
    }));
    expect(onResult).toHaveBeenCalledWith(expect.objectContaining({ answer: 'Found Samsung Galaxy A55.' }));
  });

  it('reports a failure instead of pretending the input was searched', async () => {
    const onResult = vi.fn();
    const onError = vi.fn();
    mocks.post.mockRejectedValue({ response: { status: 500 } });
    render(<AssistantModalityControls onResult={onResult} onError={onError} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Barcode / QR' }));
    await userEvent.type(screen.getByLabelText('Barcode or QR value'), '123');
    await userEvent.click(screen.getByRole('button', { name: 'Look up' }));

    await waitFor(() => expect(onError).toHaveBeenCalledWith(expect.stringContaining('could not be processed')));
    expect(onResult).not.toHaveBeenCalled();
  });

  it('explains when there is no on-device speech recognition', async () => {
    const onError = vi.fn();
    render(<AssistantModalityControls onResult={vi.fn()} onError={onError} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Speak' }));
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('no on-device speech recognition'));
  });
});

describe('personalization consent', () => {
  it('is not offered to a guest', async () => {
    mocks.getAccessToken.mockReturnValue(null);
    render(<AssistantModalityControls onResult={vi.fn()} onError={vi.fn()} />);

    await screen.findByRole('button', { name: 'Photo search' });
    expect(screen.queryByText(/AI personalization:/)).not.toBeInTheDocument();
    expect(mocks.get).not.toHaveBeenCalledWith('/ai/assistant/preferences');
  });

  it('shows the current consent and re-reads it after a change', async () => {
    mocks.getAccessToken.mockReturnValue('token');
    let granted = false;
    mocks.get.mockImplementation((url: string) => {
      if (url === '/ai/assistant/capabilities') return Promise.resolve({ data: { data: CAPABILITIES } });
      if (url === '/ai/assistant/preferences') {
        return Promise.resolve({ data: { data: { consent: { granted, status: granted ? 'GRANTED' : 'MISSING' }, scope: 'Only your own signed-in account.' } } });
      }
      return Promise.resolve({ data: { data: null } });
    });
    mocks.post.mockImplementation(() => {
      granted = true;
      return Promise.resolve({ data: { data: { status: 'GRANTED' } } });
    });

    render(<AssistantModalityControls onResult={vi.fn()} onError={vi.fn()} />);

    expect(await screen.findByText(/not set/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Allow personalization' }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/ai/assistant/preferences', { granted: true }));
    expect(await screen.findByText(/allowed/)).toBeInTheDocument();
    // Consent centre is the source of truth: the panel re-reads it.
    expect(mocks.get.mock.calls.filter(([url]) => url === '/ai/assistant/preferences').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('button', { name: 'Withdraw consent' })).toBeInTheDocument();
  });

  it('does not flip the toggle when the save fails', async () => {
    mocks.getAccessToken.mockReturnValue('token');
    mocks.post.mockRejectedValue(new Error('network'));
    const onError = vi.fn();
    render(<AssistantModalityControls onResult={vi.fn()} onError={onError} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Allow personalization' }));

    await waitFor(() => expect(onError).toHaveBeenCalledWith(expect.stringContaining('could not be changed')));
    expect(screen.getByText(/not set/)).toBeInTheDocument();
  });
});
