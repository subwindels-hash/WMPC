import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import authReducer from '@/store/authSlice';
import cartReducer from '@/store/cartSlice';
import GlobalAiAgentChat from '@/components/aiAgent/GlobalAiAgentChat';
import WmpcAiAgent from '@/components/aiAgent/WmpcAiAgent';
import AiAgentPage from '@/app/ai-agent/page';
import { analyze } from '../a11y/harness';

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { data: { available: true, provider: 'LOCAL', model: 'qwen2.5:7b-instruct' } } }),
    post: vi.fn().mockResolvedValue({ data: { data: { answer: 'Ready.' } } }),
  },
}));

function renderWithStore(ui: React.ReactElement, cartOpen = false) {
  const store = configureStore({
    reducer: { auth: authReducer, cart: cartReducer },
    preloadedState: { cart: { items: [], open: cartOpen } },
  });
  return render(<Provider store={store}>{ui}</Provider>);
}

describe('WMPC AI Agent silver surface styling and WCAG accessibility', () => {
  it('renders the floating Ask WMPC AI launcher and chat dialog in silver instead of brownish-orange', async () => {
    const { container } = renderWithStore(<GlobalAiAgentChat />);

    const launcher = screen.getByRole('button', { name: 'Open WMPC AI Agent' });
    expect(launcher).toHaveClass('wmpc-metallic-silver');
    expect(launcher.className).not.toMatch(/bg-primary-800|from-primary-/);

    fireEvent.click(launcher);

    const dialog = screen.getByRole('dialog', { name: 'WMPC AI Agent chat' });
    const header = dialog.querySelector('header');
    expect(header).toHaveClass('wmpc-metallic-silver');
    expect(header?.className).not.toMatch(/bg-primary-800|from-primary-/);

    expect(await analyze(container)).toEqual([]);
  });

  it('renders a single circular profile launcher on desktop with the shared portrait asset', () => {
    renderWithStore(<GlobalAiAgentChat />);

    // Exactly one floating widget on the page — no duplicate chat launchers.
    const launchers = screen.getAllByRole('button', { name: 'Open WMPC AI Agent' });
    expect(launchers).toHaveLength(1);
    const launcher = launchers[0];

    // The launcher is present wherever the phone bottom bar is not: hidden only
    // on coarse-pointer (touch) viewports below lg, where the bottom navigation
    // already carries an AI Assistant item. Every desktop and laptop window —
    // including the ~900px ones the design review used — keeps the button.
    expect(launcher).toHaveClass('flex');
    expect(launcher.className).toContain('max-lg:[@media(pointer:coarse)]:hidden');
    for (const className of ['md:h-16', 'md:w-16', 'md:rounded-full', 'md:border-white', 'md:border-[3px]']) {
      expect(launcher).toHaveClass(className);
    }
    expect(launcher.className).toMatch(/md:shadow-\[/);

    // The label is kept for the phone pill and hidden once the circle takes over.
    const label = screen.getByText('Ask WMPC AI');
    expect(label).toHaveClass('md:hidden');

    // Reuses the existing brand portrait inside the button.
    const portrait = launcher.querySelector('img');
    expect(portrait).toBeTruthy();
    expect(portrait?.getAttribute('src')).toContain('wmpc-ai-agent');
    expect(portrait).toHaveClass('md:h-full', 'md:w-full');

    // Toggling is the same control, not a second launcher.
    fireEvent.click(launcher);
    expect(screen.getByRole('dialog', { name: 'WMPC AI Agent chat' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close WMPC AI Agent' }));
    expect(screen.queryByRole('dialog', { name: 'WMPC AI Agent chat' })).not.toBeInTheDocument();
  });

  it('hides the launcher only while the cart is open and restores it on close', () => {
    const { unmount } = renderWithStore(<GlobalAiAgentChat />, true);
    expect(screen.queryByRole('button', { name: 'Open WMPC AI Agent' })).not.toBeInTheDocument();
    unmount();

    renderWithStore(<GlobalAiAgentChat />, false);
    expect(screen.getByRole('button', { name: 'Open WMPC AI Agent' })).toBeInTheDocument();
  });

  it('answers a product-finding request instead of redirecting to the generic search page', async () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    renderWithStore(<GlobalAiAgentChat />);

    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Help me find products' }));

    expect(await screen.findByText('Ready.')).toBeInTheDocument();
    // History is role-tagged and includes the assistant's opening line, because
    // a short reply ("ok", "yes") must be read against the question the agent
    // actually asked. Asserting the shape rather than an empty array.
    expect(post).toHaveBeenCalledWith('/ai/assistant/public/turn', expect.objectContaining({
      message: 'Help me find products',
      history: expect.arrayContaining([expect.objectContaining({ role: 'assistant' })]),
    }));
    expect(screen.queryByRole('link', { name: /Marketplace search/ })).not.toBeInTheDocument();
  });

  it('sends public follow-ups with the previous conversation context', async () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    renderWithStore(<GlobalAiAgentChat />);

    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Help me find products' }));
    expect(await screen.findByText('Ready.')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox', { name: 'Message WMPC AI Agent' }), {
      target: { value: 'Which one is cheaper?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => expect(post).toHaveBeenCalledWith('/ai/assistant/public/turn', expect.objectContaining({
      message: 'Which one is cheaper?',
      // The follow-up carries the previous turn so context is preserved.
      history: expect.arrayContaining([expect.objectContaining({ role: 'user', text: 'Help me find products' })]),
    })));
  });

  it('answers marketplace searches from real WMPC results instead of a generic model reply', async () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    // The grounded platform assistant returns the answer plus the real catalogue
    // groups it retrieved, so the chat shows WMPC listings rather than a generic
    // "go and search" reply.
    post.mockResolvedValueOnce({
      data: { data: {
        answer: 'Here is a matching WMPC listing.',
        groups: { products: [{ id: 42, title: 'Blue Backpack', price: '20000', currency: 'NGN', url: '/products/42' }] },
      } },
    } as any);
    renderWithStore(<GlobalAiAgentChat />);

    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Help me find products' }));

    expect(await screen.findByText('Here is a matching WMPC listing.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Blue Backpack/ })).toBeInTheDocument();
    // The retrieved listing is linked to the real product route, not a search page.
    expect(screen.getByRole('link', { name: /Blue Backpack/ })).toHaveAttribute('href', '/products/42');
  });

  it('answers a how-to navigation question with the relevant page instead of returning zero listings', () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    renderWithStore(<GlobalAiAgentChat />);

    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Message WMPC AI Agent' }), {
      target: { value: 'How do I find products?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(screen.getByRole('link', { name: /Marketplace search/ })).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('uses page discovery for an explicit navigation question', () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    renderWithStore(<GlobalAiAgentChat />);

    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Message WMPC AI Agent' }), {
      target: { value: 'Where is the marketplace search page?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(screen.getByRole('link', { name: /Marketplace search/ })).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('retries a transient public assistant failure and clears the warning after recovery', async () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    post.mockRejectedValueOnce(Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' }))
      .mockResolvedValueOnce({ data: { data: { answer: 'Recovered with live results.', grounding: { source: 'discovery.public' } } } } as any);
    renderWithStore(<GlobalAiAgentChat />);

    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Message WMPC AI Agent' }), { target: { value: 'Find a blue backpack' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Recovered with live results.')).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/Search or support is temporarily unavailable/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Find a blue backpack')).toHaveLength(1);
  });

  it('offers an explicit retry after repeated failures without duplicating the user message', async () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    const failure = Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });
    post.mockRejectedValueOnce(failure).mockRejectedValueOnce(failure).mockRejectedValueOnce(failure)
      .mockResolvedValueOnce({ data: { data: { answer: 'Recovered after retry.', grounding: { source: 'discovery.public' } } } } as any);
    renderWithStore(<GlobalAiAgentChat />);

    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Message WMPC AI Agent' }), { target: { value: 'Find a blue backpack' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    const retry = await screen.findByRole('button', { name: 'Retry last message' }, { timeout: 5000 });
    expect(post).toHaveBeenCalledTimes(3);
    fireEvent.click(retry);

    expect(await screen.findByText('Recovered after retry.')).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(4);
    expect(screen.queryByText(/Search or support is temporarily unavailable/)).not.toBeInTheDocument();
    expect(screen.getAllByText('Find a blue backpack')).toHaveLength(1);
  });

  it('does not automatically replay a rejected assistant request', async () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    post.mockRejectedValueOnce({ response: { status: 400 } });
    renderWithStore(<GlobalAiAgentChat />);

    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Help me find products' }));

    expect(await screen.findByRole('button', { name: 'Retry last message' })).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('lets a grounded retrieval error be retried and removes the stale warning on success', async () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    post.mockResolvedValueOnce({ data: { data: { answer: 'Marketplace search is temporarily unavailable.', grounding: { source: 'retrieval_error' } } } } as any);
    renderWithStore(<GlobalAiAgentChat />);

    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Help me find products' }));

    const retry = await screen.findByRole('button', { name: 'Retry last message' });
    fireEvent.click(retry);

    expect(await screen.findByText('Ready.')).toBeInTheDocument();
    expect(screen.queryByText(/Search or support is temporarily unavailable/)).not.toBeInTheDocument();
  });

  it('renders the /ai-agent workspace header in silver with zero WCAG 2.1 A/AA violations', async () => {
    const { container } = renderWithStore(<WmpcAiAgent />);
    const heading = screen.getByRole('heading', { name: 'WMPC AI Agent' });
    const headerBand = heading.closest('div')?.parentElement;
    expect(headerBand).toHaveClass('wmpc-metallic-silver');
    expect(await analyze(container)).toEqual([]);
  });

  it('renders the /ai-agent page hero banner in silver instead of brownish-orange with zero WCAG violations', async () => {
    const { container } = renderWithStore(<AiAgentPage />);
    const pageHero = screen.getByRole('heading', { level: 1, name: /WMPC AI agent/i }).closest('section');
    expect(pageHero).toHaveClass('wmpc-metallic-silver');
    expect(pageHero?.className).not.toMatch(/via-primary-950/);
    expect(await analyze(container)).toEqual([]);
  });
});
