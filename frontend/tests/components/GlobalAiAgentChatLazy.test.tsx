import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import authReducer from '@/store/authSlice';
import cartReducer from '@/store/cartSlice';
import GlobalAiAgentChatLazy from '@/components/aiAgent/GlobalAiAgentChatLazy';

vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { data: [] } }),
    post: vi.fn().mockResolvedValue({ data: { data: { message: 'Ready.' } } }),
  },
}));

/**
 * Performance contract: the AI assistant mounts (and only then makes its
 * session API calls) on first interaction — the launcher paints immediately
 * from a few hundred bytes, shoppers who never open it pay nothing more.
 */
function renderLazy() {
  const store = configureStore({
    reducer: { auth: authReducer, cart: cartReducer },
    preloadedState: {
      auth: { user: { id: 7 }, isAuthenticated: true, loading: false, error: null } as never,
      cart: { items: [], open: false } as never,
    },
  });
  return render(
    <Provider store={store}>
      <GlobalAiAgentChatLazy />
    </Provider>,
  );
}

describe('GlobalAiAgentChatLazy', () => {
  it('renders the launcher without mounting the chat or calling the API', () => {
    renderLazy();
    expect(screen.getByRole('button', { name: 'Open WMPC AI Agent' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'WMPC AI Agent chat' })).not.toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalledWith('/ai-agent/sessions', expect.anything());
  });

  it('mounts and opens the real chat when the launcher is clicked', async () => {
    renderLazy();
    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));
    expect(await screen.findByRole('dialog', { name: 'WMPC AI Agent chat' })).toBeInTheDocument();
  });

  it('mounts and replays wmpc:ai-assist events from other navigation surfaces', async () => {
    renderLazy();
    window.dispatchEvent(new CustomEvent('wmpc:ai-assist', { detail: { query: 'running shoes' } }));
    expect(await screen.findByRole('dialog', { name: 'WMPC AI Agent chat' })).toBeInTheDocument();
    expect(screen.getByDisplayValue('Help me compare options for: running shoes')).toBeInTheDocument();
  });
});
