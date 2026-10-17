import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import About from '@/app/about/page';
import Help from '@/app/help/page';
import Faq from '@/app/faq/page';
import Sell from '@/app/sell/page';
import GiftCards from '@/app/gift-cards/page';
import Terms from '@/app/terms/page';

vi.mock('@/hooks/useIsAuthenticated', () => ({ useIsAuthenticated: () => false }));

describe('guest public information pages', () => {
  it.each([['About', About], ['Help', Help], ['FAQ', Faq], ['Sell', Sell], ['Gift cards', GiftCards], ['Terms', Terms]] as const)('%s contains no guest wallet promotion or wallet entry point', (_, Page) => {
    const html = renderToString(<Page />);
    expect(html).not.toMatch(/\bwallet\b/i);
    expect(html).not.toContain('href="/wallet"');
  });
});
