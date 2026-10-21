import React from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StreamChatPanel from '@/components/live/StreamChatPanel';
import VendorLiveStudio from '@/components/live/VendorLiveStudio';

const apiGet = vi.fn();
const apiPost = vi.fn();
const apiPut = vi.fn();

vi.mock('@/lib/api', () => ({
  default: {
    get: (...args: unknown[]) => apiGet(...args),
    post: (...args: unknown[]) => apiPost(...args),
    put: (...args: unknown[]) => apiPut(...args),
  },
  getAccessToken: () => 'test-token',
}));

vi.mock('@/lib/socket', () => ({
  getSocket: () => ({
    connected: false,
    on: vi.fn(),
    off: vi.fn(),
    emit: vi.fn(),
  }),
  getViewerSocket: () => ({
    connected: false,
    on: vi.fn(),
    off: vi.fn(),
    emit: vi.fn(),
  }),
}));

function makeTestStore() {
  return configureStore({
    reducer: {
      auth: () => ({
        user: {
          id: 3,
          email: 'vendor@windels.test',
          firstName: 'Demo',
          lastName: 'Vendor',
          roleName: 'VENDOR',
        },
        isAuthenticated: true,
        loading: false,
        error: null,
      }),
      live: () => ({
        streams: [],
        active: null,
        loading: false,
      }),
    },
  });
}

describe('Live video session components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('StreamChatPanel renders messages when /chat/conversations/:id/messages returns data as a direct array', async () => {
    apiPost.mockResolvedValueOnce({ data: { data: { conversation: { id: 42 }, joined: true } } });
    apiGet.mockResolvedValueOnce({
      data: {
        success: true,
        data: [
          {
            id: 101,
            conversation_id: 42,
            body: 'Hello from live viewer!',
            type: 'TEXT',
            created_at: new Date().toISOString(),
            sender: { id: 1, first_name: 'Ada', last_name: 'Okafor' },
          },
        ],
      },
    });

    render(
      <Provider store={makeTestStore()}>
        <StreamChatPanel streamId={7} />
      </Provider>,
    );

    expect(await screen.findByText('Hello from live viewer!')).toBeInTheDocument();
    expect(screen.getByText('Ada Okafor')).toBeInTheDocument();
  });

  it('VendorLiveStudio creates and starts a live video session via POST /livestreams', async () => {
    apiGet.mockImplementation((url: string) => {
      if (url === '/livestreams/vendor/my') return Promise.resolve({ data: { data: [] } });
      if (url === '/products') return Promise.resolve({ data: { data: [{ id: 11, name: 'Wireless Studio Mic', price: '45000' }] } });
      if (url === '/livestreams/99/ingest') {
        return Promise.resolve({
          data: { data: { provider: 'placeholder', streamKey: null, ingestUrl: null, playbackUrl: null, isPlaceholder: true } },
        });
      }
      return Promise.resolve({ data: { data: [] } });
    });

    apiPost.mockImplementation((url: string, body?: Record<string, unknown>) => {
      if (url === '/livestreams') {
        return Promise.resolve({
          data: {
            data: {
              id: 99,
              vendor_id: 3,
              title: body?.title ?? 'Studio Test Live',
              status: 'LIVE',
              started_at: new Date().toISOString(),
              stream_url: '/uploads/live-demo.mp4',
              is_featured: true,
              is_recorded: true,
              viewer_count: 1,
              products: [],
            },
          },
        });
      }
      if (url === '/livestreams/99/chat/join') {
        return Promise.resolve({ data: { data: { conversation: { id: 55 }, joined: true } } });
      }
      return Promise.resolve({ data: { data: {} } });
    });

    render(
      <Provider store={makeTestStore()}>
        <VendorLiveStudio />
      </Provider>,
    );

    expect(await screen.findByText('Wireless Studio Mic')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Session Title/i), {
      target: { value: 'Abuja Live Tech Showcase' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Start Live Video Session Now/i }));

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(
        '/livestreams',
        expect.objectContaining({ title: 'Abuja Live Tech Showcase' }),
      );
    });
    expect(await screen.findByText('Abuja Live Tech Showcase')).toBeInTheDocument();
  });
});
