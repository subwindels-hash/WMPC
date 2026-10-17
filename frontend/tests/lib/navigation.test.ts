import { describe, expect, it } from 'vitest';
import { ALL_PAGES, FOOTER_COLUMNS, MAIN_MENU, visibleLinks, visibleSections } from '@/lib/navigation';

const hrefs = (guest: boolean) =>
  visibleSections(ALL_PAGES, !guest).flatMap((s) => s.links.map((l) => l.href));

describe('global navigation registry', () => {
  it('exposes every marketplace page in the menu', () => {
    const all = hrefs(true);
    for (const p of ['/products', '/categories', '/deals', '/store', '/services', '/gift-cards',
      '/sell', '/about', '/contact', '/faq', '/help', '/track-order', '/shipping', '/returns',
      '/terms', '/privacy', '/blog', '/forum', '/live', '/events']) {
      expect(all, p).toContain(p);
    }
    expect(MAIN_MENU.length).toBeGreaterThan(8);
  });

  it('footer is generated from the same registry as the menu', () => {
    expect(FOOTER_COLUMNS).toBe(ALL_PAGES);
  });

  it('guests NEVER see a wallet anywhere (menu or footer)', () => {
    expect(hrefs(true)).not.toContain('/wallet');
    for (const col of visibleSections(FOOTER_COLUMNS, false)) {
      expect(col.links.map((l) => l.href)).not.toContain('/wallet');
    }
    expect(visibleLinks([{ label: 'Wallet', href: '/wallet', authOnly: true }], false)).toEqual([]);
  });

  it('signed-in users DO see their wallet', () => {
    expect(hrefs(false)).toContain('/wallet');
    expect(visibleLinks([{ label: 'Wallet', href: '/wallet', authOnly: true }], true)).toHaveLength(1);
  });
});
