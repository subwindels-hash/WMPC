import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The phone bottom bar must never survive onto a desktop or laptop browser,
// on any page and in any homepage theme. The rule lives in each nav's own
// className (width breakpoint + pointer media), so the contract is asserted
// against the shipped source of every fixed bottom navigation, plus the two
// layout reserves that existed solely to make room for the bar.
const frontendDir = path.join(__dirname, '..', '..');
const read = (file: string) => readFileSync(path.join(frontendDir, file), 'utf8');

/** The fixed root nav line of a theme's mobile navigation component. */
function fixedNavLine(file: string): string {
  const line = read(file)
    .split('\n')
    .find((candidate) => candidate.includes('fixed inset-x-0 bottom-0') && candidate.includes('pb-[env(safe-area-inset-bottom)]'));
  expect(line, `${file} has one fixed bottom nav root`).toBeTruthy();
  return line as string;
}

const NAVS = [
  'src/components/layout/MobileBottomNavigation.tsx',
  'src/components/commerce-home/MobileCommerceNav.tsx',
  'src/components/b2b-home/MobileB2BNav.tsx',
  'src/components/christmas-home/MobileChristmas.tsx',
  'src/components/enterprise-home/MobileEnterpriseNav.tsx',
  'src/components/sourcing-home/MobileSourcingNav.tsx',
  'src/components/marketplace-home/MobileMarketplaceNav.tsx',
];

describe('mobile bottom navigation desktop visibility', () => {
  it.each(NAVS)('%s hides on wide screens and on fine-pointer devices at any width', (file) => {
    const line = fixedNavLine(file);
    // The original width rule stays: touch devices lose the bar from lg (xl on
    // the marketplace home) upwards.
    expect(line).toMatch(/\b(xl|lg):hidden\b/);
    // Desktops and laptops identify as hover + fine pointer: the bar must not
    // appear there even when the window — or an embedded preview frame — is
    // narrower than the breakpoint. Mobile (coarse pointer) is untouched.
    expect(line).toContain('[@media(hover:hover)_and_(pointer:fine)]:hidden');
  });

  it('keeps the seven-item bar itself intact for mobile visitors', () => {
    const source = read('src/components/layout/MobileBottomNavigation.tsx');
    for (const key of ['home', 'categories', 'search', 'assistant', 'cart', 'account', 'menu']) {
      expect(source).toContain(`key: '${key}'`);
    }
  });
});

describe('layout reserves released on desktop-class pointers', () => {
  it('drops the chrome-free route clearance where the bar cannot show', () => {
    expect(read('src/components/layout/SiteChrome.tsx'))
      .toContain('[@media(hover:hover)_and_(pointer:fine)]:pb-0');
  });

  it('drops the marketplace footer clearance where the bar cannot show', () => {
    const css = read('src/components/marketplace/marketplace.module.css');
    expect(css).toContain('@media (hover: hover) and (pointer: fine)');
    expect(css.split('@media (hover: hover) and (pointer: fine)')[1]).toContain('.container.footerClearance { padding-bottom: 6rem; }');
  });

  it('sits the AI launcher at its desktop offset where the bar cannot show', () => {
    for (const file of ['src/components/aiAgent/GlobalAiAgentChat.tsx', 'src/components/aiAgent/GlobalAiAgentChatLazy.tsx']) {
      expect(read(file)).toContain('[@media(hover:hover)_and_(pointer:fine)]:bottom-6');
    }
  });
});
