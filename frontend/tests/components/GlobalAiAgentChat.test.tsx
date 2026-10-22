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
