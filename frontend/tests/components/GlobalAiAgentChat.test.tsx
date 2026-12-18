import fs from 'node:fs';
import path from 'node:path';
import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

function renderWithStore(ui: React.ReactElement, cartOpen = false, authenticated = false) {
  const store = configureStore({
    reducer: { auth: authReducer, cart: cartReducer },
    preloadedState: {
      cart: { items: [], open: cartOpen },
      auth: {
        user: authenticated ? { id: 7, email: 'customer@windels.com', firstName: 'Chidinma', lastName: 'Eze', roleName: 'CUSTOMER' as const, accountStatus: 'ACTIVE' } : null,
        isAuthenticated: authenticated,
        isLoading: false,
        error: null,
        redirectTo: null,
        hasInitialized: true,
        profileRequestId: null,
      },
    },
  });
  return render(<Provider store={store}>{ui}</Provider>);
}

describe('WMPC AI Agent silver surface styling and WCAG accessibility', () => {
  it('renders the floating Ask WMPC AI launcher and chat dialog in silver instead of brownish-orange', async () => {
    const { container } = renderWithStore(<GlobalAiAgentChat />);

    const launcher = screen.getByRole('button', { name: 'Open WMPC AI Agent' });
    expect(launcher).toHaveClass('wmpc-metallic-silver');
    // The white/gold frame that moves around the announcement bar moves
    // around the Agent launcher and the open chat window too.
    expect(launcher).toHaveClass('wmpc-moving-gold-border');
    expect(launcher.className).not.toMatch(/bg-primary-800|from-primary-/);

    fireEvent.click(launcher);

    const dialog = screen.getByRole('dialog', { name: 'WMPC AI Agent chat' });
    expect(dialog).toHaveClass('wmpc-moving-gold-border');
    const header = dialog.querySelector('header');
    expect(header).toHaveClass('wmpc-metallic-silver');
    expect(header?.className).not.toMatch(/bg-primary-800|from-primary-/);

    expect(await analyze(container)).toEqual([]);
  });

  it('moves the announcement bar white/gold frame around the chat border, with a reduced-motion fallback', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../../src/app/globals.css'), 'utf8');

    // The chat frame shares the announcement bar's metal and motion exactly —
    // one gradient token, one keyframe — rather than re-drawing its own gold.
    expect(css).toContain('--wmpc-announcement-gold-frame: repeating-linear-gradient(115deg,');
    const frame = css.match(/\.wmpc-moving-gold-border::after \{([\s\S]*?)\n\}/)?.[1] ?? '';
    expect(frame).toContain('background: var(--wmpc-announcement-gold-frame) border-box;');
    expect(frame).toContain('animation: wmpc-announcement-border-flow var(--wmpc-moving-gold-border-duration) linear infinite;');
    // The mask leaves only the border ring, the ring follows the host's
    // corners, and it can never intercept typing, clicks or the scrollbar.
    expect(frame).toContain('mask-composite: exclude;');
    expect(frame).toContain('border-radius: inherit;');
    expect(frame).toContain('pointer-events: none;');
    // Motion stops for reduced-motion visitors but the frame stays visible.
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.wmpc-moving-gold-border::after \{\s*animation: none;/);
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
        answer: 'Here are matching WMPC listings and providers.',
        groups: {
          products: [{ id: 42, title: 'Blue Backpack', price: '20000', currency: 'NGN', url: 'https://attacker.example/phish' }],
          services: [{ id: 77, title: 'Laptop Repair', provider: 'Ada Services', url: '//attacker.example/phish' }],
          providers: [{ id: 9, title: 'Shoe Store', verified: true, url: 'javascript:alert(1)' }],
        },
      } },
    } as any);
    renderWithStore(<GlobalAiAgentChat />);

    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Help me find products' }));

    expect(await screen.findByText('Here are matching WMPC listings and providers.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Blue Backpack/ })).toHaveAttribute('href', '/products/42');
    expect(screen.getByRole('link', { name: /Laptop Repair/ })).toHaveAttribute('href', '/services/77');
    expect(screen.getByRole('link', { name: /Shoe Store/ })).toHaveAttribute('href', '/stores/9');
  });

  it('renders comparison evidence returned by the shopping orchestrator', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ data: { data: {
      answer: 'Here are two matching listings from the retrieved results.',
      groups: { products: [], services: [], providers: [], comparison: [{
        id: 12, title: 'Samsung Galaxy A', url: '/products/12', price: 150000, currency: 'NGN',
        rating: 4.5, ratingCount: 10, verified: true, vendor: 'Lagos Tech', city: 'Lagos', stock: 4,
        reasons: ['Within your stated maximum budget.'], caveats: [],
      }] },
    } } } as never);
    renderWithStore(<GlobalAiAgentChat />);
    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Message WMPC AI Agent' }), { target: { value: 'Compare Samsung phones under ₦200k' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('region', { name: 'Evidence-backed comparison' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View listing: Samsung Galaxy A' })).toHaveAttribute('href', '/products/12');
    expect(screen.getByText('Within your stated maximum budget.')).toBeInTheDocument();
  });

  it('shows active filters and sends an explicit read-only filter removal', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ data: { data: {
      answer: 'No eligible phones in the checked results.', groups: { products: [], services: [], providers: [] },
      searchControls: [{ key: 'city', label: 'Vendor location: Lagos', removeCommand: 'Remove location filter', editCommand: 'Change city to ' }],
    } } } as never).mockResolvedValueOnce({ data: { data: { answer: 'Searched without the location filter.', groups: {} } } } as never);
    renderWithStore(<GlobalAiAgentChat />);
    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Message WMPC AI Agent' }), { target: { value: 'Find phones in Lagos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Vendor location: Lagos' }));
    expect(screen.getByRole('textbox', { name: 'Message WMPC AI Agent' })).toHaveValue('Change city to ');
    fireEvent.click(screen.getByRole('button', { name: 'Remove Vendor location: Lagos' }));
    await screen.findByText('Searched without the location filter.');
    expect(api.post).toHaveBeenLastCalledWith('/ai/assistant/public/turn', expect.objectContaining({ message: 'Remove location filter' }));
  });

  it('sends singular category navigation questions to the live assistant', async () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    renderWithStore(<GlobalAiAgentChat />);
    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Message WMPC AI Agent' }), {
      target: { value: 'Where is the Solar Street Lights category?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/ai/assistant/public/turn', expect.objectContaining({
      message: 'Where is the Solar Street Lights category?',
    })));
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

  it('renders the /ai-agent workspace header in silver with zero WCAG 2.1 A/AA violations', async () => {
    const { container } = renderWithStore(<WmpcAiAgent />);
    const heading = screen.getByRole('heading', { name: 'WMPC AI Agent' });
    const headerBand = heading.closest('div')?.parentElement;
    expect(headerBand).toHaveClass('wmpc-metallic-silver');
    // The full-page workspace carries the same moving frame as the floating chat.
    expect(heading.closest('section')).toHaveClass('wmpc-moving-gold-border');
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

describe('WMPC AI Agent failure reporting', () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    ['delta seconds', { 'retry-after': '3' }, 3],
    ['HTTP date', { 'retry-after': 'Sun, 22 Nov 2026 12:00:03 GMT' }, 3],
    ['missing header', {}, 5],
    ['invalid header', { 'retry-after': 'not-a-date' }, 5],
  ])('respects %s cooldown without replaying a POST', async (_label, headers, seconds) => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-11-22T12:00:00Z'));
    const post = vi.mocked(api.post);
    post.mockClear();
    post.mockRejectedValueOnce({ response: { status: 429, headers } });
    post.mockResolvedValueOnce({ data: { data: { answer: 'Retry succeeded.' } } } as never);
    renderWithStore(<GlobalAiAgentChat />);
    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Help me find products' }));
    const retry = await screen.findByRole('button', { name: `Retry in ${seconds}s` });
    expect(retry).toBeDisabled();
    // Even a direct form submission cannot bypass the cooldown.
    const input = screen.getByRole('textbox', { name: 'Message WMPC AI Agent' });
    fireEvent.change(input, { target: { value: 'Find phones' } });
    fireEvent.submit(input.closest('form')!);
    expect(post).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(seconds * 1000); });
    expect(screen.getByRole('button', { name: 'Retry' })).toBeEnabled();
    expect(post).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Retry succeeded.')).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][1]).toEqual(expect.objectContaining({ message: 'Help me find products' }));
  });

  it('recovers a closed conversation instead of claiming search is unavailable', async () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    vi.mocked(api.get).mockResolvedValue({ data: { data: [] } } as never);
    post
      .mockRejectedValueOnce({ response: { status: 404, data: { error: { code: 'AGENT_SESSION_NOT_FOUND' } } } })
      .mockResolvedValueOnce({ data: { data: { answer: 'Recovered answer.', grounding: { source: 'discovery.public' } } } } as never);

    renderWithStore(<GlobalAiAgentChat />, false, true);
    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Help me find products' }));

    expect(await screen.findByText('Recovered answer.')).toBeInTheDocument();
    // The unusable session is replaced with a fresh one, not surfaced as an outage.
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][1]).toEqual(expect.objectContaining({ sessionId: null }));
    expect(screen.queryByText(/Search or support is temporarily unavailable/)).not.toBeInTheDocument();
  });

  it('reports a momentary request limit as a limit (with retry), not as an outage', async () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    post.mockRejectedValueOnce({ response: { status: 429, headers: { 'retry-after': '60' }, data: { error: { code: 'RATE_LIMIT_EXCEEDED' } } } });

    renderWithStore(<GlobalAiAgentChat />);
    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Help me find products' }));

    expect(await screen.findByText(/temporary request limit/, {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retry in \d+s/ })).toBeDisabled();
    expect(post).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Search or support is temporarily unavailable/)).not.toBeInTheDocument();
  });

  it('keeps the outage banner and a one-click retry when retrieval genuinely fails', async () => {
    const post = vi.mocked(api.post);
    post.mockClear();
    post.mockResolvedValueOnce({ data: { data: { answer: 'Search is unavailable.', grounding: { source: 'retrieval_error' } } } } as never);

    renderWithStore(<GlobalAiAgentChat />);
    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    fireEvent.click(screen.getByRole('button', { name: 'Help me find products' }));

    expect(await screen.findByText('Search is unavailable.')).toBeInTheDocument();
    expect(screen.getByText(/Search or support is temporarily unavailable/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
