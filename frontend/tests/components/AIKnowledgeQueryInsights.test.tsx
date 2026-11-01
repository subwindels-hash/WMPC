import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The console's "what customers search for" panel must show what the backend
 * actually returned — including an honest empty state — and must not claim to have
 * taught an alias unless the API accepted it. These tests pin both, because a
 * plausible-looking fake row here would be indistinguishable from real data.
 */

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));

vi.mock('@/lib/api', () => ({ default: { get: mocks.get, post: mocks.post } }));

import AIKnowledgeDashboard from '@/components/super-admin/AIKnowledgeDashboard';

const statusPayload = { activeByEntityType: { PRODUCT: 84 }, inactiveCount: 0, totalActive: 1588, lastFullReindexAt: null, lastSweepAt: null, vectors: { engine: 'app_array', engineNote: 'Application-side cosine (no ANN index).' }, failures: { pendingRetry: 0, exhausted: 0, resolved: 0, items: [] } };

function mockApi(insights: unknown[], learned: unknown[] = []) {
  mocks.get.mockImplementation((url: string) => {
    if (url === '/admin/knowledge/status' || url.startsWith('/admin/knowledge/status')) return Promise.resolve({ data: { data: statusPayload } });
    if (url.startsWith('/admin/knowledge/records')) return Promise.resolve({ data: { data: { rows: [], total: 0 } } });
    if (url.startsWith('/admin/knowledge/ledger')) return Promise.resolve({ data: { data: { summary: {}, rows: [], total: 0 } } });
    if (url.startsWith('/admin/knowledge/history')) return Promise.resolve({ data: { data: { events: [] } } });
    if (url.startsWith('/admin/knowledge/query-insights')) return Promise.resolve({ data: { data: { insights, learned } } });
    return Promise.resolve({ data: { data: {} } });
  });
}

beforeEach(() => {
  mocks.get.mockReset();
  mocks.post.mockReset();
});

describe('AI knowledge console — query insights', () => {
  it('renders the real insights returned by the API, with the suggested record', async () => {
    mockApi([{ query: 'telly', count: 4, zeroResultCount: 4, suggestion: { title: 'Televisions & Home Entertainment', entityType: 'PRODUCT_CATEGORY', entityId: 12, reason: 'prefix' } }]);
    render(<AIKnowledgeDashboard />);

    expect(await screen.findByText('telly')).toBeInTheDocument();
    expect(screen.getByText('Televisions & Home Entertainment')).toBeInTheDocument();
    expect(screen.getByText(/prefix match/)).toBeInTheDocument();
  });

  it('shows an honest empty state instead of placeholder rows', async () => {
    mockApi([]);
    render(<AIKnowledgeDashboard />);

    expect(await screen.findByText(/No unresolved searches recorded yet/)).toBeInTheDocument();
    expect(screen.getByText(/Accepted aliases \(0\)/)).toBeInTheDocument();
  });

  it('posts the alias only when an operator clicks Accept, and reports the real result', async () => {
    mockApi([{ query: 'telly', count: 2, zeroResultCount: 2, suggestion: { title: 'Televisions', entityType: 'PRODUCT_CATEGORY', entityId: 12, reason: 'typo' } }]);
    mocks.post.mockResolvedValue({ data: { data: { term: 'telly', synonyms: ['Televisions'], created: true } } });

    render(<AIKnowledgeDashboard />);
    await screen.findByText('telly');
    expect(mocks.post).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /accept/i }));

    await waitFor(() => expect(mocks.post).toHaveBeenCalledTimes(1));
    expect(mocks.post).toHaveBeenCalledWith('/admin/knowledge/query-insights/synonym', expect.objectContaining({
      term: 'telly',
      synonyms: ['Televisions'],
    }));
    expect(await screen.findByText(/Added alias: “telly” → Televisions/)).toBeInTheDocument();
  });

  it('refuses to post an empty alias when there is no suggestion to prefill', async () => {
    mockApi([{ query: 'zzzq flibbert', count: 2, zeroResultCount: 2 }]);

    render(<AIKnowledgeDashboard />);
    await screen.findByText('zzzq flibbert');
    fireEvent.click(screen.getByRole('button', { name: /accept/i }));

    expect(await screen.findByText(/Type the name customers should be understood to mean/)).toBeInTheDocument();
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('does not claim success when the API rejects the alias', async () => {
    mockApi([{ query: 'telly', count: 2, zeroResultCount: 2 }]);
    mocks.post.mockRejectedValue({ response: { data: { error: { message: 'Invalid request data' } } } });

    render(<AIKnowledgeDashboard />);
    await screen.findByText('telly');
    fireEvent.change(screen.getByLabelText('Alias for telly'), { target: { value: 'Televisions' } });
    fireEvent.click(screen.getByRole('button', { name: /accept/i }));

    expect(await screen.findByText('Invalid request data')).toBeInTheDocument();
    expect(screen.queryByText(/Added alias/)).not.toBeInTheDocument();
  });
});
