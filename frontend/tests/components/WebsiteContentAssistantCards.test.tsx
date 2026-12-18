import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  getAccessToken: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  default: { get: mocks.get, post: mocks.post },
  getAccessToken: mocks.getAccessToken,
}));

import authReducer from '@/store/authSlice';
import cartReducer from '@/store/cartSlice';
import GlobalAiAgentChat from '@/components/aiAgent/GlobalAiAgentChat';
import WmpcAiAgent, { extractAgentWebsiteCards } from '@/components/aiAgent/WmpcAiAgent';
import PlatformAssistantPanel from '@/components/search/PlatformAssistantPanel';
import { analyze } from '../a11y/harness';

function renderWithStore(ui: React.ReactElement, authenticated = false) {
  const store = configureStore({
    reducer: { auth: authReducer, cart: cartReducer },
    preloadedState: {
      auth: {
        user: authenticated
          ? ({ id: 42, email: 'ada@wmpc.test', firstName: 'Ada', lastName: 'Buyer', roleName: 'CUSTOMER' } as never)
          : null,
        token: authenticated ? 'jwt-test-token' : null,
        loading: false,
      } as never,
      cart: { items: [], open: false },
    },
  });
  return render(<Provider store={store}>{ui}</Provider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAccessToken.mockReturnValue(null);
  mocks.get.mockImplementation((url: string) => {
    if (url === '/ai/assistant/capabilities') {
      return Promise.resolve({
        data: {
          data: {
            text: { available: true },
            voice: { input: { available: true } },
            image: { available: true },
            barcode: { available: true },
          },
        },
      });
    }
    return Promise.resolve({ data: { data: { available: true, provider: 'LOCAL', model: 'qwen2.5:7b-instruct' } } });
  });
});

describe('Website Content Discovery Cards in GlobalAiAgentChat & PlatformAssistantPanel', () => {
  it('delegates website blog/article/category discovery to backend orchestration and renders structured cards with zero WCAG violations', async () => {
    mocks.post.mockResolvedValueOnce({
      data: {
        data: {
          answer: 'Found 2 latest published WMPC posts in "Vendor Growth":',
          intent: 'find_post',
          websiteIntent: 'find_post',
          websiteIntents: ['find_post', 'find_category'],
          contentResults: [
            {
              title: 'Choosing High-Endurance Laptops & Seller Verification',
              contentType: 'post',
              description: 'Inspect battery cycle declarations, NVMe storage, and the green Verified Seller badge.',
              url: '/blog/choosing-high-endurance-laptops',
              category: 'Vendor Growth',
              author: 'Ada Editorial',
              publishedAt: '2026-10-20T12:00:00.000Z',
              navigationPath: 'WMPC Blog → Vendor Growth',
            },
            {
              title: 'Wallet & Payout Security',
              contentType: 'page',
              description: 'Manage your protected WMPC wallet and settlement preferences.',
              url: '/wallet',
              category: 'Account',
              requiresAuth: true,
            },
            {
              title: 'Internal API Endpoint Should Be Filtered',
              contentType: 'link',
              description: 'Never show internal API endpoints to customers.',
              url: '/api/v1/admin/internal-debug',
            },
            {
              title: 'External Content Should Be Filtered',
              contentType: 'link',
              description: 'Untrusted external destination.',
              url: 'https://attacker.example/phish',
            },
            {
              title: 'Protocol-Relative Content Should Be Filtered',
              contentType: 'link',
              description: 'Untrusted protocol-relative destination.',
              url: '//attacker.example/phish',
            },
          ],
          actions: [
            { label: 'Open Choosing High-Endurance Laptops', url: '/blog/choosing-high-endurance-laptops' },
            { label: 'Unsafe External Action', url: 'https://attacker.example/phish' },
          ],
        },
      },
    });

    const { container } = renderWithStore(<GlobalAiAgentChat />, false);
    fireEvent.click(screen.getByRole('button', { name: 'Open WMPC AI Agent' }));

    const input = screen.getByLabelText('Message WMPC AI Agent');
    await userEvent.type(input, 'Show me the latest blog posts in Vendor Growth');
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        '/ai/assistant/public/turn',
        expect.objectContaining({ message: 'Show me the latest blog posts in Vendor Growth' }),
      );
    });

    const postLink = await screen.findByRole('link', { name: /Choosing High-Endurance Laptops/i });
    expect(postLink).toHaveAttribute('href', '/blog/choosing-high-endurance-laptops');
    expect(screen.getAllByText(/Vendor Growth/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/2026-10-20/)).toBeInTheDocument();

    // Guest requiresAuth card routes safely to /login while displaying sign-in badge
    const walletLink = screen.getByRole('link', { name: /Wallet & Payout Security/i });
    expect(walletLink).toHaveAttribute('href', '/login');

    // Unsafe assistant destinations never become rendered links, whether they
    // target internal APIs or an external/protocol-relative origin.
    expect(screen.queryByText('Internal API Endpoint Should Be Filtered')).not.toBeInTheDocument();
    expect(screen.queryByText('External Content Should Be Filtered')).not.toBeInTheDocument();
    expect(screen.queryByText('Protocol-Relative Content Should Be Filtered')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Unsafe External Action' })).not.toBeInTheDocument();

    expect(await analyze(container)).toEqual([]);
  });

  it('renders combined product + website content cards together in PlatformAssistantPanel with zero WCAG violations', async () => {
    mocks.post.mockImplementation((url: string) => {
      if (url === '/ai/assistant/public/turn') {
        return Promise.resolve({
          data: {
            data: {
              sessionId: null,
              messageId: null,
              answer: 'Found 1 product for "laptops".\n\nAlso — Found 1 published WMPC article:',
              intent: 'product_search',
              websiteIntent: 'search_product',
              websiteIntents: ['search_product', 'find_article'],
              permission: 'READ',
              groups: {
                products: [
                  {
                    id: 501,
                    title: 'ZenithBook Pro 14 NVMe',
                    price: 685000,
                    currency: 'NGN',
                    url: '/products/501',
                  },
                ],
                services: [],
                providers: [],
                bookings: [],
                content: [
                  {
                    title: 'Seller Verification & Buyer Escrow Guide',
                    contentType: 'article',
                    description: 'How verified seller badges and escrow milestones safeguard marketplace orders.',
                    url: '/help/buying-on-wmpc',
                    category: 'Help Center',
                    navigationPath: 'Help Center → Buying & Orders',
                  },
                ],
              },
              contentResults: [
                {
                  title: 'Seller Verification & Buyer Escrow Guide',
                  contentType: 'article',
                  description: 'How verified seller badges and escrow milestones safeguard marketplace orders.',
                  url: '/help/buying-on-wmpc',
                  category: 'Help Center',
                  navigationPath: 'Help Center → Buying & Orders',
                },
              ],
              actions: [{ type: 'OPEN_SEARCH', label: 'Open Guide', permission: 'READ', requiresConfirmation: false, url: '/help/buying-on-wmpc' }],
              requiresConfirmation: false,
              pendingApproval: false,
              fallbackSearch: { query: 'laptops', url: '/search?q=laptops' },
              grounding: { source: 'discovery.service+website.find_article', counts: { products: 1, content: 1 }, toolCalls: ['website.discover'] },
              runtime: { available: false, provider: 'NONE', model: 'deterministic' },
            },
          },
        });
      }
      return Promise.resolve({ data: { data: null } });
    });

    const { container } = render(<PlatformAssistantPanel />);

    const promptBox = await screen.findByLabelText('Ask the WMPC assistant');
    await userEvent.type(promptBox, 'Show me laptops and articles about seller verification');
    fireEvent.submit(promptBox.closest('form')!);

    expect(await screen.findByText('ZenithBook Pro 14 NVMe')).toBeInTheDocument();
    expect(await screen.findByText(/Pages, posts & guides/i)).toBeInTheDocument();
    const articleCard = screen.getByRole('link', { name: /Seller Verification & Buyer Escrow Guide/i });
    expect(articleCard).toHaveAttribute('href', '/help/buying-on-wmpc');

    expect(await analyze(container)).toEqual([]);
  });

  it('WmpcAiAgent (/ai-agent workspace) renders website.discover & website.navigate cards, rejects /api/ URLs, and passes WCAG', async () => {
    const extracted = extractAgentWebsiteCards([
      {
        tool: 'website.discover',
        status: 'COMPLETED',
        data: {
          items: [
            { title: 'Unsafe Internal Endpoint', contentType: 'link', description: 'Hidden', url: '/api/v1/admin/config' },
            { title: 'External Destination', contentType: 'link', description: 'Hidden', url: 'https://attacker.example/phish' },
            { title: 'Protocol-Relative Destination', contentType: 'link', description: 'Hidden', url: '//attacker.example/phish' },
            {
              title: 'Refund & Return Policy',
              contentType: 'page',
              description: 'How buyer escrow and return windows work.',
              url: '/returns',
              navigationPath: 'Footer → Customer Care → Returns & Refunds',
              subcategories: [
                { title: 'Shop categories', url: '/categories/shop' },
                { title: 'Unsafe external subcategory', url: 'https://attacker.example/categories' },
                { title: 'Unsafe API subcategory', url: '/api/v1/categories' },
              ],
            },
          ],
        },
      },
    ]);
    expect(extracted).toHaveLength(1);
    expect(extracted[0].url).toBe('/returns');
    expect(extracted[0].subcategories).toEqual([{ title: 'Shop categories', url: '/categories/shop' }]);

    mocks.get.mockImplementation((url: string) => {
      if (url === '/ai-agent/runtime/health') {
        return Promise.resolve({ data: { data: { available: true, provider: 'LOCAL', model: 'wmpc-local' } } });
      }
      return Promise.resolve({ data: { data: null } });
    });

    mocks.post.mockImplementation((url: string) => {
      if (url === '/ai-agent/sessions') {
        return Promise.resolve({ data: { data: { id: 77 } } });
      }
      if (url === '/ai-agent/sessions/77/messages') {
        return Promise.resolve({
          data: {
            data: {
              runtime: { available: true, provider: 'LOCAL', model: 'wmpc-local' },
              pendingApproval: false,
              aiMessage: {
                id: 501,
                sender: 'assistant',
                intent: 'website_discovery',
                message: 'Here are the latest WMPC blog posts and the Returns & Refunds page:',
                tools_used: {
                  results: [
                    {
                      tool: 'website.discover',
                      status: 'COMPLETED',
                      data: {
                        items: [
                          {
                            title: 'How to Verify Vendors Before Checkout',
                            contentType: 'post',
                            description: 'Step-by-step verification guide for buyers.',
                            url: '/blog/how-to-verify-vendors',
                            publishedAt: '2026-10-28T09:00:00.000Z',
                            category: 'Buyer Guides',
                            author: 'WMPC Editorial',
                          },
                          {
                            title: 'Unsafe Internal Route',
                            contentType: 'link',
                            description: 'Should never render',
                            url: '/api/v1/secret',
                          },
                        ],
                      },
                    },
                    {
                      tool: 'website.navigate',
                      status: 'COMPLETED',
                      data: {
                        destination: {
                          title: 'Returns & Refunds',
                          url: '/returns',
                          description: 'Initiate returns and escrow refund requests.',
                        },
                        navigationPath: 'Footer → Customer Care → Returns & Refunds',
                      },
                    },
                  ],
                },
              },
            },
          },
        });
      }
      return Promise.resolve({ data: { data: { vendors: [], matches: [] } } });
    });

    const { container } = render(<WmpcAiAgent />);
    fireEvent.click(screen.getByRole('button', { name: 'New session' }));

    const agentInput = await screen.findByLabelText('Message WMPC AI Agent');
    await userEvent.type(agentInput, 'Show me the latest blog posts and where returns are');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    const postLink = await screen.findByRole('link', { name: /How to Verify Vendors Before Checkout/i });
    expect(postLink).toHaveAttribute('href', '/blog/how-to-verify-vendors');
    const navLink = screen.getByRole('link', { name: /Returns & Refunds/i });
    expect(navLink).toHaveAttribute('href', '/returns');
    expect(screen.queryByText(/Unsafe Internal Route/i)).not.toBeInTheDocument();

    expect(await analyze(container)).toEqual([]);
  });
});
