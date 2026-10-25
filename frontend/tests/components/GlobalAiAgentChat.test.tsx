import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import authReducer from '@/store/authSlice';
import cartReducer from '@/store/cartSlice';
import GlobalAiAgentChat from '@/components/aiAgent/GlobalAiAgentChat';
import WmpcAiAgent from '@/components/aiAgent/WmpcAiAgent';
import AiAgentPage from '@/app/ai-agent/page';
import { analyze } from '../a11y/harness';

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { data: { available: true, provider: 'LOCAL', model: 'qwen2.5:7b-instruct' } } }),
    post: vi.fn().mockResolvedValue({ data: { data: { message: 'Ready.' } } }),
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

    // Desktop-only circular presentation (lg:. below lg keeps the mobile pill).
    for (const className of ['lg:h-16', 'lg:w-16', 'lg:rounded-full', 'lg:border-white', 'lg:border-[3px]', 'lg:shadow-']) {
      if (className === 'lg:shadow-') {
        expect(launcher.className).toMatch(/lg:shadow-\[/);
        continue;
      }
      expect(launcher).toHaveClass(className);
    }

    // The mobile pill keeps its label; the label is hidden only from lg up.
    const label = screen.getByText('Ask WMPC AI');
    expect(label).toHaveClass('lg:hidden');

    // Reuses the existing brand portrait inside the button.
    const portrait = launcher.querySelector('img');
    expect(portrait).toBeTruthy();
    expect(portrait?.getAttribute('src')).toContain('wmpc-ai-agent');
    expect(portrait).toHaveClass('lg:h-full', 'lg:w-full');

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
