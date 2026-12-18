import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Panel-level integration for the multimodal surface.
 *
 * The safety property under test: when a photo/barcode/voice result replaces a
 * text answer, the previous turn's session/message ids must be cleared. If they
 * survived, the "Confirm action" button would post an approval for an action
 * prepared against an answer the user can no longer see.
 */
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), getAccessToken: vi.fn() }));

vi.mock('@/lib/api', () => ({
  default: { get: mocks.get, post: mocks.post },
  getAccessToken: mocks.getAccessToken,
}));

import PlatformAssistantPanel, { mergeModalityResult } from '@/components/search/PlatformAssistantPanel';

const CAPABILITIES = {
  text: { available: true },
  voice: { input: { available: true } },
  image: { available: true, detail: '12 of 20 active products have a visual index entry.' },
  barcode: { available: true },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAccessToken.mockReturnValue(null);
  mocks.get.mockImplementation((url: string) => {
    if (url === '/ai/assistant/capabilities') return Promise.resolve({ data: { data: CAPABILITIES } });
    return Promise.resolve({ data: { data: null } });
  });
});

describe('assistant panel modality integration', () => {
  it('shows filter chips and routes their removal through the existing text endpoint', async () => {
    const base = {
      sessionId: null, messageId: null, intent: 'PRODUCT', permission: 'READ',
      groups: { products: [], services: [], providers: [], bookings: [] }, actions: [],
      requiresConfirmation: false, pendingApproval: false,
      fallbackSearch: { query: 'phones', url: '/search?q=phones' },
      grounding: { source: 'discovery.public', counts: {}, toolCalls: [] },
      runtime: { available: false, provider: 'NONE', model: 'deterministic' },
    };
    mocks.post.mockResolvedValueOnce({ data: { data: { ...base, answer: 'Checked your requirements.', searchControls: [
      { key: 'budget', label: 'Budget: NGN 0–200000', removeCommand: 'Remove budget filter' },
    ] } } }).mockResolvedValueOnce({ data: { data: { ...base, answer: 'Budget filter removed.' } } });
    render(<PlatformAssistantPanel initialQuery="Find phones under ₦200k" />);
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Budget: NGN 0–200000' }));
    expect(await screen.findByText('Budget filter removed.')).toBeInTheDocument();
    expect(mocks.post).toHaveBeenLastCalledWith('/ai/assistant/public/turn', expect.objectContaining({ message: 'Remove budget filter' }));
  });

  it('renders a barcode result in the same answer view as text answers', async () => {
    mocks.post.mockImplementation((url: string) => {
      if (url === '/ai/assistant/public/multimodal/turn') {
        return Promise.resolve({
          data: {
            data: {
              answer: 'Found: Samsung Galaxy A55 — ₦185,000.',
              safetyNote: 'A barcode match confirms the code, not the product’s authenticity.',
              groups: { products: [{ id: 103, title: 'Samsung Galaxy A55', price: 185000, currency: 'NGN' }], services: [], providers: [], bookings: [] },
              actions: [],
              grounding: { source: 'multimodal.barcode', counts: { products: 1 }, toolCalls: [] },
            },
          },
        });
      }
      return Promise.resolve({ data: { data: null } });
    });

    render(<PlatformAssistantPanel />);

    await userEvent.click(await screen.findByRole('button', { name: 'Barcode / QR' }));
    await userEvent.type(screen.getByLabelText('Barcode or QR value'), '8801234567890');
    await userEvent.click(screen.getByRole('button', { name: 'Look up' }));

    expect(await screen.findByText(/Found: Samsung Galaxy A55/)).toBeInTheDocument();
    expect(screen.getByText(/not the product’s authenticity/)).toBeInTheDocument();
    expect(screen.getByText('Samsung Galaxy A55')).toBeInTheDocument();
  });

  it('replaces unsafe assistant listing URLs and suppresses unsafe action links', async () => {
    mocks.post.mockResolvedValueOnce({ data: { data: {
      answer: 'Barcode results for products and services.',
      permission: 'READ',
      groups: {
        products: [{ id: 103, title: 'Samsung Galaxy A55', url: `/${String.fromCharCode(10)}//attacker.example/phish` }],
        services: [{ id: 77, title: 'Laptop repair', product_type: 'SERVICE', url: 'https://attacker.example/phish' }],
        providers: [],
        bookings: [],
      },
      actions: [
        { type: 'VIEW_PRODUCT', label: 'Unsafe action', permission: 'READ', requiresConfirmation: false, url: '//attacker.example/phish' },
      ],
      fallbackSearch: { query: 'phones', url: '//attacker.example/search' },
      grounding: { source: 'multimodal.barcode', counts: { products: 1, services: 1 }, toolCalls: [] },
      runtime: { available: false, provider: 'NONE', model: 'deterministic' },
    } } });
    render(<PlatformAssistantPanel />);

    await userEvent.type(screen.getByLabelText('Ask the WMPC assistant'), 'Find products and services');
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByRole('link', { name: /Samsung Galaxy A55/ })).toHaveAttribute('href', '/products/103');
    expect(screen.getByRole('link', { name: /Laptop repair/ })).toHaveAttribute('href', '/services/77');
    expect(screen.getByText('Unsafe action')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Unsafe action' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search normally instead' })).toHaveAttribute('href', '/search?q=Find%20products%20and%20services');
  });

  it('only renders assistant content-result links that are safe internal routes', async () => {
    mocks.post.mockResolvedValueOnce({ data: { data: {
      answer: 'Here are the most relevant pages.',
      permission: 'READ',
      contentResults: [
        { title: 'Delivery schedule', contentType: 'help_article', description: 'Delivery estimates by region.', url: '/help/delivery?region=NG#estimate' },
        { title: 'External content', contentType: 'blog_post', description: 'Untrusted external destination.', url: 'https://attacker.example/phish' },
        { title: 'API payload', contentType: 'page', description: 'An API endpoint is not a navigation destination.', url: '/api/v1/private' },
        { title: 'Protocol-relative destination', contentType: 'page', description: 'Another unsafe route.', url: '//attacker.example/phish' },
      ],
      groups: { products: [], services: [], providers: [], bookings: [] },
      actions: [],
      fallbackSearch: { query: '', url: '/search' },
      grounding: { source: 'website.content', counts: { pages: 1 }, toolCalls: [] },
      runtime: { available: false, provider: 'NONE', model: 'deterministic' },
    } } });
    render(<PlatformAssistantPanel />);

    await userEvent.type(screen.getByLabelText('Ask the WMPC assistant'), 'delivery schedule');
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByRole('link', { name: /Delivery schedule/ })).toHaveAttribute('href', '/help/delivery?region=NG#estimate');
    expect(screen.queryByText('External content')).not.toBeInTheDocument();
    expect(screen.queryByText('API payload')).not.toBeInTheDocument();
    expect(screen.queryByText('Protocol-relative destination')).not.toBeInTheDocument();
  });

  it('drops the previous turn’s ids and approval flags when merging a modality result', () => {
    // Direct test of the invariant: a stale session/message id pair is exactly
    // what the confirm endpoint would accept, so it must not survive a merge.
    const previous = {
      sessionId: 42, messageId: 77, answer: 'Ready to add to cart.', intent: 'cart_add',
      permission: 'EXECUTE' as const,
      groups: { products: [], services: [], providers: [], bookings: [] },
      actions: [], requiresConfirmation: true, pendingApproval: true,
      fallbackSearch: { query: '', url: '/search' },
      grounding: { source: 'cart.prepared', counts: {}, toolCalls: ['cart.add'] },
      runtime: { available: false, provider: 'NONE', model: 'cart' },
      blocked: { reason: 'x', escalated: true },
    };
    const merged = mergeModalityResult(previous, { answer: 'Found by photo.' });

    expect(merged.sessionId).toBeNull();
    expect(merged.messageId).toBeNull();
    expect(merged.pendingApproval).toBe(false);
    expect(merged.requiresConfirmation).toBe(false);
    expect(merged.blocked).toBeUndefined();
    expect(merged.answer).toBe('Found by photo.');
    // The fallback search link of the previous turn is still useful.
    expect(merged.fallbackSearch.url).toBe('/search');
  });

  it('clears a pending approval when a modality result replaces the answer', async () => {
    mocks.post.mockImplementation((url: string) => {
      if (url === '/ai/assistant/public/turn') {
        return Promise.resolve({
          data: {
            data: {
              sessionId: 42,
              messageId: 77,
              answer: 'Ready to add "Samsung Galaxy A55" to your cart.',
              intent: 'cart_add',
              permission: 'EXECUTE',
              groups: { products: [], services: [], providers: [], bookings: [] },
              actions: [],
              requiresConfirmation: true,
              pendingApproval: true,
              fallbackSearch: { query: '', url: '/search' },
              grounding: { source: 'cart.prepared', counts: {}, toolCalls: ['cart.add'] },
              runtime: { available: false, provider: 'NONE', model: 'cart' },
            },
          },
        });
      }
      return Promise.resolve({ data: { data: { answer: 'Found by photo: a similar case.', groups: { products: [], services: [], providers: [], bookings: [] } } } });
    });

    render(<PlatformAssistantPanel />);

    await userEvent.type(screen.getByLabelText('Ask the WMPC assistant'), 'add it to my cart');
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));

    // The prepared action is offered first…
    const confirmButton = await screen.findByRole('button', { name: 'Confirm action' });
    expect(confirmButton).toBeInTheDocument();

    // …then a photo result replaces the answer.
    await userEvent.click(screen.getByRole('button', { name: 'Barcode / QR' }));
    await userEvent.type(screen.getByLabelText('Barcode or QR value'), '999');
    await userEvent.click(screen.getByRole('button', { name: 'Look up' }));

    expect(await screen.findByText(/Found by photo/)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Confirm action' })).not.toBeInTheDocument());
    expect(mocks.post).not.toHaveBeenCalledWith(expect.stringContaining('/confirm'));
  });

  it('keeps normal search usable when the assistant is down', async () => {
    mocks.post.mockRejectedValue({ response: { status: 500 } });
    render(<PlatformAssistantPanel />);

    await userEvent.type(screen.getByLabelText('Ask the WMPC assistant'), 'plumbers in Abuja');
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Normal search below still works/);
  });
});
